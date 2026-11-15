"""Lanzamientos guardados: lista, resumen, comparación de configuraciones, rejilla, corridas e informe."""
from functools import lru_cache

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from api.services import launches, runs as saved_runs
from api.services.serialize import clean, quality as quality_row, quartiles, status, versus
from src.analysis import grid_analysis, report

router = APIRouter()


def get_launch(launch_id: str):
    launch = launches.find(launch_id)
    if launch is None:
        raise HTTPException(404, f"No existe el lanzamiento {launch_id}.")
    return launch


@router.get("/launches")
def list_launches():
    return [launches.info(launch) for launch in launches.launch_dirs() if launches.find(launch.name)]


@router.get("/launches/{launch_id}")
def launch_detail(launch_id: str):
    """Resumen del lanzamiento y, salvo en las rejillas, la calidad de cada configuración frente al mejor conocido."""
    launch = get_launch(launch_id)
    result = {**launches.info(launch), "quality": [], "gap_by_config": []}
    if result["type"] == "grid":
        return result
    table = launches.table(launch)
    references = report.against_references(table)
    for _, row in report.quality(table).iterrows():
        label = row["configuración"]
        result["quality"].append({**quality_row(row), "references": [
            versus(references, label, "grasp_vnd"), versus(references, label, "hill_climbing_2020")]})
        result["gap_by_config"].append({"config": label, **quartiles(
            table.loc[table["etiqueta"] == label, "gap_mejor"].tolist())})
    result["quality"].sort(key=lambda item: (item["gap_mean"] is None, item["gap_mean"]))
    return result


@router.get("/launches/{launch_id}/comparison")
def comparison(launch_id: str):
    """
    Por instancia, el mejor valor y el gap de cada configuración, y las comparaciones por pares (instancias en que una
    es mejor, igual o peor; Wilcoxon con p ajustado por Holm).
    """
    launch = get_launch(launch_id)
    table = launches.table(launch)
    pairs = report.between_configs(table) if table["etiqueta"].nunique() > 1 else None
    pair_rows = []
    if pairs is not None and len(pairs):
        adjusted = report.holm(pairs["p_wilcoxon"].tolist())
        for (_, row), p_holm in zip(pairs.iterrows(), adjusted):
            pair_rows.append({"config": row["configuración"], "versus": row["frente_a"],
                              "instances": clean(row["instancias"]), "better": clean(row["mejor"]),
                              "equal": clean(row["igual"]), "worse": clean(row["peor"]),
                              "mean_difference": clean(row["diferencia_media"]), "p_value": clean(row["p_wilcoxon"]),
                              "p_holm": clean(p_holm)})
    instances = {}
    for _, row in table.iterrows():
        item = instances.setdefault(row["instance"], {
            "name": row["instance"], "number": clean(row["número"]), "stops": clean(row["paradas"]),
            "students": clean(row["estudiantes"]), "w": clean(row["w"]), "best_known": clean(row["best_known"]),
            "optimal": row["optimal"] is True, "results": {}})
        item["results"][row["etiqueta"]] = {"best": clean(row["mejor"]), "mean": clean(row["media"]),
                                            "gap": clean(row["gap_mejor"]), "runs": clean(row["corridas"]),
                                            "time": clean(row["tiempo"]),
                                            "status": status(row["gap_mejor"], row["optimal"])}
    return {"configs": list(dict.fromkeys(table["etiqueta"])), "pairs": pair_rows,
            "instances": sorted(instances.values(), key=lambda item: item["number"] or 0)}


# ------------------------- Rejilla -------------------------
@lru_cache(maxsize=4)
def grid_data(folder: str, stamp: float):
    runs, factors = grid_analysis.load(folder)
    table, friedman = grid_analysis.ranking(runs, factors)
    ranks = table.set_index("config")["rango_medio"]
    effects = {factor: grid_analysis.factor_effects(runs, factor, ranks) for factor in factors}
    return runs, factors, table, friedman, effects


def grid_of(launch):
    if launches.launch_type(launch) != "grid":
        raise HTTPException(404, f"El lanzamiento {launch.name} no es una rejilla de operadores.")
    if launches.runs(launch).empty:
        raise HTTPException(409, f"La rejilla {launch.name} no tiene corridas terminadas (revisa errors.csv).")
    return grid_data(str(launch), (launch / "summary.csv").stat().st_mtime)


@router.get("/launches/{launch_id}/grid")
def grid(launch_id: str, limit: int = Query(100, ge=1, le=5000)):
    """Ranking de Friedman de las combinaciones, prueba de Friedman y efecto principal de cada factor."""
    runs, factors, table, friedman, effects = grid_of(get_launch(launch_id))
    ranking = [{
        "position": int(row["posición"]), "config": row["config"],
        "levels": {factor: row[factor] for factor in factors},
        "mean_rank": clean(row["rango_medio"]), "p_holm": clean(row["p_holm"]), "gap_mean": clean(row["gap_medio"]),
        "gap_median": clean(row["gap_mediano"]), "gap_best": clean(row["mejor_gap"]), "gap_worst": clean(row["peor_gap"]),
        "runs": clean(row["corridas"]), "time_mean": clean(row["tiempo_medio"]),
    } for _, row in table.head(limit).iterrows()]
    return {
        "factors": factors, "combinations": len(table), "instances": int(runs["instance"].nunique()),
        "runs": len(runs), "friedman": {key: clean(value) for key, value in friedman.items()},
        "ranking": ranking,
        "effects": {factor: [{"level": level, "gap_mean": clean(row["gap_medio"]),
                              "best_combination": clean(row["mejor_combinación"]),
                              "mean_rank": clean(row.get("rango_medio")), "time_mean": clean(row["tiempo_medio"])}
                             for level, row in frame.iterrows()]
                    for factor, frame in effects.items()},
    }


@router.get("/launches/{launch_id}/grid/interaction")
def grid_interaction(launch_id: str, rows: str, columns: str):
    """Gap medio por cada par de niveles de dos factores."""
    runs, factors, *_ = grid_of(get_launch(launch_id))
    if rows not in factors or columns not in factors or rows == columns:
        raise HTTPException(422, f"Elige dos factores distintos de: {', '.join(factors)}.")
    pivot = grid_analysis.interaction(runs, rows, columns)
    return {"rows": rows, "columns": columns, "row_levels": list(pivot.index), "column_levels": list(pivot.columns),
            "values": [[clean(value) for value in line] for line in pivot.values.tolist()]}


# ------------------------- Corridas -------------------------
@router.get("/launches/{launch_id}/runs")
def run_list(launch_id: str, config: str = None, instance: str = None, offset: int = Query(0, ge=0),
             limit: int = Query(50, ge=1, le=500)):
    """Corridas del lanzamiento (paginadas y filtrables por configuración e instancia)."""
    frame = launches.runs(get_launch(launch_id))
    if config:
        frame = frame[frame["config"] == config]
    if instance:
        frame = frame[frame["instance"] == instance]
    page = frame.iloc[offset:offset + limit]
    columns = ["config", "instance", "run", "seed", "value", "best_known", "gap", "execution_time", "feasible",
               "assignment", "assignment_changes"]
    return {"total": len(frame), "offset": offset, "limit": limit,
            "rows": [{column: clean(row[column]) if column in row else None for column in columns}
                     | {"feasible": str(row.get("feasible")) == "True"} for _, row in page.iterrows()]}


@router.get("/launches/{launch_id}/runs/{config}/{instance}/{run}")
def run_detail(launch_id: str, config: str, instance: str, run: int):
    """Corrida guardada con su solución reconstruida y revalidada con el validador actual."""
    detail = saved_runs.detail(get_launch(launch_id), config, instance, run)
    if detail is None:
        raise HTTPException(404, f"No existe la corrida {run} de {config} en {instance}.")
    return detail


# ------------------------- Informe -------------------------
@router.get("/launches/{launch_id}/report/{file}")
def report_file(launch_id: str, file: str):
    launch = get_launch(launch_id)
    if file not in launches.REPORT_FILES or not (launches.report_dir(launch) / file).exists():
        raise HTTPException(404, f"El lanzamiento {launch_id} no tiene {file}; genera el informe primero.")
    disposition = "inline" if file.endswith((".html", ".pdf")) else "attachment"
    return FileResponse(launches.report_dir(launch) / file, media_type=launches.REPORT_FILES[file],
                        filename=f"informe_{launch_id}_{file}", content_disposition_type=disposition)

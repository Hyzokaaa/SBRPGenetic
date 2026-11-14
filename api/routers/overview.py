"""Panorama: calidad de la configuración recomendada en su lanzamiento canónico."""
import math

from fastapi import APIRouter, HTTPException

from api import settings
from api.services import launches
from src.analysis import report

router = APIRouter()


def clean(value):
    """Valor serializable en JSON (NaN → None, tipos de numpy → Python)."""
    if value is None:
        return None
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def status(row) -> str:
    gap = row["gap_mejor"]
    if gap != gap:
        return "unknown"
    if gap < -report.TIE:
        return "new_best"
    if abs(gap) <= report.TIE:
        return "optimal" if row["optimal"] is True else "best_known"
    return "above"


def quartiles(values: list) -> dict:
    values = sorted(values)
    count = len(values)

    def percentile(p):
        position = (count - 1) * p
        low, high = math.floor(position), math.ceil(position)
        return values[low] + (values[high] - values[low]) * (position - low)

    return {"n": count, "min": values[0], "q1": percentile(0.25), "median": percentile(0.5), "q3": percentile(0.75),
            "max": values[-1], "mean": sum(values) / count}


@router.get("/overview")
def overview():
    config = settings.RECOMMENDED_CONFIG
    launch = launches.canonical_launch(config)
    if launch is None:
        raise HTTPException(404, f"No hay ningún lanzamiento terminado con {config}.")
    runs = report.load_runs([launch])
    runs = runs[runs["config"] == config]
    table = report.per_instance(runs)
    quality = report.quality(table).iloc[0]
    references = report.against_references(table)
    references = references[references["valor"] == "mejor de las semillas"].set_index("referencia")

    def versus(column):
        row = references.loc[report.REFERENCES[column]]
        return {"name": report.REFERENCES[column], "instances": clean(row["instancias"]), "better": clean(row["mejor"]),
                "equal": clean(row["igual"]), "worse": clean(row["peor"]),
                "mean_difference": clean(row["diferencia_media"]), "p_value": clean(row["p_wilcoxon"])}

    instances = [{
        "name": row["instance"], "number": clean(row["número"]), "stops": clean(row["paradas"]),
        "students": clean(row["estudiantes"]), "capacity": clean(row["capacidad"]), "w": clean(row["w"]),
        "best": clean(row["mejor"]), "mean": clean(row["media"]), "best_known": clean(row["best_known"]),
        "gap": clean(row["gap_mejor"]), "optimal": row["optimal"] is True, "status": status(row),
    } for _, row in table.iterrows()]
    by_w = {}
    for item in instances:
        if item["gap"] is not None:
            by_w.setdefault(item["w"], []).append(item["gap"])
    seeds = int(table["corridas"].max())
    return {
        "config": config,
        "launch": {"id": launch.name, "started": launches.manifest(launch).get("started"),
                   "instances": int(quality["instancias"]), "seeds": seeds, "runs": int(quality["corridas"])},
        "quality": {
            "gap_mean": clean(quality["gap_medio_mejor"]), "gap_median": clean(quality["gap_mediano_mejor"]),
            "gap_mean_of_runs": clean(quality["gap_medio_media"]),
            "reach_best_known": int(quality["igualan_mejor_conocido"] + quality["nuevos_mejores"]),
            "new_best": int(quality["nuevos_mejores"]), "optimal_reached": int(quality["óptimos_alcanzados"]),
            "optimal_total": int(quality["óptimos_probados"]), "time_mean": clean(quality["tiempo_medio"]),
            "feasible": clean(quality["factibles"]),
        },
        "references": [versus("grasp_vnd"), versus("hill_climbing_2020")],
        "instances": instances,
        "gap_by_w": [{"w": w, **quartiles(values)} for w, values in sorted(by_w.items())],
    }

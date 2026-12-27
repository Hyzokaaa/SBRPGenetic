"""Instancias y configuraciones disponibles, con datos y descripciones legibles para la interfaz."""
import json
import re
from functools import lru_cache
from pathlib import Path

from api import settings
from src.analysis import best_known
from src.analysis.labels import operator_label

INSTANCE_PATTERN = re.compile(r"inst(\d+)-\d+s(\d+)-(\d+)-c(\d+)-w(\d+)")


# ------------------------- Instancias -------------------------
def instance_path(name: str):
    """Archivo de una instancia de referencia (data/instances/real) por su nombre sin extensión."""
    if not re.fullmatch(r"[\w.-]+", name):
        return None
    path = settings.INSTANCES_DIR / "real" / f"{name}.xpress"
    return path if path.exists() else None


def instance_features(name: str) -> dict:
    match = INSTANCE_PATTERN.match(name)
    number, stops, students, capacity, w = (int(value) for value in match.groups()) if match else (None,) * 5
    return {"name": name, "number": number, "stops": stops, "students": students, "capacity": capacity, "w": w}


def instances() -> list:
    rows = []
    for path in (settings.INSTANCES_DIR / "real").glob("*.xpress"):
        reference = best_known.reference(path.stem) or {}
        rows.append({**instance_features(path.stem), "best_known": reference.get("best_known"),
                     "optimal": reference.get("optimal", False)})
    return sorted(rows, key=lambda row: row["number"] or 0)


@lru_cache(maxsize=32)
def instance_geometry(name: str) -> dict:
    """Coordenadas de la escuela, las paradas y los estudiantes, para dibujar el mapa."""
    from src.problems.problem_sbrp.data_io.file_data_input_sbrp import FileDataInputSBRP
    data = FileDataInputSBRP(str(instance_path(name))).conform()
    reference = best_known.reference(name) or {}
    return {**instance_features(name),
            "fleet": data.sbrp_vehicles, "walk_distance": data.sbrp_walk_distance,
            "school": list(data.sbrp_school_coordinates),
            "stops": [{"id": index + 1, "x": x, "y": y} for index, (x, y) in enumerate(data.sbrp_stops_coordinates)],
            "students": [[x, y] for x, y in data.sbrp_student_coordinates],
            "best_known": reference.get("best_known"), "optimal": reference.get("optimal", False),
            "best_known_source": reference.get("source"), "references": references(name)}


REFERENCE_COLUMNS = ("lower_bound", "mip", "grasp_vnd", "exact_2014", "pals_2020", "hill_climbing_2020", "hils_2025",
                     "hils_2025_bae", "grasp_ils_2026", "eda_2016")


def references(name: str) -> dict:
    """Valores publicados de la instancia, por trabajo; None si no hay."""
    reference = best_known.reference(name) or {}
    values = {}
    for column in REFERENCE_COLUMNS:
        try:
            values[column] = float(reference.get(column) or "")
        except ValueError:
            values[column] = None
    return values


# ------------------------- Configuraciones -------------------------
def config_exists(name: str) -> bool:
    return bool(re.fullmatch(r"config\d+", name)) and (settings.CONFIGS_DIR / f"{name}.json").exists()


def spec_label(spec) -> str:
    if isinstance(spec, dict):
        params = ", ".join(f"{key}={value}" for key, value in spec.get("params", {}).items()
                           if not isinstance(value, (dict, list)))
        return operator_label(f"{spec['name']}({params})" if params else spec["name"])
    return operator_label(spec) if spec else "—"


def describe(data: dict) -> dict:
    """Descripción legible de una configuración: reparto → algoritmo → mejora de la asignación."""
    algorithm = data.get("algorithm", "GA")
    portfolio = data.get("stop_assign_portfolio")
    assignment = (f"Portafolio de {len(portfolio)} repartos" if portfolio
                  else spec_label(data.get("stop_assign_strategy")))
    hybrid = algorithm == "HYBRID_GA"  # ejecuta una sola vez y mezcla los repartos en su población
    if hybrid and portfolio:
        assignment = f"Población inicial con {len(portfolio)} repartos"
    genetic = {"GA": "GA", "MEMETIC": "Memético", "HYBRID_GA": "GA híbrido"}
    if algorithm in genetic:
        search = (f"{genetic[algorithm]} · cruce {spec_label(data.get('crossover_operator'))} · mutación "
                  f"{spec_label(data.get('mutation_operator')).lower()} · {spec_label(data.get('selection_operator')).lower()}"
                  + (f" {data['tournament_size']}" if "TOURNAMENT" in str(data.get("selection_operator", "")) else ""))
        if algorithm == "MEMETIC":
            search += (f" · búsqueda local cada {data.get('local_search_interval', 5)} generaciones sobre "
                       f"{data.get('local_search_elite', 1)} de élite")
        elif hybrid:
            search += " · búsqueda local en cada hijo"
    else:
        search = {"RANDOM_SEARCH": "Búsqueda aleatoria", "HILL_CLIMBING": "Escalada"}.get(algorithm, algorithm)
    improvement = data.get("assignment_improvement_operator")
    return {"assignment": assignment, "search": search,
            "improvement": spec_label(improvement) if improvement else None,
            "budget": f"{data.get('initial_population_size')} individuos × {data.get('max_iter')} generaciones"
                      + (" por reparto" if portfolio and not hybrid else ""),
            "portfolio": [spec_label(item) for item in portfolio] if portfolio else []}


def canonical_result(name: str):
    """Calidad de la configuración en su lanzamiento canónico (el batch más reciente que la incluye), o None."""
    from api.services import launches
    from api.services.serialize import quality
    from src.analysis import report
    launch = launches.canonical_launch(name)
    if launch is None:
        return None
    table = launches.table(launch)
    table = table[table["etiqueta"] == name]
    return {"launch": launch.name, "seeds": int(table["corridas"].max()), **quality(report.quality(table).iloc[0])}


def configs() -> list:
    rows = []
    for path in settings.CONFIGS_DIR.glob("config*.json"):
        if not re.fullmatch(r"config\d+", path.stem):
            continue
        with open(path, encoding="utf-8") as file:
            data = json.load(file)
        rows.append({"name": path.stem, "number": int(path.stem[6:]),
                     "recommended": path.stem == settings.RECOMMENDED_CONFIG,
                     "algorithm": data.get("algorithm", "GA"), "population": data.get("initial_population_size"),
                     "max_iter": data.get("max_iter"), "description": describe(data),
                     "result": canonical_result(path.stem)})
    return sorted(rows, key=lambda row: row["number"])


# ------------------------- Resultados -------------------------
def batch_launches() -> list:
    """Lanzamientos de tipo batch (evalúan configuraciones del repositorio sobre varias instancias)."""
    from api.services import launches
    return [launch for launch in launches.launch_dirs() if launches.launch_type(launch) == "batch"]


def instances_with_results(config: str = None, launch_id: str = None):
    """
    Instancias con nuestro mejor valor y su gap en un lanzamiento (por defecto, el canónico de la configuración
    recomendada). Devuelve (filas, configuración, lanzamiento o None).
    """
    from api.services import launches
    from api.services.serialize import clean, status
    config = config or settings.RECOMMENDED_CONFIG
    launch = launches.find(launch_id) if launch_id else launches.canonical_launch(config)
    results = {}
    if launch is not None:
        table = launches.table(launch)
        for _, row in table[table["etiqueta"] == config].iterrows():
            results[row["instance"]] = {"best": clean(row["mejor"]), "mean": clean(row["media"]),
                                        "gap": clean(row["gap_mejor"]), "runs": clean(row["corridas"]),
                                        "time": clean(row["tiempo"]), "status": status(row["gap_mejor"], row["optimal"])}
    rows = [{**row, "source": (best_known.reference(row["name"]) or {}).get("source"),
             **results.get(row["name"], {"best": None, "mean": None, "gap": None, "runs": 0, "time": None,
                                         "status": "unknown"})} for row in instances()]
    return rows, config, launch


def instance_results(name: str) -> list:
    """Nuestro mejor valor y gap en la instancia en cada lanzamiento batch y configuración que la incluyen."""
    from api.services import launches
    from api.services.serialize import clean, status
    rows = []
    for launch in batch_launches():
        table = launches.table(launch)
        for _, row in table[table["instance"] == name].iterrows():
            rows.append({"launch": launch.name, "config": row["etiqueta"], "best": clean(row["mejor"]),
                         "mean": clean(row["media"]), "gap": clean(row["gap_mejor"]),
                         "gap_mean": clean(row["gap_media"]), "runs": clean(row["corridas"]),
                         "time": clean(row["tiempo"]), "status": status(row["gap_mejor"], row["optimal"])})
    return rows


def read_config(name: str) -> dict:
    with open(settings.CONFIGS_DIR / f"{name}.json", encoding="utf-8") as file:
        return json.load(file)


def config_results(name: str) -> list:
    """Calidad de la configuración en cada lanzamiento batch en que aparece (del más reciente al más antiguo)."""
    from api.services import launches
    from api.services.serialize import quality
    from src.analysis import report
    rows = []
    for launch in batch_launches():
        if name not in launches.configs_in(launch):
            continue
        table = launches.table(launch)
        table = table[table["etiqueta"] == name]
        rows.append({"launch": launch.name, "seeds": int(table["corridas"].max()),
                     **quality(report.quality(table).iloc[0])})
    return rows


def differences(data: dict, base: dict) -> list:
    """Parámetros que difieren de la configuración de referencia (claves de primer nivel)."""
    keys = list(dict.fromkeys([*base, *data]))
    return [{"key": key, "value": data.get(key), "base": base.get(key)} for key in keys if data.get(key) != base.get(key)]


def config_detail(name: str) -> dict:
    data = read_config(name)
    base = read_config(settings.RECOMMENDED_CONFIG) if config_exists(settings.RECOMMENDED_CONFIG) else {}
    summary = next(row for row in configs() if row["name"] == name)
    return {**summary, "json": data, "base": settings.RECOMMENDED_CONFIG,
            "differences": [] if name == settings.RECOMMENDED_CONFIG else differences(data, base),
            "results": config_results(name)}

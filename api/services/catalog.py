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
            "school": list(data.sbrp_school_coordinates),
            "stops": [{"id": index + 1, "x": x, "y": y} for index, (x, y) in enumerate(data.sbrp_stops_coordinates)],
            "students": [[x, y] for x, y in data.sbrp_student_coordinates],
            "best_known": reference.get("best_known"), "optimal": reference.get("optimal", False),
            "best_known_source": reference.get("source")}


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
    if algorithm == "GA":
        search = (f"GA · cruce {spec_label(data.get('crossover_operator'))} · mutación "
                  f"{spec_label(data.get('mutation_operator')).lower()} · {spec_label(data.get('selection_operator')).lower()}"
                  + (f" {data['tournament_size']}" if "TOURNAMENT" in str(data.get("selection_operator", "")) else ""))
    else:
        search = {"RANDOM_SEARCH": "Búsqueda aleatoria", "HILL_CLIMBING": "Escalada"}.get(algorithm, algorithm)
    improvement = data.get("assignment_improvement_operator")
    return {"assignment": assignment, "search": search,
            "improvement": spec_label(improvement) if improvement else None,
            "budget": f"{data.get('initial_population_size')} individuos × {data.get('max_iter')} generaciones"
                      + (" por reparto" if portfolio else ""),
            "portfolio": [spec_label(item) for item in portfolio] if portfolio else []}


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
                     "max_iter": data.get("max_iter"), "description": describe(data)})
    return sorted(rows, key=lambda row: row["number"])

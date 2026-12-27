"""Datos generales de la aplicación: configuración recomendada, nombres legibles, modo y versión."""
import subprocess

from fastapi import APIRouter

from api import settings
from api.services import launches
from src.analysis.labels import OPERATOR_LABELS

router = APIRouter()


def git_commit():
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=settings.ROOT, capture_output=True,
                              text=True, timeout=5).stdout.strip() or None
    except (OSError, subprocess.TimeoutExpired):
        return None


@router.get("/meta")
def meta():
    canonical = launches.canonical_launch(settings.RECOMMENDED_CONFIG)
    return {
        "recommended_config": settings.RECOMMENDED_CONFIG,
        "grid_base_config": settings.GRID_BASE_CONFIG,
        "canonical_launch": canonical.name if canonical else None,
        "operator_labels": OPERATOR_LABELS,
        "read_only": settings.read_only(),
        "commit": git_commit(),
    }


REFERENCE_INFO = [
    {"key": "mip", "name": "Óptimos del MIP", "authors": "Schittekat, Kinable, Sörensen, Sevaux, Spieksma y Springael (2013)",
     "detail": "Modelo entero resuelto con CPLEX en 2 h; solo termina en las instancias pequeñas.", "used": True},
    {"key": "lower_bound", "name": "Cotas inferiores", "authors": "Schittekat et al. (2013) y Kinable et al. (2014)",
     "detail": "Por generación de columnas; si son enteras o coinciden con una solución, prueban el óptimo.", "used": True},
    {"key": "grasp_vnd", "name": "GRASP+VND", "authors": "Schittekat et al. (2013)",
     "detail": "Metaheurística de referencia del benchmark (instancias 1-112).", "used": True},
    {"key": "exact_2014", "name": "Método exacto", "authors": "Kinable, Spieksma y Vanden Berghe (2014)",
     "detail": "Ramificación y precio, hasta 1 h por instancia (instancias 1-95); demuestra el óptimo si termina antes.",
     "used": True},
    {"key": "pals_2020", "name": "PALS", "authors": "Calvete, Galé, Iranzo y Toth (2020)",
     "detail": "Matheurística con asignación parcial y búsqueda local; mejor de 5 corridas (instancias 1-112).", "used": True},
    {"key": "hill_climbing_2020", "name": "Escalada de mejor ascenso", "authors": "Pérez Pérez (2020), tesis",
     "detail": "Trabajo previo de esta línea; cubre las 120 instancias.", "used": True},
    {"key": "hils_2025", "name": "HILS", "authors": "da Costa e Silva, Teixeira, Kramer, Bulhões y Subramanian (2025)",
     "detail": "Matheurística: búsqueda local iterada y programación entera para combinar las rutas halladas; mejor de 10 "
               "corridas (instancias 1-112).", "used": True},
    {"key": "hils_2025_bae", "name": "HILS, todos sus experimentos", "authors": "da Costa e Silva et al. (2025)",
     "detail": "La mejor solución que obtuvieron en todas sus pruebas; solo cuenta para el mejor conocido.", "used": True},
    {"key": "grasp_ils_2026", "name": "GRASP-ILS", "authors": "Nascimento Neto y Prata (2026)",
     "detail": "GRASP con búsqueda local iterada; 51 instancias, entre ellas las 113-120.", "used": True},
    {"key": "eda_2016", "name": "EDA", "authors": "Pérez-Rodríguez y Hernández-Aguirre (2016)",
     "detail": "No se usa como referencia: en 12 instancias queda por debajo de óptimos probados.", "used": False},
]


@router.get("/references")
def references():
    """Trabajos anteriores con su fuente, cuántas instancias cubren y de dónde sale el mejor valor conocido."""
    from src.analysis import best_known
    records = best_known.load()
    sources = {}
    for record in records.values():
        sources[record["source"]] = sources.get(record["source"], 0) + 1
    return {
        "instances": len(records), "optimal": sum(1 for record in records.values() if record["optimal"]),
        "best_known_sources": sources,
        "references": [{**info, "instances": sum(1 for record in records.values() if record.get(info["key"]) not in (None, ""))}
                       for info in REFERENCE_INFO],
    }

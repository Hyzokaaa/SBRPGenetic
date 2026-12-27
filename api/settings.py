"""Configuración de la API: rutas del proyecto y opciones por variables de entorno."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIGS_DIR = ROOT / "src" / "problems" / "problem_sbrp" / "algorithm" / "genetic_algorithm"
INSTANCES_DIR = ROOT / "data" / "instances"
WEB_DIST = ROOT / "web" / "dist"

# Configuración recomendada: la mejor validada en las 120 instancias (ver README)
RECOMMENDED_CONFIG = "config23"
# Base de las rejillas: la mejor de las configuraciones de asignación fija, las que usan los operadores que combinan
GRID_BASE_CONFIG = "config22"


def results_dir() -> Path:
    """Carpeta de lanzamientos: SBRP_RESULTS_DIR si está definida (p. ej. en los tests) o results/."""
    return Path(os.environ.get("SBRP_RESULTS_DIR", ROOT / "results"))


def read_only() -> bool:
    """Modo de solo lectura (para publicar la aplicación): no se pueden lanzar trabajos."""
    return os.environ.get("SBRP_READ_ONLY", "").lower() in ("1", "true", "yes")

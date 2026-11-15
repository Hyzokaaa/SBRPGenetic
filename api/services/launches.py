"""Lanzamientos guardados en results/ (carpetas <fecha_hora> con summary.csv y manifest.json)."""
import json
from functools import lru_cache
from pathlib import Path

from api import settings


def launch_dirs() -> list:
    """Carpetas de lanzamientos terminados (con summary.csv), de la más reciente a la más antigua."""
    base = settings.results_dir()
    if not base.exists():
        return []
    return sorted((p.parent for p in base.glob("*/summary.csv")), key=lambda p: p.name, reverse=True)


@lru_cache(maxsize=256)
def _configs_in(summary: str, stamp: float) -> frozenset:
    with open(summary, encoding="utf-8") as file:
        next(file, None)
        return frozenset(line.split(",", 1)[0] for line in file if line.strip())


def configs_in(launch: Path) -> frozenset:
    """Configuraciones que aparecen en un lanzamiento (caché invalidada por la fecha de modificación)."""
    summary = launch / "summary.csv"
    return _configs_in(str(summary), summary.stat().st_mtime)


def canonical_launch(config: str):
    """
    Lanzamiento más reciente que contiene la configuración, o None. Se excluyen los de tipo «solve» (una sola
    instancia, lanzados desde Resolver), que no sirven para evaluar la configuración.
    """
    return next((launch for launch in launch_dirs()
                 if config in configs_in(launch) and manifest(launch).get("type") != "solve"), None)


def manifest(launch: Path) -> dict:
    path = launch / "manifest.json"
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as file:
        return json.load(file)

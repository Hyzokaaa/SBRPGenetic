"""Lanzamientos guardados en results/ (carpetas <fecha_hora> con summary.csv y manifest.json)."""
import json
import re
from functools import lru_cache
from pathlib import Path

import pandas as pd

from api import settings
from src.analysis import report

LAUNCH_PATTERN = re.compile(r"\d{8}_\d{6}")


def launch_dirs() -> list:
    """Carpetas de lanzamientos terminados (con summary.csv), de la más reciente a la más antigua."""
    base = settings.results_dir()
    if not base.exists():
        return []
    return sorted((p.parent for p in base.glob("*/summary.csv")), key=lambda p: p.name, reverse=True)


def find(launch_id: str):
    """Carpeta de un lanzamiento por su identificador (validado: nada de rutas arbitrarias), o None."""
    if not LAUNCH_PATTERN.fullmatch(launch_id or ""):
        return None
    folder = settings.results_dir() / launch_id
    return folder if (folder / "summary.csv").exists() else None


@lru_cache(maxsize=256)
def _configs_in(summary: str, stamp: float) -> frozenset:
    with open(summary, encoding="utf-8") as file:
        next(file, None)
        return frozenset(line.split(",", 1)[0] for line in file if line.strip())


def configs_in(launch: Path) -> frozenset:
    """Configuraciones que aparecen en un lanzamiento (caché invalidada por la fecha de modificación)."""
    summary = launch / "summary.csv"
    return _configs_in(str(summary), summary.stat().st_mtime)


def launch_type(launch: Path) -> str:
    """grid (rejilla de operadores, con grid.csv), solve (desde Resolver) o batch (lanzamiento de app/main.py)."""
    if (launch / "grid.csv").exists():
        return "grid"
    return "solve" if manifest(launch).get("type") == "solve" else "batch"


def canonical_launch(config: str):
    """
    Lanzamiento más reciente que contiene la configuración, o None. Solo cuentan los de tipo batch: los de Resolver
    tienen una sola instancia y en las rejillas los nombres config<N> son combinaciones de la rejilla, no las
    configuraciones del repositorio.
    """
    return next((launch for launch in launch_dirs()
                 if config in configs_in(launch) and launch_type(launch) == "batch"), None)


def manifest(launch: Path) -> dict:
    return _manifest(str(launch / "manifest.json"), _stamp(launch / "manifest.json"))


def _stamp(path: Path) -> float:
    return path.stat().st_mtime if path.exists() else 0.0


@lru_cache(maxsize=64)
def _manifest(path: str, stamp: float) -> dict:
    if not stamp:
        return {}
    with open(path, encoding="utf-8") as file:
        return json.load(file)


# ------------------------- Corridas y tablas por instancia -------------------------
@lru_cache(maxsize=16)
def _runs(folder: str, stamp: float) -> pd.DataFrame:
    return report.load_runs([folder])


def runs(launch: Path) -> pd.DataFrame:
    """Corridas del lanzamiento (summary.csv), en caché mientras no cambie. No modificar el resultado."""
    return _runs(str(launch), _stamp(launch / "summary.csv"))


@lru_cache(maxsize=16)
def _table(folder: str, stamp: float) -> pd.DataFrame:
    return report.per_instance(_runs(folder, stamp))


def table(launch: Path) -> pd.DataFrame:
    """Por configuración e instancia: mejor, media, gap y referencias (src/analysis/report.per_instance)."""
    return _table(str(launch), _stamp(launch / "summary.csv"))


def info(launch: Path) -> dict:
    """Resumen de un lanzamiento para listarlo: tipo, fechas, configuraciones, tamaño y origen."""
    data = manifest(launch)
    frame = runs(launch)
    configs = sorted(frame["config"].unique(), key=lambda name: int(re.sub(r"\D", "", name) or 0))
    arguments = data.get("arguments", {})
    per_cell = frame.groupby(["config", "instance"]).size()
    return {
        "id": launch.name, "type": launch_type(launch), "started": data.get("started"), "finished": data.get("finished"),
        "status": data.get("status", "finished"), "configs": configs if len(configs) <= 12 else configs[:12],
        "config_count": len(configs), "instances": int(frame["instance"].nunique()),
        "seeds": int(per_cell.max()) if len(per_cell) else 0, "runs": len(frame),
        "feasible": float(frame["feasible"].astype(str).eq("True").mean()) if len(frame) else None,
        "source": "web" if arguments.get("source") == "web" else "console", "job_id": data.get("job_id"),
        "commit": (data.get("code") or {}).get("commit"), "dirty": (data.get("code") or {}).get("dirty"),
        "report": report_files(launch),
    }


# ------------------------- Informe -------------------------
REPORT_FILES = {"report.html": "text/html", "report.pdf": "application/pdf", "report.md": "text/markdown",
                "por_instancia.csv": "text/csv", "calidad.csv": "text/csv", "antecedentes.csv": "text/csv"}


def report_dir(launch: Path) -> Path:
    return launch / "report"


def report_files(launch: Path) -> list:
    """Archivos descargables del informe del lanzamiento (generado con app/report.py o desde la interfaz)."""
    folder = report_dir(launch)
    return [name for name in REPORT_FILES if (folder / name).exists()]

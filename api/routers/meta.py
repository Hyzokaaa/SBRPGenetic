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
        "canonical_launch": canonical.name if canonical else None,
        "operator_labels": OPERATOR_LABELS,
        "read_only": settings.read_only(),
        "commit": git_commit(),
    }

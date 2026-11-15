"""Instancias y configuraciones (versión mínima; la fase 5 añade resultados y fichas completas)."""
from fastapi import APIRouter, HTTPException

from api.services import catalog

router = APIRouter()


@router.get("/instances")
def instances():
    return catalog.instances()


@router.get("/instances/{name}")
def instance(name: str):
    if catalog.instance_path(name) is None:
        raise HTTPException(404, f"No existe la instancia {name}.")
    return catalog.instance_geometry(name)


@router.get("/configs")
def configs():
    return catalog.configs()

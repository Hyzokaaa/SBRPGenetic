"""Instancias y configuraciones: listas con resultados y fichas."""
from fastapi import APIRouter, HTTPException

from api.services import catalog

router = APIRouter()


@router.get("/instances")
def instances(config: str = None, launch: str = None):
    """Instancias con sus características, el mejor conocido y nuestro mejor valor en un lanzamiento."""
    if config and not catalog.config_exists(config):
        raise HTTPException(422, f"No existe la configuración {config}.")
    rows, config, folder = catalog.instances_with_results(config, launch)
    if launch and folder is None:
        raise HTTPException(404, f"No existe el lanzamiento {launch}.")
    return {"config": config, "launch": folder.name if folder else None, "instances": rows}


@router.get("/instances/{name}")
def instance(name: str, results: bool = False):
    """Coordenadas de la instancia y sus referencias; con results=true, también el gap en cada lanzamiento."""
    if catalog.instance_path(name) is None:
        raise HTTPException(404, f"No existe la instancia {name}.")
    geometry = catalog.instance_geometry(name)
    return {**geometry, "results": catalog.instance_results(name)} if results else geometry


@router.get("/configs")
def configs():
    return catalog.configs()


@router.get("/configs/{name}")
def config(name: str):
    if not catalog.config_exists(name):
        raise HTTPException(404, f"No existe la configuración {name}.")
    return catalog.config_detail(name)

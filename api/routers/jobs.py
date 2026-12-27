"""Trabajos: lanzar, listar, consultar, cancelar y seguir en vivo (WebSocket)."""
import asyncio
import os
from typing import Dict, List, Literal, Optional, Union

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from api import settings
from api.services import catalog, lab, launches
from api.services.jobs import FINAL

router = APIRouter()


class Overrides(BaseModel):
    initial_population_size: Optional[int] = Field(None, ge=4, le=5000)
    max_iter: Optional[int] = Field(None, ge=1, le=5000)
    max_stagnation_iter: Optional[int] = Field(None, ge=1, le=10000)


# Operadores que se pueden cambiar al resolver: clave de la configuración → familia de operadores
OPERATOR_KEYS = {"stop_assign_strategy": "assignment", "route_generator_strategy": "route_generator",
                 "selection_operator": "selection", "crossover_operator": "crossover", "mutation_operator": "mutation",
                 "replacement_operator": "replacement", "diversity_operator": "diversity",
                 "assignment_improvement_operator": "assignment_improvement"}


class SolveRequest(BaseModel):
    type: Literal["solve"] = "solve"
    instance: str
    config: str
    seed: int = Field(1, ge=0, le=10 ** 6)
    overrides: Overrides = Overrides()
    operators: Dict[str, str] = {}


class ReportRequest(BaseModel):
    type: Literal["report"]
    launch: str
    no_pdf: bool = False


class BatchRequest(BaseModel):
    type: Literal["batch"]
    configs: List[str] = Field(min_length=1, max_length=8)
    instances: Optional[List[str]] = Field(None, min_length=1)   # None = las 120
    seeds: int = Field(10, ge=1, le=30)
    workers: int = Field(2, ge=1, le=64)
    seed: int = Field(1, ge=0, le=10 ** 6)


# Factores de una rejilla (los de app/grid.py)
GRID_FACTORS = {key: family for key, family in OPERATOR_KEYS.items() if key != "assignment_improvement_operator"}
MAX_GRID_RUNS = 50000


class GridRequest(BaseModel):
    type: Literal["grid"]
    base: str
    factors: Dict[str, List[str]] = Field(min_length=1)
    instances: Optional[List[str]] = Field(None, min_length=1)
    seeds: int = Field(2, ge=1, le=10)
    workers: int = Field(2, ge=1, le=64)
    population: int = Field(100, ge=4, le=1000)
    max_iter: int = Field(50, ge=1, le=1000)
    seed: int = Field(1, ge=0, le=10 ** 6)


def check_population(config: str, population: Optional[int]):
    """Los padres se eligen en torneos sucesivos sin repetir ganador: el último necesita rivales suficientes."""
    data = catalog.read_config(config)
    tournament = data.get("tournament_size")
    needed = tournament + (data.get("number_of_selected_solutions") or 1) - 1 if tournament else 0
    if population is not None and population < needed:
        raise HTTPException(422, f"La población ({population}) es demasiado pequeña: con el torneo de {config} "
                                 f"({tournament}) hacen falta al menos {needed} individuos.")


def validate_grid(body: GridRequest) -> tuple:
    """Comprueba la base, los factores y sus niveles; devuelve (instancias, combinaciones)."""
    if not catalog.config_exists(body.base):
        raise HTTPException(422, f"No existe la configuración {body.base}.")
    check_population(body.base, body.population)
    families = lab.families()
    combinations = 1
    for key, levels in body.factors.items():
        if key not in GRID_FACTORS:
            raise HTTPException(422, f"{key} no es un factor de la rejilla.")
        unknown = [name for name in levels if name not in families[GRID_FACTORS[key]]]
        if not levels or unknown or len(set(levels)) != len(levels):
            raise HTTPException(422, f"Niveles no válidos para {key}: {', '.join(unknown) or 'vacíos o repetidos'}.")
        combinations *= len(levels)
    instances = validate_batch(BatchRequest(type="batch", configs=[body.base], instances=body.instances, seeds=1))
    runs = combinations * len(instances) * body.seeds
    if runs > MAX_GRID_RUNS:
        raise HTTPException(422, f"Son {runs} corridas; el máximo desde la interfaz es {MAX_GRID_RUNS}.")
    return instances, combinations


def validate_batch(body: BatchRequest) -> list:
    """Comprueba configuraciones e instancias; devuelve la lista de instancias elegidas (todas si no se indican)."""
    missing = [name for name in body.configs if not catalog.config_exists(name)]
    if missing:
        raise HTTPException(422, f"No existen las configuraciones: {', '.join(missing)}.")
    if len(set(body.configs)) != len(body.configs):
        raise HTTPException(422, "Hay configuraciones repetidas.")
    available = [row["name"] for row in catalog.instances()]
    if body.instances is None:
        return available
    unknown = [name for name in body.instances if name not in available]
    if unknown:
        raise HTTPException(422, f"No existen las instancias: {', '.join(unknown[:5])}.")
    return list(dict.fromkeys(body.instances))


@router.post("/jobs/estimate")
def estimate(body: BatchRequest):
    """
    Corridas y tiempo estimado de un lote, a partir del tiempo medio por instancia de cada configuración en su último
    lanzamiento de evaluación (None si la configuración no se ha evaluado).
    """
    instances = validate_batch(body)
    per_config = []
    for config in body.configs:
        launch = launches.canonical_launch(config)
        seconds = None
        if launch is not None:
            table = launches.table(launch)
            times = table[table["etiqueta"] == config].set_index("instance")["tiempo"]
            fallback = float(times.mean())
            seconds = sum(float(times.get(name, fallback)) for name in instances) * body.seeds
        per_config.append({"config": config, "launch": launch.name if launch else None, "seconds": seconds})
    known = [item["seconds"] for item in per_config if item["seconds"] is not None]
    workers = min(body.workers, os.cpu_count() or 1)
    return {"runs": len(body.configs) * len(instances) * body.seeds, "instances": len(instances),
            "per_config": per_config, "workers": workers, "cpu_count": os.cpu_count(),
            "seconds": sum(known) / workers if len(known) == len(per_config) else None,
            "seconds_known": sum(known) / workers if known else None}


def manager(request: Request):
    return request.app.state.jobs


@router.post("/jobs", status_code=201)
def submit(body: Union[SolveRequest, ReportRequest, BatchRequest, GridRequest], request: Request):
    if settings.read_only():
        raise HTTPException(403, "La aplicación está en modo de solo lectura: no se pueden lanzar trabajos.")
    if isinstance(body, ReportRequest):
        if launches.find(body.launch) is None:
            raise HTTPException(422, f"No existe el lanzamiento {body.launch}.")
        running = [job for job in manager(request).list() if job["type"] == "report"
                   and job["params"].get("launch") == body.launch and job["status"] not in FINAL]
        if running:
            return running[0]
        return manager(request).submit("report", {"launch": body.launch, "no_pdf": body.no_pdf})
    if isinstance(body, GridRequest):
        instances, _ = validate_grid(body)
        everything = body.instances is None or len(instances) == len(catalog.instances())
        return manager(request).submit("grid", {
            "base": body.base, "factors": body.factors, "instances": None if everything else instances,
            "instance_count": len(instances), "seeds": body.seeds, "workers": min(body.workers, os.cpu_count() or 1),
            "population": body.population, "max_iter": body.max_iter, "seed": body.seed})
    if isinstance(body, BatchRequest):
        instances = validate_batch(body)
        everything = body.instances is None or len(instances) == len(catalog.instances())
        return manager(request).submit("batch", {
            "configs": body.configs, "instances": None if everything else instances, "instance_count": len(instances),
            "seeds": body.seeds, "workers": min(body.workers, os.cpu_count() or 1), "seed": body.seed})
    instance_path = catalog.instance_path(body.instance)
    if instance_path is None:
        raise HTTPException(422, f"No existe la instancia {body.instance}.")
    if not catalog.config_exists(body.config):
        raise HTTPException(422, f"No existe la configuración {body.config}.")
    check_population(body.config, body.overrides.initial_population_size)
    families = lab.families()
    for key, name in body.operators.items():
        if key not in OPERATOR_KEYS:
            raise HTTPException(422, f"No se puede cambiar {key}.")
        if name not in families[OPERATOR_KEYS[key]]:
            raise HTTPException(422, f"{name} no es un operador válido para {key}.")
    params = {"instance": body.instance, "instance_path": str(instance_path), "config": body.config, "seed": body.seed,
              "overrides": body.overrides.model_dump(exclude_none=True), "operators": body.operators}
    return manager(request).submit("solve", params)


@router.get("/jobs")
def list_jobs(request: Request):
    return manager(request).list()


@router.get("/jobs/{job_id}")
def get_job(job_id: str, request: Request):
    if manager(request).get(job_id) is None:
        raise HTTPException(404, f"No existe el trabajo {job_id}.")
    return manager(request).snapshot(job_id)


@router.post("/jobs/{job_id}/cancel")
def cancel(job_id: str, request: Request):
    if manager(request).get(job_id) is None:
        raise HTTPException(404, f"No existe el trabajo {job_id}.")
    return manager(request).cancel(job_id)


@router.websocket("/jobs/{job_id}/events")
async def events(websocket: WebSocket, job_id: str, since: int = 0):
    """Eventos del trabajo desde el número de secuencia since; se cierra cuando el trabajo termina."""
    jobs = websocket.app.state.jobs
    await websocket.accept()
    if jobs.get(job_id) is None:
        await websocket.close(code=4404, reason="No existe el trabajo")
        return
    seq = since
    try:
        while True:
            pending = jobs.events_since(job_id, seq)
            for event in pending:
                await websocket.send_json(event)
                seq = event["seq"]
            if not pending and jobs.get(job_id)["status"] in FINAL:
                await websocket.close()
                return
            await asyncio.sleep(0.2)
    except WebSocketDisconnect:
        return

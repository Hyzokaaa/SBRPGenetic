"""Trabajos: lanzar, listar, consultar, cancelar y seguir en vivo (WebSocket)."""
import asyncio
import os
from typing import List, Literal, Optional, Union

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from api import settings
from api.services import catalog, launches
from api.services.jobs import FINAL

router = APIRouter()


class Overrides(BaseModel):
    initial_population_size: Optional[int] = Field(None, ge=4, le=5000)
    max_iter: Optional[int] = Field(None, ge=1, le=5000)
    max_stagnation_iter: Optional[int] = Field(None, ge=1, le=10000)


class SolveRequest(BaseModel):
    type: Literal["solve"] = "solve"
    instance: str
    config: str
    seed: int = Field(1, ge=0, le=10 ** 6)
    overrides: Overrides = Overrides()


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
def submit(body: Union[SolveRequest, ReportRequest, BatchRequest], request: Request):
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
    params = {"instance": body.instance, "instance_path": str(instance_path), "config": body.config, "seed": body.seed,
              "overrides": body.overrides.model_dump(exclude_none=True)}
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

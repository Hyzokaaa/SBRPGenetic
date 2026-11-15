"""Trabajos: lanzar, listar, consultar, cancelar y seguir en vivo (WebSocket)."""
import asyncio
from typing import Optional

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from api import settings
from api.services import catalog
from api.services.jobs import FINAL

router = APIRouter()


class Overrides(BaseModel):
    initial_population_size: Optional[int] = Field(None, ge=4, le=5000)
    max_iter: Optional[int] = Field(None, ge=1, le=5000)
    max_stagnation_iter: Optional[int] = Field(None, ge=1, le=10000)


class SolveRequest(BaseModel):
    type: str = Field("solve", pattern="^solve$")
    instance: str
    config: str
    seed: int = Field(1, ge=0, le=10 ** 6)
    overrides: Overrides = Overrides()


def manager(request: Request):
    return request.app.state.jobs


@router.post("/jobs", status_code=201)
def submit(body: SolveRequest, request: Request):
    if settings.read_only():
        raise HTTPException(403, "La aplicación está en modo de solo lectura: no se pueden lanzar trabajos.")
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

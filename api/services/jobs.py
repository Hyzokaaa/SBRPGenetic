"""
Trabajos: ejecuciones en segundo plano (un proceso por trabajo) con sus eventos.

Cada trabajo se guarda en results/.jobs/<id>.json (estado) y <id>.events.jsonl (eventos), así sobrevive a una recarga
de la interfaz; si la API se reinicia, los trabajos que estaban en curso quedan marcados como interrumpidos.
Los eventos llevan un número de secuencia (seq) para que la interfaz pueda reconectarse sin perder ninguno.
"""
import datetime as dt
import json
import multiprocessing
import os
import queue as queue_module
import signal
import subprocess
import sys
import threading
import uuid
from pathlib import Path

from api import settings
from api.services import batch_worker, report_worker, solve_worker

FINAL = ("done", "failed", "cancelled")
WORKERS = {"solve": solve_worker.solve, "report": report_worker.report, "batch": batch_worker.batch,
           "grid": batch_worker.grid}
PROGRESS_KEYS = ("phase", "generation", "best", "step", "done", "total", "elapsed", "remaining")
SAVE_EVERY = 10  # eventos de progreso entre guardados del estado


def now() -> str:
    return dt.datetime.now().isoformat(timespec="seconds")


def kill_tree(pid: int):
    """Termina un proceso y todos sus hijos (el lote ejecuta app/main.py con varios procesos)."""
    try:
        if sys.platform == "win32":
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, timeout=30)
        else:
            os.killpg(os.getpgid(pid), signal.SIGTERM)
    except (OSError, subprocess.SubprocessError):
        pass


class JobManager:
    def __init__(self, base: Path = None):
        self.base = Path(base) if base else settings.results_dir() / ".jobs"
        self.jobs: dict = {}
        self.events: dict = {}
        self.processes: dict = {}
        self.children: dict = {}  # pid de los procesos que lanza cada trabajo (app/main.py en los lotes)
        self.lock = threading.Lock()
        self._load()

    # ------------------------- Persistencia -------------------------
    def _load(self):
        if not self.base.exists():
            return
        for path in self.base.glob("*.json"):
            with open(path, encoding="utf-8") as file:
                job = json.load(file)
            if job["status"] not in FINAL:
                job.update(status="failed", finished_at=now(), error="Interrumpido: la API se reinició durante la ejecución.")
            self.jobs[job["id"]] = job
            events_path = self.base / f"{job['id']}.events.jsonl"
            self.events[job["id"]] = ([json.loads(line) for line in events_path.read_text(encoding="utf-8").splitlines()
                                       if line.strip()] if events_path.exists() else [])

    def _save(self, job: dict):
        self.base.mkdir(parents=True, exist_ok=True)
        path = self.base / f"{job['id']}.json"
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(job, ensure_ascii=False, indent=1), encoding="utf-8")
        temporary.replace(path)

    # ------------------------- Ciclo de vida -------------------------
    def submit(self, kind: str, params: dict) -> dict:
        job_id = uuid.uuid4().hex[:12]
        job = {"id": job_id, "type": kind, "params": params, "status": "running", "created_at": now(),
               "started_at": now(), "finished_at": None, "progress": {}, "launch_id": None, "error": None,
               "result": None}
        with self.lock:
            self.jobs[job_id] = job
            self.events[job_id] = []
        self._save(job)
        channel = multiprocessing.get_context("spawn").Queue()
        process = multiprocessing.get_context("spawn").Process(
            target=WORKERS[kind], args=({**params, "job_id": job_id, "results_dir": str(settings.results_dir())}, channel),
            daemon=True)
        process.start()
        self.processes[job_id] = process
        threading.Thread(target=self._pump, args=(job_id, process, channel), daemon=True).start()
        return job

    def _pump(self, job_id: str, process, channel):
        """Recibe los eventos del proceso, los numera, los guarda y actualiza el estado del trabajo."""
        job = self.jobs[job_id]
        log = (self.base / f"{job_id}.events.jsonl").open("a", encoding="utf-8")
        since_save = 0
        try:
            while True:
                try:
                    event = channel.get(timeout=1)
                except queue_module.Empty:
                    if not process.is_alive():
                        if job["status"] not in FINAL:
                            self._finish(job, "failed", error="El proceso terminó de forma inesperada.")
                        return
                    continue
                with self.lock:
                    event["seq"] = len(self.events[job_id]) + 1
                    self.events[job_id].append(event)
                log.write(json.dumps(event, ensure_ascii=False) + "\n")
                log.flush()
                kind, data = event["type"], event["data"]
                if kind == "start":
                    job["launch_id"] = data.get("launch_id")
                    job["progress"] = {key: data[key] for key in ("phases_total", "max_iter", "total") if key in data}
                    if "pid" in data:
                        self.children[job_id] = data["pid"]
                    self._save(job)
                elif kind == "launch":
                    job["launch_id"] = data["launch_id"]
                    self._save(job)
                elif kind in ("phase", "progress"):
                    job["progress"].update({key: data[key] for key in PROGRESS_KEYS if key in data})
                    since_save += 1
                    if since_save >= SAVE_EVERY or kind == "phase":
                        self._save(job)
                        since_save = 0
                elif kind == "done":
                    job["result"] = data
                    self._finish(job, "done")
                    return
                elif kind == "error":
                    self._finish(job, "failed", error=data["message"])
                    return
        finally:
            log.close()

    def _finish(self, job: dict, status: str, error: str = None):
        if job["status"] in FINAL:      # p. ej., un trabajo detenido cuyo proceso informa después de un error
            return
        job.update(status=status, finished_at=now(), error=error)
        self._save(job)

    def cancel(self, job_id: str) -> dict:
        job = self.jobs[job_id]
        if job["status"] in FINAL:
            return job
        if job_id in self.children:
            kill_tree(self.children.pop(job_id))
        process = self.processes.get(job_id)
        if process is not None and process.is_alive():
            process.terminate()
        self._finish(job, "cancelled")
        return job

    # ------------------------- Consultas -------------------------
    def list(self) -> list:
        return sorted(self.jobs.values(), key=lambda job: job["created_at"], reverse=True)

    def get(self, job_id: str):
        return self.jobs.get(job_id)

    def events_since(self, job_id: str, seq: int = 0) -> list:
        with self.lock:
            return [event for event in self.events.get(job_id, []) if event["seq"] > seq]

    def snapshot(self, job_id: str) -> dict:
        """Estado completo para reconstruir la vista: el trabajo, sus fases, la convergencia y la mejor solución."""
        events = self.events_since(job_id)
        last = lambda kind: next((e for e in reversed(events) if e["type"] == kind), None)  # noqa: E731
        start = last("start")
        return {"job": self.jobs[job_id],
                "labels": start["data"].get("labels", []) if start else [],
                "phases": [e["data"] for e in events if e["type"] == "phase"],
                "progress": [e["data"] for e in events if e["type"] == "progress"],
                "best": last("best")["data"] if last("best") else None,
                "seq": events[-1]["seq"] if events else 0}

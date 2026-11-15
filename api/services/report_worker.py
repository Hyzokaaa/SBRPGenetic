"""Trabajo «informe»: genera el informe de un lanzamiento (app/report.py) en <lanzamiento>/report."""
import subprocess
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def report(params: dict, queue):
    """Punto de entrada del proceso: params = {job_id, launch, results_dir}."""
    emit = lambda kind, data: queue.put({"type": kind, "data": data})  # noqa: E731
    try:
        launch = Path(params["results_dir"]) / params["launch"]
        output = launch / "report"
        emit("start", {"launch_id": params["launch"]})
        command = [sys.executable, str(ROOT / "app" / "report.py"), str(launch), "--output", str(output)]
        if params.get("no_pdf"):
            command.append("--no-pdf")
        result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                timeout=600)
        for line in (result.stdout + result.stderr).splitlines()[-20:]:
            emit("log", {"line": line})
        if result.returncode != 0:
            emit("error", {"message": (result.stderr or result.stdout).strip().splitlines()[-1]
                           if (result.stderr or result.stdout).strip() else f"app/report.py terminó con {result.returncode}"})
            return
        files = [name for name in ("report.html", "report.pdf", "report.md") if (output / name).exists()]
        emit("done", {"launch_id": params["launch"], "files": files})
    except Exception as error:  # noqa: BLE001 (cualquier fallo se informa a la interfaz)
        emit("error", {"message": f"{type(error).__name__}: {error}", "traceback": traceback.format_exc()})

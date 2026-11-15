"""
Trabajo «comparar»: ejecuta varias configuraciones sobre las mismas instancias y semillas con app/main.py (con semillas
comunes, para que la comparación sea pareada) y sigue su progreso leyendo su salida.
"""
import re
import subprocess
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROGRESS = re.compile(r"^\[(\d+)/(\d+)\].*transcurrido ([\d:]+) · restante ~([\d:]+)")
SESSION = re.compile(r"^Resultados en (.+)$")
FINISHED = re.compile(r"^Terminado en .*: (\d+) correctas, (\d+) fallidas")


def seconds(text: str) -> int:
    """'1:02:03' o '2 days, 1:02:03' (timedelta de Python) → segundos."""
    days = 0
    if "day" in text:
        head, text = text.split(",", 1)
        days = int(head.split()[0])
    parts = [int(part) for part in text.strip().split(":")]
    while len(parts) < 3:
        parts.insert(0, 0)
    return days * 86400 + parts[0] * 3600 + parts[1] * 60 + parts[2]


def command(params: dict) -> list:
    numbers = [str(int(name.replace("config", ""))) for name in params["configs"]]
    arguments = [sys.executable, "-u", str(ROOT / "app" / "main.py"), "--configs", *numbers, "--runs", str(params["seeds"]),
                 "--workers", str(params["workers"]), "--seed", str(params.get("seed", 1)), "--common-seeds",
                 "--output", params["results_dir"], "--no-images", "--source", "web", "--job", params["job_id"]]
    if params.get("instances"):
        arguments += ["--pattern", *[f"{name}.xpress" for name in params["instances"]]]
    return arguments


def batch(params: dict, queue):
    """Punto de entrada del proceso: params = {job_id, configs, instances (None = todas), seeds, workers, results_dir}."""
    emit = lambda kind, data: queue.put({"type": kind, "data": data})  # noqa: E731
    try:
        total = len(params["configs"]) * params["instance_count"] * params["seeds"]
        process = subprocess.Popen(command(params), cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True, encoding="utf-8", errors="replace", bufsize=1,
                                   start_new_session=sys.platform != "win32")
        emit("start", {"pid": process.pid, "total": total})
        launch, tail, summary = None, [], None
        for line in process.stdout:
            line = line.rstrip()
            tail = (tail + [line])[-20:]
            if match := SESSION.match(line):
                launch = Path(match.group(1).strip()).name
                emit("launch", {"launch_id": launch})
            elif match := PROGRESS.match(line):
                emit("progress", {"done": int(match.group(1)), "total": int(match.group(2)),
                                  "elapsed": seconds(match.group(3)), "remaining": seconds(match.group(4))})
            elif match := FINISHED.match(line):
                summary = {"completed": int(match.group(1)), "failed": int(match.group(2))}
        code = process.wait()
        if code != 0 or summary is None:
            emit("error", {"message": next((line for line in reversed(tail) if line.strip()), f"app/main.py terminó con {code}"),
                           "log": tail})
            return
        emit("done", {"launch_id": launch, **summary})
    except Exception as error:  # noqa: BLE001 (cualquier fallo se informa a la interfaz)
        emit("error", {"message": f"{type(error).__name__}: {error}", "traceback": traceback.format_exc()})

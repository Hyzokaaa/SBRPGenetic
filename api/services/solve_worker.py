"""
Trabajo «resolver»: ejecuta el algoritmo sobre una instancia en un proceso aparte, emite su evolución como eventos
y guarda el resultado como un lanzamiento en results/ (con manifest.json y summary.csv, como app/main.py).
"""
import argparse
import csv
import datetime as dt
import json
import logging
import re
import sys
import time
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ROUTE_PATTERN = re.compile(r"Ruta\d+\[(.*?)\]")
# Como mucho unas 4 soluciones por segundo hacia la interfaz
BEST_INTERVAL = 0.25
OVERRIDABLE = ("initial_population_size", "max_iter", "max_stagnation_iter")


def parse_routes(text: str) -> list:
    """Rutas del CSV de una corrida («Ruta1[School, Stop3, …]») como listas de identificadores de parada."""
    routes = []
    for content in ROUTE_PATTERN.findall(text or ""):
        stops = [name.strip() for name in content.split(",") if name.strip() and name.strip() != "School"]
        routes.append([int(name.replace("Stop", "")) for name in stops])
    return routes


def solve(params: dict, queue):
    """Punto de entrada del proceso: params = {job_id, instance, config, seed, overrides, results_dir}."""
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    logging.disable(logging.WARNING)
    emit = lambda kind, data: queue.put({"type": kind, "data": data})  # noqa: E731
    try:
        from app.executor import run_single
        from app.main import SUMMARY_COLUMNS, create_session, with_reference, write_json
        from src.algorithm.genetic_algorithm.genetic_algorithm_config import operator_label
        from src.analysis.metrics import edge_diversity, population_stats

        instance = Path(params["instance_path"])
        with open(ROOT / "src" / "problems" / "problem_sbrp" / "algorithm" / "genetic_algorithm" /
                  f"{params['config']}.json", encoding="utf-8") as file:
            config_data = json.load(file)
        for key, value in (params.get("overrides") or {}).items():
            if key in OVERRIDABLE:
                config_data[key] = int(value)
        # Operadores cambiados desde la interfaz (validados por la API); un reparto único sustituye al portafolio
        for key, name in (params.get("operators") or {}).items():
            config_data[key] = name
            if key == "stop_assign_strategy":
                config_data.pop("stop_assign_portfolio", None)
        # Una fase por asignación, salvo en el genético híbrido, que las mezcla todas en una sola ejecución
        hybrid = config_data.get("algorithm") == "HYBRID_GA"
        portfolio = [] if hybrid else config_data.get("stop_assign_portfolio") or []
        labels = [operator_label(item) for item in portfolio]

        args = argparse.Namespace(output=params["results_dir"], no_images=True, source="web", job=params["job_id"],
                                  configs=[params["config"]], instance=instance.stem, seed=params["seed"])
        job = {"config": params["config"], "instance": instance.stem, "run": 1, "seed": params["seed"]}
        session, manifest = create_session(args, {params["config"]: config_data}, [instance], [job],
                                           extra={"type": "solve", "job_id": params["job_id"]})
        emit("start", {"launch_id": session.name, "phases_total": max(1, len(portfolio)),
                       "max_iter": config_data.get("max_iter"), "labels": labels})

        state = {"phase": -1, "step": 0, "best": None, "last_best": 0.0}

        def on_generation(generation, population, problem, stats):
            if generation == 0:
                state["phase"] += 1
                label = labels[state["phase"]] if state["phase"] < len(labels) else None
                emit("phase", {"phase": state["phase"], "label": label})
            summary = population_stats(population, problem)
            current = problem.best_solution
            fitness = problem.objective_function(current) if current is not None else None
            improved = fitness is not None and (state["best"] is None or fitness < state["best"] - 1e-9)
            if improved:
                state["best"] = fitness
            emit("progress", {"step": state["step"], "phase": state["phase"], "generation": generation,
                              "best": state["best"], "population_best": summary["best"], "mean": summary["mean"],
                              "feasible": summary["feasible"], "diversity": edge_diversity(population, 60)})
            if improved and time.time() - state["last_best"] >= BEST_INTERVAL:
                state["last_best"] = time.time()
                school = problem.school.id
                emit("best", {"fitness": fitness, "phase": state["phase"],
                              "routes": [[s.id for s in route.stops if s.id != school]
                                         for route in current.get_representation()],
                              "loads": {s.id: s.num_assigned_students for s in problem.stops if s.num_assigned_students}})
            state["step"] += 1

        record = run_single(params["config"], str(session / "configs" / f"{params['config']}.json"), str(instance),
                            1, params["seed"], str(session), save_image=False, on_generation=on_generation)
        record = {"status": "ok", **with_reference(record, instance.stem)}
        with open(session / "summary.csv", "w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(file, fieldnames=SUMMARY_COLUMNS, extrasaction="ignore")
            writer.writeheader()
            writer.writerow(record)
        manifest.update({"status": "finished", "finished": dt.datetime.now().isoformat(timespec="seconds"),
                         "completed": 1, "failed": 0})
        write_json(session / "manifest.json", manifest)

        # La solución final puede diferir de la última emitida (mejora de la asignación tras el algoritmo)
        loads = {}
        for stop_name, students in eval_assignments(record.get("student_assignments", "")).items():
            loads[int(stop_name.replace("Stop", ""))] = len(students)
        emit("best", {"fitness": record["value"], "phase": state["phase"], "final": True,
                      "routes": parse_routes(record.get("routes", "")), "loads": loads})
        emit("done", {"launch_id": session.name, "fitness": record["value"], "gap": record.get("gap"),
                      "best_known": record.get("best_known"), "feasible": record.get("feasible"),
                      "assignment": record.get("assignment") or None,
                      "assignment_changes": record.get("assignment_changes", 0),
                      "time": record.get("execution_time")})
    except Exception as error:  # noqa: BLE001 (cualquier fallo se informa a la interfaz)
        emit("error", {"message": f"{type(error).__name__}: {error}", "traceback": traceback.format_exc()})


def eval_assignments(text: str) -> dict:
    """Asignaciones del CSV ({'Stop3': ['student1', …]}) sin evaluar código arbitrario."""
    import ast
    try:
        value = ast.literal_eval(text) if text else {}
    except (ValueError, SyntaxError):
        return {}
    return value if isinstance(value, dict) else {}

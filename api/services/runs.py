"""Corridas guardadas: lectura de run_<k>.csv, reconstrucción de la solución y revalidación con el validador actual."""
import csv
import re
from pathlib import Path

from api.services import catalog
from api.services.solve_worker import ROUTE_PATTERN, eval_assignments, parse_routes

NAME = re.compile(r"[\w.-]+")


def run_file(launch: Path, config: str, instance: str, run: int):
    """Archivo de la corrida dentro del lanzamiento, o None (nombres validados: nada de rutas arbitrarias)."""
    if not (NAME.fullmatch(config) and NAME.fullmatch(instance)):
        return None
    path = launch / config / instance / f"run_{int(run)}.csv"
    return path if path.exists() else None


def read(path: Path) -> dict:
    with open(path, encoding="utf-8") as file:
        return next(csv.DictReader(file), {})


def loads_of(record: dict) -> dict:
    """Estudiantes por parada ({id: número}) a partir de la columna student_assignments."""
    return {int(stop.replace("Stop", "")): len(students)
            for stop, students in eval_assignments(record.get("student_assignments", "")).items()}


def revalidate(instance: str, record: dict) -> dict:
    """
    Reconstruye el problema con la asignación guardada y la solución con sus rutas, y la vuelve a evaluar con el código
    actual: distancia recalculada y violaciones de las restricciones (lista vacía = factible).
    """
    from src.problems.problem_sbrp.data_io.file_data_input_sbrp import FileDataInputSBRP
    from src.problems.problem_sbrp.model.route import Route
    from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
    from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

    path = catalog.instance_path(instance)
    if path is None:
        return {"available": False, "message": f"No se encontró la instancia {instance}."}
    if not record.get("routes"):
        return {"available": False, "message": "La corrida no guardó rutas (no encontró solución factible)."}
    problem = ProblemSBRP()
    problem.construct(FileDataInputSBRP(str(path)).conform())
    stops = {stop.id: stop for stop in problem.stops}
    students = {student.id: student for student in problem.students}
    try:
        for stop_name, student_names in eval_assignments(record.get("student_assignments", "")).items():
            stop = stops[int(stop_name.replace("Stop", ""))]
            for student_name in student_names:
                students[int(student_name.replace("student", ""))].assigned_stop = stop
                stop.num_assigned_students += 1
        routes = []
        for content in ROUTE_PATTERN.findall(record["routes"]):
            names = [name.strip() for name in content.split(",") if name.strip()]
            routes.append(Route(stops=[problem.school if name == "School" else stops[int(name.replace("Stop", ""))]
                                       for name in names]))
    except (KeyError, ValueError) as error:
        return {"available": False, "message": f"La corrida guardada no corresponde a la instancia: {error}"}
    solution = SolutionRouteSBRP(routes=routes)
    return {"available": True, "value": problem.objective_function(solution), "violations": problem.violations(solution)}


def detail(launch: Path, config: str, instance: str, run: int):
    """Corrida guardada con sus rutas, cargas por parada y la revalidación, o None si no existe."""
    path = run_file(launch, config, instance, run)
    if path is None:
        return None
    record = read(path)
    number = lambda key, cast=float: cast(record[key]) if record.get(key) not in (None, "") else None  # noqa: E731
    return {
        "launch": launch.name, "config": config, "instance": instance, "run": int(run), "seed": number("seed", int),
        "value": number("value"), "iteration": number("iteration", int), "execution_time": number("execution_time"),
        "stop_reason": record.get("stop_reason") or None, "stop_iteration": number("stop_iteration", int),
        "feasible": record.get("feasible") == "True", "violations": record.get("violations") or None,
        "assignment": record.get("assignment") or None, "assignment_changes": number("assignment_changes", int) or 0,
        "routes": parse_routes(record.get("routes", "")), "loads": loads_of(record),
        "has_config": (launch / "configs" / f"{config}.json").exists(),
        "revalidation": revalidate(instance, record),
    }

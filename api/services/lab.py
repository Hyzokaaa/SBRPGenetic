"""
Laboratorio de operadores: genera una población, cruza o muta dos de sus individuos y explica el resultado (qué aristas
hereda el hijo de cada padre, cuánto cambia la distancia y qué corrige la reparación).

No guarda estado: la población se reconstruye a partir de sus parámetros (instancia, reparto, rutas iniciales, tamaño y
semilla), que la determinan por completo; las últimas se conservan en caché.
"""
import random
import threading
from functools import lru_cache

from api.services import catalog
from src.algorithm.genetic_algorithm.genetic_algorithm_config import instantiate
from src.analysis.metrics import edge_origin, inheritance, solution_edges
from src.operators.crossover.crossover_parameters import CrossoverParameters
from src.operators.distance.distance_euclidean import EuclideanDistance
from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
from src.operators.mutation.mutation_parameters import MutationParameters
from src.operators.repair.repair_parameters import RepairParameters
from src.problems.problem_sbrp.algorithm.genetic_algorithm.operators_enum import Operators, STOP_SPACE_OPERATORS
from src.problems.problem_sbrp.data_io.file_data_input_sbrp import FileDataInputSBRP
from src.problems.problem_sbrp.model.school import School
from src.problems.problem_sbrp.operators.initial_solution.initial_solution_conform_operator_sbrp import \
    InitialSolutionOperatorSBRP
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP

# El azar de los operadores usa el módulo random global: una operación del laboratorio a la vez
LOCK = threading.Lock()
DEFAULTS = {"assignment": "H_STUDENT_TO_CLOSEST_STOP_STRATEGY", "route_generator": "RANDOM_ROUTE_GENERATION_STRATEGY",
            "crossover": "EAX_CROSSOVER_OPERATOR_SBRP", "mutation": "COMPOSITE_MUTATION_OPERATOR_SBRP"}


def families() -> dict:
    """Nombres del enumerado de operadores por familia (las del laboratorio y las de una configuración)."""
    names = [operator.name for operator in Operators if operator.name not in STOP_SPACE_OPERATORS]
    return {
        "assignment": [n for n in names if n.endswith("_STRATEGY") and "STUDENT" in n],
        "route_generator": [n for n in names if "ROUTE_GENERAT" in n],
        "selection": [n for n in names if "SELECTION" in n],
        "crossover": [n for n in names if "CROSSOVER" in n],
        "mutation": [n for n in names if "MUTATION" in n and "DIVERSITY" not in n],
        "replacement": [n for n in names if "REPLACEMENT" in n and "ASSIGNMENT_IMPROVEMENT" not in n],
        "diversity": [n for n in names if "DIVERSITY" in n],
        "assignment_improvement": [n for n in names if "ASSIGNMENT_IMPROVEMENT" in n],
    }


def check(family: str, name: str):
    if name not in families()[family]:
        raise ValueError(f"{name} no es un operador de la familia {family}.")


def route_ids(solution) -> list:
    return [[stop.id for stop in route.stops if stop is not None and not isinstance(stop, School)]
            for route in solution.get_representation()]


def describe(problem, solution) -> dict:
    violations = problem.violations(solution)
    return {"value": problem.objective_function(solution), "routes": route_ids(solution), "feasible": not violations,
            "violations": violations}


@lru_cache(maxsize=4)
def population(instance: str, assignment: str, route_generator: str, size: int, seed: int) -> tuple:
    """(problema, individuos) de la población inicial; los infactibles se reparan, como en el algoritmo."""
    check("assignment", assignment)
    check("route_generator", route_generator)
    path = catalog.instance_path(instance)
    if path is None:
        raise ValueError(f"No existe la instancia {instance}.")
    random.seed(seed)
    problem = ProblemSBRP()
    problem.construct(FileDataInputSBRP(str(path)).conform())
    instantiate(assignment).generate_stop_assign(problem, EuclideanDistance())
    parameters = InitialConstructionParameters(problem=problem, distance_operator=EuclideanDistance(),
                                               route_generator_strategy=instantiate(route_generator))
    repair = instantiate("REPAIR_OPERATOR_SBRP")
    individuals = []
    for _ in range(size):
        solution = InitialSolutionOperatorSBRP().generate(parameters)
        if problem.violations(solution):
            solution = repair.repair(RepairParameters(problem=problem, solutions=[solution], parents=[solution]))[0]
        individuals.append(solution)
    return problem, tuple(individuals)


def loads(problem) -> dict:
    return {stop.id: stop.num_assigned_students for stop in problem.stops if stop.num_assigned_students}


def population_view(params: dict) -> dict:
    with LOCK:
        problem, individuals = population(**params)
        return {"loads": loads(problem), "individuals": [{"index": index, **describe(problem, solution)}
                                for index, solution in enumerate(individuals)]}


def edges(origin: dict) -> list:
    """Aristas con su origen ([u, v, origen]); 0 es la escuela."""
    return [[u, v, kind] for (u, v), kind in sorted(origin.items())]


def child_view(problem, child, own, other, parent_a, parent_b) -> dict:
    origin = edge_origin(child, parent_a, parent_b)
    counts = {kind: sum(1 for value in origin.values() if value == kind) for kind in ("A", "B", "AB", "nueva")}
    value, own_value = problem.objective_function(child), problem.objective_function(own)
    return {**describe(problem, child), "edges": edges(origin), "counts": counts,
            "change": (value - own_value) / own_value if own_value else None,
            "better_than_both": value < min(problem.objective_function(parent_a), problem.objective_function(parent_b)) - 1e-9,
            "inheritance": inheritance(child, own, other)}


def crossover(params: dict, a: int, b: int, operator: str, seed: int) -> dict:
    """Cruza los individuos a y b: los dos hijos antes y después de reparar, con el origen de cada arista."""
    check("crossover", operator)
    with LOCK:
        problem, individuals = population(**params)
        parent_a, parent_b = individuals[a], individuals[b]
        random.seed(seed)
        children = instantiate(operator).crossover(CrossoverParameters(problem=problem, parent1=parent_a, parent2=parent_b))
        repaired = instantiate("REPAIR_OPERATOR_SBRP").repair(
            RepairParameters(problem=problem, solutions=list(children), parents=[parent_a, parent_b]))
        stage = lambda pair: [child_view(problem, pair[0], parent_a, parent_b, parent_a, parent_b),  # noqa: E731
                              child_view(problem, pair[1], parent_b, parent_a, parent_a, parent_b)]
        return {"operator": operator, "parents": [describe(problem, parent_a), describe(problem, parent_b)],
                "raw": stage(children), "repaired": stage(repaired)}


def mutation(params: dict, a: int, operator: str, times: int, seed: int) -> dict:
    """Aplica la mutación times veces al individuo a: aristas conservadas y nuevas, y la distancia tras cada paso."""
    check("mutation", operator)
    with LOCK:
        problem, individuals = population(**params)
        parent = individuals[a]
        mutated = parent.copy()
        random.seed(seed)
        mutate = instantiate(operator)
        steps = []
        for step in range(times):
            mutate.mutate(MutationParameters(problem=problem, solution=mutated, distance_operator=EuclideanDistance()))
            violations = problem.violations(mutated)
            steps.append({"step": step + 1, "value": problem.objective_function(mutated), "feasible": not violations})
        before, after = solution_edges(parent), solution_edges(mutated)
        origin = {edge: ("AB" if edge in before else "nueva") for edge in after}
        return {"operator": operator, "parent": describe(problem, parent), "result": describe(problem, mutated),
                "edges": edges(origin), "new": len(after - before), "removed": len(before - after), "steps": steps}

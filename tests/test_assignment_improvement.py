import collections
import random

import pytest

from conftest import CONFIGS, INSTANCES, load_problem, operator, population, solution, synthetic_problem
from src.algorithm.genetic_algorithm.genetic_algorithm_config import GeneticAlgorithmConfig
from src.algorithm.genetic_algorithm.genetic_algorithm_executor import GeneticAlgorithmExecutor
from src.operators.distance.distance_euclidean import EuclideanDistance
from src.problems.problem_parameters import ProblemParameters
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP

REMOVAL = "STOP_REMOVAL_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP"


def problem_with(stops, students, assignment, routes, capacity, w):
    """Problema sintético con la asignación (índice de parada por estudiante) y las rutas indicadas."""
    problem = ProblemSBRP()
    problem.construct(ProblemParameters(EuclideanDistance(), (0, 0), stops, students, len(stops), capacity, w))
    for student, stop_index in zip(problem.students, assignment):
        stop = problem.stops[stop_index]
        student.assigned_stop = stop
        stop.num_assigned_students += 1
    problem.best_solution = solution(problem, *routes)
    return problem


def consistent(problem):
    counts = collections.Counter(student.assigned_stop.id for student in problem.students)
    return all(stop.num_assigned_students == counts.get(stop.id, 0) for stop in problem.stops)


def test_closes_a_stop_whose_students_can_walk_to_another_visited_stop():
    # A (0, 10) y B (2, 10) en la misma ruta; los estudiantes de B alcanzan A con sitio
    problem = problem_with([(0, 10), (2, 10)], [(0, 9), (2, 9), (1.5, 10)], [0, 1, 1], [[1, 2]], 5, 3)
    before = problem.objective_function(problem.best_solution)
    assert operator(REMOVAL).improve(problem, EuclideanDistance()) == 1
    assert problem.objective_function(problem.best_solution) < before
    assert problem.violations(problem.best_solution) == [] and consistent(problem)


def test_keeps_a_stop_when_a_student_cannot_reach_another():
    # El estudiante de B (12, 0) está demasiado lejos de A (0, 10): B no se puede cerrar ni A tampoco (capacidad)
    problem = problem_with([(0, 10), (12, 0)], [(0, 9), (12, 1)], [0, 1], [[1], [2]], 1, 3)
    assert operator(REMOVAL).improve(problem, EuclideanDistance()) == 0
    assert problem.violations(problem.best_solution) == []


def test_uses_a_reassignment_chain_when_no_direct_move_fits():
    # Paradas A (0, 10), B (4, 10) y C (8, 10), capacidad 2, cada una en su ruta. El estudiante de C solo alcanza B,
    # que está llena: para cerrar C, un estudiante de B que también alcanza A pasa a A y deja sitio en B.
    problem = problem_with([(0, 10), (4, 10), (8, 10)], [(0, 9), (2, 10), (4, 9), (6, 10)], [0, 1, 1, 2],
                           [[1], [2], [3]], 2, 2.5)
    assert operator(REMOVAL).improve(problem, EuclideanDistance()) == 1
    assert [student.assigned_stop.id for student in problem.students] == [1, 1, 2, 2]
    assert problem.violations(problem.best_solution) == [] and consistent(problem)
    assert sorted(len(route.stops) - 2 for route in problem.best_solution.get_representation()) == [1, 1]


@pytest.mark.parametrize("instance", ["inst21-7s5-100-c25-w20", "inst54-7s20-100-c50-w20", "inst102-5s80-400-c50-w20"])
def test_ga_with_stop_removal_is_feasible_and_never_worse(instance):
    results = {}
    for improver in (None, REMOVAL):
        random.seed(2)
        config = GeneticAlgorithmConfig()
        config.load_from_file(str(CONFIGS / "config14.json"), str(INSTANCES / "real" / f"{instance}.xpress"))
        config.initial_population_size, config.max_iter, config.max_stagnation_iter = 30, 5, 6
        config.assignment_improvement_operator = operator(improver) if improver else None
        problem, fitness, *_ = GeneticAlgorithmExecutor().execute(config)
        assert problem.violations(problem.best_solution) == [] and consistent(problem)
        assert fitness == pytest.approx(problem.objective_function(problem.best_solution))
        results[improver] = fitness
    assert results[REMOVAL] <= results[None] + 1e-9


REPLACEMENT = "STOP_REPLACEMENT_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP"


def test_replaces_a_stop_with_a_closer_unvisited_one():
    # Escuela en (0, 0). La ruta visita B (0, 10); A (0, 7), sin visitar, está más cerca y la alcanzan los dos
    problem = problem_with([(0, 7), (0, 10)], [(0, 8.5), (0, 9)], [1, 1], [[2]], 5, 2)
    before = problem.objective_function(problem.best_solution)
    assert operator(REPLACEMENT).improve(problem, EuclideanDistance()) == 1
    assert [[stop.id for stop in route.stops if stop.id] for route in problem.best_solution.get_representation()] == [[1]]
    assert problem.objective_function(problem.best_solution) < before
    assert problem.violations(problem.best_solution) == [] and consistent(problem)


def test_does_not_replace_when_a_student_cannot_reach_the_new_stop():
    # El segundo estudiante no alcanza A: sustituir B por A dejaría a un estudiante sin parada
    problem = problem_with([(0, 7), (0, 10)], [(0, 8.5), (0, 11.5)], [1, 1], [[2]], 5, 2)
    assert operator(REPLACEMENT).improve(problem, EuclideanDistance()) == 0
    assert problem.violations(problem.best_solution) == []


@pytest.mark.parametrize("instance", ["inst54-7s20-100-c50-w20", "inst77-6s40-200-c25-w20", "inst102-5s80-400-c50-w20"])
def test_composite_improvement_is_feasible_and_never_worse_than_removal_alone(instance):
    results = {}
    for improver in (REMOVAL, "COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP"):
        random.seed(3)
        config = GeneticAlgorithmConfig()
        config.load_from_file(str(CONFIGS / "config14.json"), str(INSTANCES / "real" / f"{instance}.xpress"))
        config.initial_population_size, config.max_iter, config.max_stagnation_iter = 30, 5, 6
        config.assignment_improvement_operator = operator(improver)
        problem, fitness, *_ = GeneticAlgorithmExecutor().execute(config)
        assert problem.violations(problem.best_solution) == [] and consistent(problem)
        results[improver] = fitness
    assert results["COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP"] <= results[REMOVAL] + 1e-9


def test_replacement_rejects_invalid_neighbors():
    with pytest.raises(ValueError):
        operator(REPLACEMENT, neighbors=0)


def test_does_not_replace_when_the_route_would_get_longer():
    # La ruta visita A (0, 7); B (0, 10), sin visitar, también es alcanzable pero está más lejos de la escuela
    problem = problem_with([(0, 7), (0, 10)], [(0, 8.5), (0, 9)], [0, 0], [[1]], 5, 2)
    assert operator(REPLACEMENT).improve(problem, EuclideanDistance()) == 0


FLOW = "FLOW_LOCAL_SEARCH_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP"


def test_flow_rebalances_students_so_that_two_stops_share_a_bus():
    # Capacidad 2. P (0, 10) y Q (2, 10) están juntas; F (-2, 12) queda aparte. El estudiante m alcanza P y F y va en
    # P con p; q va solo en Q y f solo en F (3 buses). Si m pasa a F, P y Q caben en un solo bus: eso no lo puede
    # hacer ni el cierre ni la sustitución (no hay paradas que cerrar ni libres), solo repartir de otra forma.
    problem = problem_with([(0, 10), (2, 10), (-2, 12)], [(0, 9.5), (-1, 11), (2, 9.5), (-2, 12.5)], [0, 0, 1, 2],
                           [[1], [2], [3]], 2, 1.5)
    assert operator("COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP").improve(problem, EuclideanDistance()) == 0
    assert operator(FLOW).improve(problem, EuclideanDistance()) >= 1
    assert problem.objective_function(problem.best_solution) == pytest.approx(24.331 + 22.198, abs=1e-3)
    assert problem.violations(problem.best_solution) == [] and consistent(problem)
    assert [student.assigned_stop.id for student in problem.students] == [1, 3, 2, 3]


def test_flow_closes_a_stop_with_a_reassignment_chain():
    # El mismo caso que el cierre en cadena: C se cierra moviendo a un estudiante de B a A
    problem = problem_with([(0, 10), (4, 10), (8, 10)], [(0, 9), (2, 10), (4, 9), (6, 10)], [0, 1, 1, 2],
                           [[1], [2], [3]], 2, 2.5)
    before = problem.objective_function(problem.best_solution)
    assert operator(FLOW).improve(problem, EuclideanDistance()) >= 1
    assert problem.objective_function(problem.best_solution) < before
    assert problem.violations(problem.best_solution) == [] and consistent(problem)


def test_flow_does_nothing_when_no_move_helps():
    problem = problem_with([(0, 10), (12, 0)], [(0, 9), (12, 1)], [0, 1], [[1], [2]], 1, 3)
    assert operator(FLOW).improve(problem, EuclideanDistance()) == 0
    assert problem.violations(problem.best_solution) == []


@pytest.mark.parametrize("params", [{"neighbors": -1}, {"exact_size": 0}, {"time_limit": 0}])
def test_flow_rejects_invalid_parameters(params):
    with pytest.raises(ValueError):
        operator(FLOW, **params)


@pytest.mark.parametrize("instance", ["inst37-7s10-100-c25-w20", "inst64-2s20-200-c50-w40", "inst102-5s80-400-c50-w20"])
def test_config22_is_feasible_and_never_worse_than_config19(instance):
    results = {}
    for name in ("config19", "config22"):
        random.seed(4)
        config = GeneticAlgorithmConfig()
        config.load_from_file(str(CONFIGS / f"{name}.json"), str(INSTANCES / "real" / f"{instance}.xpress"))
        config.initial_population_size, config.max_iter, config.max_stagnation_iter = 30, 5, 6
        config.tournament_size = 5
        problem, fitness, *_ = GeneticAlgorithmExecutor().execute(config)
        assert problem.violations(problem.best_solution) == [] and consistent(problem)
        assert fitness == pytest.approx(problem.objective_function(problem.best_solution))
        results[name] = fitness
    assert results["config22"] <= results["config19"] + 1e-9
    if instance.startswith("inst37"):
        assert results["config22"] == pytest.approx(178.276, abs=1e-3)  # óptimo probado (178.28)


def test_set_assignment_restores_the_assignment_and_the_loads():
    problem = problem_with([(0, 10), (2, 10)], [(0, 9), (2, 9), (1.5, 10)], [0, 1, 1], [[1, 2]], 5, 3)
    saved = problem.assignment()
    problem.set_assignment([problem.stops[0]] * 3)
    assert [stop.num_assigned_students for stop in problem.stops] == [3, 0] and consistent(problem)
    problem.set_assignment(saved)
    assert problem.assignment() == saved and [stop.num_assigned_students for stop in problem.stops] == [1, 2]


def population_step(improver, elite):
    from src.problems.problem_sbrp.operators.assignment_improvement.population_assignment_improvement import \
        PopulationAssignmentImprovement
    return PopulationAssignmentImprovement(improver, EuclideanDistance(), operator("REPAIR_OPERATOR_SBRP"), elite=elite)


def inst37_with_population(size=12):
    problem = load_problem("real/inst37-7s10-100-c25-w20.xpress")
    individuals = population(problem, "H_CLOSEST_NEIGHBOR_ROUTE_GENERATION_STRATEGY", size)
    problem.update_best_solution(0, 0, False, individuals)
    return problem, individuals


def test_population_improvement_adopts_a_better_assignment_and_adapts_the_population():
    problem, individuals = inst37_with_population()
    before, assignment = problem.objective_function(problem.best_solution), problem.assignment()
    improver = operator("COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP", operators=[REMOVAL, FLOW])
    adapted, changes = population_step(improver, elite=3)(individuals, problem)
    assert changes > 0 and problem.assignment() != assignment and consistent(problem)
    assert len(adapted) == len(individuals) and adapted[0] is problem.best_solution
    assert problem.objective_function(problem.best_solution) < before
    # Con la nueva asignación, todos los individuos son factibles y ninguno es mejor que la solución mejorada
    assert all(problem.is_feasible(s) for s in adapted)
    assert min(map(problem.objective_function, adapted)) == problem.objective_function(problem.best_solution)


def test_population_improvement_leaves_everything_as_it_was_when_nothing_improves():
    problem, individuals = inst37_with_population()
    best, assignment = problem.best_solution, problem.assignment()
    adapted, changes = population_step(operator("NO_ASSIGNMENT_IMPROVEMENT_OPERATOR"), elite=3)(individuals, problem)
    assert (adapted, changes) == (individuals, 0)
    assert problem.best_solution is best and problem.assignment() == assignment

import random

import pytest

from conftest import load_problem, operator, population
from src.operators.crossover.crossover_parameters import CrossoverParameters
from src.operators.mutation.mutation_parameters import MutationParameters
from src.operators.repair.repair_parameters import RepairParameters
from src.problems.problem_sbrp.operators.flow.stop_space import StopSpace
from test_ga import run_ga

INSTANCE = "real/inst78-1s40-200-c50-w20.xpress"


@pytest.fixture
def flow_problem():
    problem = load_problem(INSTANCE)
    individuals = population(problem, "H_CLOSEST_NEIGHBOR_ROUTE_GENERATION_STRATEGY", 6)
    problem.set_feasibility("flow")
    return problem, individuals


def stop_sets(problem, individual):
    return frozenset(StopSpace.of(problem).routes(individual))


def test_flow_feasibility_only_asks_for_a_feasible_distribution(flow_problem):
    problem, individuals = flow_problem
    space = StopSpace.of(problem)
    assert all(problem.is_feasible(individual) for individual in individuals)
    # Cerrar una parada cuyos estudiantes caben en otras visitadas: factible por flujo, no con la asignación fija
    routes = space.routes(individuals[0])
    for r, stops in enumerate(routes):
        for stop in sorted(stops):
            candidate = routes[:r] + [stops - {stop}] + routes[r + 1:]
            if space.feasible([s for s in candidate if s]) and space.stops_by_id[stop].num_assigned_students:
                solution = space.solution([s for s in candidate if s])
                assert problem.is_feasible(solution)
                problem.set_feasibility("assignment")
                assert not problem.is_feasible(solution)
                return
    pytest.fail("No se encontró ninguna parada que cerrar")


def test_violation_degree_counts_the_students_without_a_place(flow_problem):
    problem, individuals = flow_problem
    space = StopSpace.of(problem)
    routes = space.routes(individuals[0])
    solution = space.solution(routes[1:])
    assert problem.constraint_violation(solution) == space.missing(routes[1:]) > 0


def test_unknown_feasibility_is_rejected():
    with pytest.raises(ValueError, match="Factibilidad"):
        load_problem(INSTANCE).set_feasibility("magic")


def test_stop_mutation_keeps_feasibility_and_changes_the_visited_stops(flow_problem):
    problem, individuals = flow_problem
    random.seed(3)
    mutation = operator("STOP_MUTATION_OPERATOR_SBRP")
    solution = individuals[0].copy()
    seen = {stop_sets(problem, solution)}
    for _ in range(20):
        mutation.mutate(MutationParameters(problem=problem, solution=solution))
        assert problem.is_feasible(solution)
        seen.add(stop_sets(problem, solution))
    assert len(seen) > 5


def test_crossover_and_repair_give_feasible_children_from_both_parents(flow_problem):
    problem, individuals = flow_problem
    random.seed(4)
    mutation = operator("STOP_MUTATION_OPERATOR_SBRP")
    for individual in individuals:  # padres con paradas distintas
        for _ in range(5):
            mutation.mutate(MutationParameters(problem=problem, solution=individual))
    crossover, repair = operator("ROUTE_INHERITANCE_CROSSOVER_OPERATOR_SBRP"), operator("FLOW_REPAIR_OPERATOR_SBRP")
    for parent1, parent2 in zip(individuals, individuals[1:]):
        children = crossover.crossover(CrossoverParameters(problem=problem, parent1=parent1, parent2=parent2))
        children = repair.repair(RepairParameters(problem=problem, solutions=list(children), parents=[parent1, parent2]))
        for child in children:
            assert problem.is_feasible(child)
            assert len(StopSpace.of(problem).routes(child)) <= len(problem.vehicles)


def test_repair_resolves_duplicated_stops_and_missing_students(flow_problem):
    problem, individuals = flow_problem
    space = StopSpace.of(problem)
    routes = space.routes(individuals[0])
    broken = space.solution([routes[0] | routes[1]] + routes[1:-1])  # repite paradas y pierde la última ruta
    assert not problem.is_feasible(broken)
    repaired = operator("FLOW_REPAIR_OPERATOR_SBRP").repair(RepairParameters(problem=problem, solutions=[broken]))[0]
    assert problem.is_feasible(repaired)


def test_flow_education_never_worsens(flow_problem):
    problem, individuals = flow_problem
    education = operator("FLOW_EDUCATION_OPERATOR_SBRP", max_moves=3)
    improved = 0
    for individual in individuals:
        before = problem.objective_function(individual)
        copy = individual.copy()
        improved += education.improve(copy, problem) > 0
        assert problem.is_feasible(copy) and problem.objective_function(copy) <= before + 1e-7
    assert improved > 0


def test_flow_education_without_a_move_limit_reaches_a_local_optimum(flow_problem):
    problem, _ = flow_problem
    limited = StopSpace.of(problem).solution([frozenset([stop.id]) for stop in problem.stops
                                              if stop.num_assigned_students])
    full = limited.copy()
    assert operator("FLOW_EDUCATION_OPERATOR_SBRP").improve(limited, problem) == 5  # el límite por defecto
    education = operator("FLOW_EDUCATION_OPERATOR_SBRP", max_moves=None)
    assert education.improve(full, problem) > 5
    assert education.improve(full, problem) == 0
    assert problem.objective_function(full) < problem.objective_function(limited)
    with pytest.raises(ValueError, match="max_moves"):
        operator("FLOW_EDUCATION_OPERATOR_SBRP", max_moves=0)


def test_initial_construction_gives_different_stop_sets(flow_problem):
    problem, _ = flow_problem
    from src.operators.distance.distance_euclidean import EuclideanDistance
    from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
    random.seed(5)
    parameters = InitialConstructionParameters(problem=problem, distance_operator=EuclideanDistance(),
                                               route_generator_strategy=operator(
                                                   "H_CLOSEST_NEIGHBOR_AND_RANDOM_ROUTE_GENERATOR_STRATEGY"))
    construction = operator("STOP_SPACE_INITIAL_SOLUTION_OPERATOR_SBRP")
    solutions = [construction.generate(parameters) for _ in range(8)]
    assert all(problem.is_feasible(solution) for solution in solutions)
    assert len({frozenset().union(*StopSpace.of(problem).routes(s)) for s in solutions}) > 3


STOP_SPACE = dict(feasibility="flow", initial_construction_operator=operator("STOP_SPACE_INITIAL_SOLUTION_OPERATOR_SBRP"),
                  crossover_operator=operator("ROUTE_INHERITANCE_CROSSOVER_OPERATOR_SBRP"),
                  mutation_operator=operator("STOP_MUTATION_OPERATOR_SBRP"),
                  repair_operator=operator("FLOW_REPAIR_OPERATOR_SBRP"))


@pytest.mark.parametrize("extra", [{}, dict(algorithm="MEMETIC", local_search_interval=0, education_rate=0.2,
                                            route_improvement_operator=operator("FLOW_EDUCATION_OPERATOR_SBRP"))])
def test_ga_in_the_stop_space_is_feasible_reproducible_and_leaves_a_coherent_assignment(extra):
    first = run_ga(22, seed=7, **STOP_SPACE, **extra)
    second = run_ga(22, seed=7, **STOP_SPACE, **extra)
    problem = first[0]
    assert first[1:3] == second[1:3]
    assert problem.is_feasible(problem.best_solution)
    # Tras la ejecución, la asignación del problema corresponde a la mejor solución
    problem.set_feasibility("assignment")
    assert problem.is_feasible(problem.best_solution)

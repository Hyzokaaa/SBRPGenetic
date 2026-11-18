import pytest

from conftest import load_problem, operator, population, solution, synthetic_problem
from test_ga import run_ga


def stop_ids(problem, individual):
    school = problem.school.id
    return sorted(stop.id for route in individual.get_representation() for stop in route.stops if stop.id != school)


def test_two_opt_untangles_a_route():
    problem = synthetic_problem([(1, 0), (2, 0), (3, 0), (4, 0)], [1, 1, 1, 1], vehicles=1, capacity=10)
    individual = solution(problem, [1, 3, 2, 4])
    assert operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP").improve(individual, problem) > 0
    assert problem.objective_function(individual) == pytest.approx(8)


def test_relocate_moves_a_stop_to_the_route_that_passes_next_to_it():
    problem = synthetic_problem([(10, 0), (10, 1), (0, 10), (0, 11)], [1, 1, 1, 1], vehicles=2, capacity=3)
    individual = solution(problem, [1], [3, 4, 2])
    operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP").improve(individual, problem)
    routes = sorted(tuple(stop.id for stop in route.stops[1:-1]) for route in individual.get_representation())
    assert sorted(map(sorted, routes)) == [[1, 2], [3, 4]]


def test_relocate_respects_the_bus_capacity():
    problem = synthetic_problem([(10, 0), (10, 1), (0, 10), (0, 11)], [5, 1, 1, 5], vehicles=2, capacity=6)
    individual = solution(problem, [1], [3, 4, 2])
    operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP").improve(individual, problem)
    assert problem.is_feasible(individual)
    assert all(route.students <= 6 for route in individual.get_representation())


def test_never_worsens_and_keeps_the_visited_stops_and_feasibility():
    problem = load_problem("real/inst78-1s40-200-c50-w20.xpress")
    improver = operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP")
    improved = 0
    for individual in population(problem, "RANDOM_ROUTE_GENERATION_STRATEGY", 8):
        before, stops = problem.objective_function(individual), stop_ids(problem, individual)
        copy = individual.copy()
        improved += improver.improve(copy, problem) > 0
        assert problem.objective_function(copy) <= before + 1e-7
        assert stop_ids(problem, copy) == stops and problem.is_feasible(copy)
    assert improved == 8


def test_memetic_educates_the_children_and_stays_reproducible():
    options = dict(algorithm="MEMETIC", local_search_interval=0,
                   route_improvement_operator=operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP"), education_rate=1.0)
    first, second = run_ga(22, seed=5, **options), run_ga(22, seed=5, **options)
    assert first[1:3] == second[1:3]
    assert first[0].is_feasible(first[0].best_solution)

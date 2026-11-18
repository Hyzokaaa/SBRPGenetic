import itertools

import pytest

from conftest import load_problem, synthetic_problem
from src.operators.distance.distance_euclidean import EuclideanDistance
from src.problems.problem_sbrp.operators.flow.route_sequencer import RouteSequencer
from src.problems.problem_sbrp.operators.flow.student_flow import StudentFlow


def brute_force(sequencer, stops):
    return min(sequencer.length(order) for order in itertools.permutations(stops))


def test_exact_tour_is_the_shortest():
    problem = synthetic_problem([(3, 1), (1, 4), (-2, 2), (5, 5), (-1, -3), (4, -2)], [1] * 6, vehicles=1,
                                capacity=10)
    sequencer = RouteSequencer(problem)
    stops = frozenset(range(1, 7))
    length, order = sequencer.tour(stops)
    assert length == pytest.approx(brute_force(sequencer, stops))
    assert sorted(order) == sorted(stops) and sequencer.length(order) == pytest.approx(length)


def test_heuristic_tour_visits_every_stop_and_is_close_to_the_exact_one():
    problem = synthetic_problem([(3, 1), (1, 4), (-2, 2), (5, 5), (-1, -3), (4, -2), (2, 2)], [1] * 7, vehicles=1,
                                capacity=10)
    exact, heuristic = RouteSequencer(problem), RouteSequencer(problem, exact_size=1)
    stops = frozenset(range(1, 8))
    length, order = heuristic.tour(stops)
    assert sorted(order) == sorted(stops)
    assert exact.tour(stops)[0] - 1e-9 <= length <= 1.1 * exact.tour(stops)[0]


def test_remember_keeps_a_given_order_only_if_it_is_shorter():
    problem = synthetic_problem([(1, 0), (2, 0), (3, 0)], [1] * 3, vehicles=1, capacity=10)
    sequencer = RouteSequencer(problem)
    sequencer.remember([2, 1, 3])
    assert sequencer.tour(frozenset([1, 2, 3]))[0] == pytest.approx(6)


def test_sequencer_rejects_invalid_parameters():
    problem = synthetic_problem([(1, 0)], [1], vehicles=1, capacity=10)
    with pytest.raises(ValueError):
        RouteSequencer(problem, exact_size=0)


@pytest.fixture(scope="module")
def inst37():
    return load_problem("real/inst37-7s10-100-c25-w20.xpress")


def test_start_keeps_a_feasible_assignment(inst37):
    flow = StudentFlow(inst37, EuclideanDistance())
    stops = {student.assigned_stop.id for student in inst37.students}
    loads = {s: sum(1 for student in inst37.students if student.assigned_stop.id == s) for s in stops}
    routes, current, load = [], set(), 0
    for s in sorted(stops):  # rutas que respetan la capacidad con la asignación actual
        if load + loads[s] > inst37.bus_capacity:
            routes.append(frozenset(current))
            current, load = set(), 0
        current.add(s)
        load += loads[s]
    routes.append(frozenset(current))
    route_of, amounts, load = flow.start(routes)
    # La asignación actual ya cabe: cada bus lleva a los mismos estudiantes que antes
    assert load == [sum(loads[s] for s in stops) for stops in routes]
    assignment = flow.assignment(routes, amounts)
    # Los estudiantes de un mismo grupo son intercambiables: se conserva cuántos lleva cada bus, no quiénes
    assert [sum(1 for s in assignment if route_of[s] == r) for r in range(len(routes))] == load
    assert all(s in flow.student_reach[i] for i, s in enumerate(assignment))


def test_start_moves_students_to_make_room_and_detects_infeasibility(inst37):
    flow = StudentFlow(inst37, EuclideanDistance())
    every_stop = frozenset(stop.id for stop in inst37.stops)
    # Todas las paradas en un solo bus: solo es factible si caben todos los estudiantes
    state = flow.start([every_stop])
    assert (state is not None) == (len(inst37.students) <= inst37.bus_capacity)
    # Con todas las paradas repartidas en buses de sobra, siempre hay reparto, y cada estudiante alcanza su parada
    routes = [frozenset([s]) for s in sorted(every_stop)]
    route_of, amounts, load = flow.start(routes)
    assignment = flow.assignment(routes, amounts)
    assert all(s in flow.student_reach[i] for i, s in enumerate(assignment))
    assert max(load) <= inst37.bus_capacity
    # Sin paradas no hay reparto
    assert flow.start([frozenset()]) is None

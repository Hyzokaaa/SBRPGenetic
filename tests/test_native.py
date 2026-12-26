"""La versión en C debe dar exactamente lo mismo que la de Python (python -m src.native.build para compilarla)."""
import copy
import random
from collections import Counter

import pytest

from src.native import held_karp, student_flow as compiled
from src.problems.problem_sbrp.operators.flow.route_sequencer import RouteSequencer
from src.problems.problem_sbrp.operators.flow.student_flow import StudentFlow

pytestmark = pytest.mark.skipif(held_karp.native is None or compiled.native is None, reason="código en C sin compilar")


@pytest.mark.parametrize("seed", range(12))
def test_held_karp_matches_python(seed, monkeypatch):
    rng = random.Random(seed)
    # Coordenadas enteras en los pares: muchos empates, donde el orden de las comparaciones importa
    points = [(rng.randrange(6), rng.randrange(6)) if seed % 2 == 0 else (rng.random(), rng.random())
              for _ in range(20)]
    sequencer = RouteSequencer.__new__(RouteSequencer)
    sequencer.matrix = [[((a - c) ** 2 + (b - d) ** 2) ** 0.5 for c, d in points] for a, b in points]
    subsets = [tuple(sorted(rng.sample(range(1, 20), size))) for size in range(2, 9)]
    fast = [sequencer.exact(subset) for subset in subsets]
    monkeypatch.setattr(held_karp, "native", None)
    assert fast == [sequencer.exact(subset) for subset in subsets]


def random_flow(rng):
    """StudentFlow sin problema detrás, con un estado factible a medio llenar y unidades pendientes."""
    stops, routes, capacity = rng.randint(4, 30), rng.randint(1, 9), rng.randint(2, 25)
    students = StudentFlow.__new__(StudentFlow)
    students.capacity = capacity
    students.group_reach = list({frozenset(rng.sample(range(1, stops + 1), rng.randint(0, min(5, stops))))
                                 for _ in range(rng.randint(2, 40))})
    route_of = {stop: rng.randrange(routes) for stop in range(1, stops + 1) if rng.random() < 0.8}
    flow, load, pending = [{} for _ in range(routes)], [0] * routes, Counter()
    for _ in range(int(routes * capacity * rng.uniform(0.5, 1.1))):
        group = rng.randrange(len(students.group_reach))
        options = [route_of[s] for s in students.group_reach[group] if s in route_of]
        route = rng.choice(options) if options else None
        if route is None or load[route] >= capacity:
            pending[group] += 1
        else:
            flow[route][group] = flow[route].get(group, 0) + 1
            load[route] += 1
    return students, route_of, flow, load, pending


@pytest.mark.parametrize("seed", range(20))
def test_student_flow_matches_python(seed):
    rng = random.Random(seed)
    outcomes = Counter()
    for _ in range(60):
        students, route_of, flow, load, pending = random_flow(rng)
        students.initial = lambda routes: copy.deepcopy((route_of, flow, load, pending))
        results = []
        for reach in (None, compiled.Reach(students.group_reach)):
            students.native_reach = reach
            state, missing = students.solve(None)
            started = students.start(None)
            # El orden de los grupos de cada ruta también cuenta: decide el recorrido de las búsquedas siguientes
            results.append((state[1:], [list(f.items()) for f in state[1]], list(missing.items()),
                            started and [list(f.items()) for f in started[1]]))
        assert results[0] == results[1]
        outcomes[bool(results[0][2])] += 1
    assert len(outcomes) == 2  # hay casos factibles y no factibles

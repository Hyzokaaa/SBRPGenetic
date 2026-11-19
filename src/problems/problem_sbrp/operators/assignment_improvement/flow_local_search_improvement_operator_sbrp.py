import time
from collections import Counter

from src.operators.distance.distance_operator import DistanceOperator
from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.operators.assignment_improvement.assignment_improvement_operator import \
    AssignmentImprovementOperator
from src.problems.problem_sbrp.operators.flow.route_sequencer import RouteSequencer
from src.problems.problem_sbrp.operators.flow.student_flow import StudentFlow
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

EPSILON = 1e-7


class FlowLocalSearchImprovementOperatorSBRP(AssignmentImprovementOperator):
    """
    Reajuste por flujo: búsqueda local sobre qué paradas se visitan y qué bus visita cada una, en la que la asignación
    de estudiantes no está fijada sino que se deduce de las rutas con un flujo máximo (cada estudiante a una parada
    visitada alcanzable a pie, como mucho bus_capacity estudiantes por bus). Así puede repartir de otra forma a los
    estudiantes entre las paradas para que las que comparten bus lo llenen, algo que el cierre y la sustitución de
    paradas no pueden hacer porque mueven los estudiantes de una sola parada.

    Movimientos: cerrar una parada, abrir una de las neighbors paradas no visitadas más cercanas a una visitada,
    sustituir una parada por una de ellas, mover una parada a otro bus (o a uno nuevo), intercambiar dos paradas de
    buses distintos y unir dos buses. En cada paso aplica el movimiento factible que más acorta las rutas, hasta que
    ninguno mejora o se agota time_limit (segundos). Cada ruta se recorre en el orden más corto: exacto (Held-Karp)
    hasta exact_size paradas y, por encima, inserción más barata con 2-opt y or-opt, o el orden de la solución de
    partida si es más corto. Nunca empeora la solución. Devuelve el número de movimientos aplicados.
    """

    def __init__(self, neighbors: int = 10, exact_size: int = 9, time_limit: float = 60.0):
        if neighbors < 0:
            raise ValueError("neighbors debe ser >= 0")
        if exact_size < 1:
            raise ValueError("exact_size debe ser >= 1")
        if time_limit <= 0:
            raise ValueError("time_limit debe ser > 0")
        self.neighbors = neighbors
        self.exact_size = exact_size
        self.time_limit = time_limit

    def improve(self, problem: ProblemSBRP, distance_operator: DistanceOperator) -> int:
        if problem.best_solution is None:
            return 0
        school = problem.school.id
        start = [[stop.id for stop in route.stops if stop.id != school]
                 for route in problem.best_solution.get_representation()]
        start = [route for route in start if route]
        search = FlowSearch(problem, distance_operator, self.neighbors, self.exact_size)
        if not search.reset(start):
            return 0  # la solución de partida no es factible: no hay nada que mejorar con seguridad
        moves = search.run(time.time() + self.time_limit)
        if not moves:
            return 0
        return moves if self.apply(problem, search) else 0

    @staticmethod
    def apply(problem: ProblemSBRP, search: "FlowSearch") -> bool:
        """Aplica rutas y asignación al problema; si el resultado no es factible o es peor, deja todo como estaba."""
        before_solution = problem.best_solution
        before_fitness = problem.objective_function(before_solution)
        before_assignment = problem.assignment()
        stops_by_id = {stop.id: stop for stop in problem.stops}
        problem.set_assignment([stops_by_id[stop_id] for stop_id in search.assignment()])
        routes = []
        for order in search.orders():
            route = Route(stops=[problem.school] + [stops_by_id[stop_id] for stop_id in order] + [problem.school])
            route.students = sum(stops_by_id[stop_id].num_assigned_students for stop_id in order)
            routes.append(route)
        problem.best_solution = SolutionRouteSBRP(routes=routes)
        if problem.violations(problem.best_solution) or \
                problem.objective_function(problem.best_solution) > before_fitness + EPSILON:
            problem.set_assignment(before_assignment)
            problem.best_solution = before_solution
            return False
        return True


class FlowSearch:
    """
    Estado de la búsqueda: rutas (conjuntos de paradas) y un flujo de grupos de estudiantes a rutas (StudentFlow). Cada
    ruta se recorre en el orden más corto conocido (RouteSequencer).
    """

    def __init__(self, problem: ProblemSBRP, distance_operator: DistanceOperator, neighbors: int, exact_size: int,
                 students: StudentFlow = None, sequencer: RouteSequencer = None):
        """students y sequencer permiten reutilizar los de otra búsqueda sobre el mismo problema (ver StopSpace)."""
        self.problem = problem
        self.capacity = problem.bus_capacity
        self.fleet = len(problem.vehicles)
        self.students = students if students is not None else StudentFlow(problem, distance_operator)
        self.sequencer = sequencer if sequencer is not None else RouteSequencer(problem, exact_size)
        self.group_reach = self.students.group_reach
        self.total = self.students.total
        self.tour = self.sequencer.tour
        matrix = self.sequencer.matrix
        self.ids = sorted(stop.id for stop in problem.stops)
        self.near = {s: sorted((t for t in self.ids if t != s), key=lambda t: (matrix[s][t], t))[:neighbors]
                     for s in self.ids}
        self.routes, self.route_of, self.flow, self.load = [], {}, [], []

    def reset(self, routes) -> bool:
        """Toma las rutas de partida (conservando su orden si es más corto) y calcula un flujo factible."""
        for order in routes:
            self.sequencer.remember(order)
        self.routes = [frozenset(order) for order in routes]
        state = self.students.start(self.routes)
        if state is None:
            return False
        self.route_of, self.flow, self.load = state
        return True

    def place(self, route_of, flow, load, pending) -> bool:
        return self.students.place(route_of, flow, load, pending)

    def check(self, changes, extra):
        """Estado resultante de un movimiento si es factible (None si no). changes: {ruta: nuevas paradas}."""
        routes = list(self.routes)
        for r, stops in changes.items():
            routes[r] = stops
        routes += extra
        if sum(1 for stops in routes if stops) * self.capacity < self.total:
            return None
        route_of = dict(self.route_of)
        for r in changes:
            for stop in self.routes[r]:
                if route_of.get(stop) == r:
                    del route_of[stop]
        for r, stops in list(changes.items()) + [(len(self.routes) + i, s) for i, s in enumerate(extra)]:
            for stop in stops:
                route_of[stop] = r
        flow = [dict(amounts) for amounts in self.flow] + [{} for _ in extra]
        load = list(self.load) + [0] * len(extra)
        pending = Counter()
        for r, stops in changes.items():
            kept, total = {}, 0
            for group, amount in flow[r].items():
                take = min(amount, self.capacity - total) if not self.group_reach[group].isdisjoint(stops) else 0
                if take:
                    kept[group] = take
                    total += take
                if amount > take:
                    pending[group] += amount - take
            flow[r], load[r] = kept, total
        if not self.place(route_of, flow, load, pending):
            return None
        return routes, flow, load

    def commit(self, state):
        routes, flow, load = state
        keep = [r for r, stops in enumerate(routes) if stops]
        self.routes = [routes[r] for r in keep]
        self.flow = [flow[r] for r in keep]
        self.load = [load[r] for r in keep]
        self.route_of = {stop: r for r, stops in enumerate(self.routes) for stop in stops}

    # ---------- búsqueda local ----------

    def neighbours(self):
        """Movimientos (ahorro, cambios, rutas nuevas) que cumplen la flota, del de más ahorro al de menos."""
        routes, tour = self.routes, self.tour
        base = [tour(stops)[0] for stops in routes]
        visited = set(self.route_of)
        moves = []
        used = len(routes)

        def emit(changes, extra=()):
            routes_after = used - sum(1 for stops in changes.values() if not stops) + len(extra)
            if routes_after > self.fleet:
                return
            delta = sum(tour(stops)[0] - base[r] for r, stops in changes.items()) + \
                sum(tour(stops)[0] for stops in extra)
            if delta < -EPSILON:
                moves.append((delta, len(moves), changes, list(extra)))

        closed = {s: [t for t in self.near[s] if t not in visited] for s in visited}
        openable = sorted({t for options in closed.values() for t in options})
        for a, stops in enumerate(routes):
            for s in sorted(stops):
                without = stops - {s}
                emit({a: without})                                                    # cerrar
                emit({a: without}, [frozenset([s])])                                  # a un bus nuevo
                for t in closed[s]:
                    emit({a: without | {t}})                                          # sustituir
                for b, other in enumerate(routes):
                    if b == a:
                        continue
                    emit({a: without, b: other | {s}})                                # mover
                    if b > a:
                        for t in sorted(other):
                            emit({a: without | {t}, b: (other - {t}) | {s}})          # intercambiar
            for t in openable:
                emit({a: stops | {t}})                                                # abrir
            for b in range(a + 1, len(routes)):
                emit({a: stops | routes[b], b: frozenset()})                          # unir
        moves.sort(key=lambda move: (move[0], move[1]))
        return moves

    def run(self, deadline: float, max_moves: int = None) -> int:
        """Aplica movimientos hasta que ninguno mejora, se agota el plazo o se llega a max_moves (si se indica)."""
        moves = 0
        while time.time() < deadline and (max_moves is None or moves < max_moves):
            for _, _, changes, extra in self.neighbours():
                if time.time() >= deadline:
                    return moves
                state = self.check(changes, extra)
                if state is not None:
                    self.commit(state)
                    moves += 1
                    break
            else:
                return moves
        return moves

    def orders(self):
        return [self.tour(stops)[1] for stops in self.routes]

    def assignment(self):
        """Parada de cada estudiante según el flujo actual."""
        return self.students.assignment(self.routes, self.flow)

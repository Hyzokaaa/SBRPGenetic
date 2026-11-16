import time
from collections import Counter, deque

from src.operators.distance.distance_operator import DistanceOperator
from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.operators.assignment_improvement.assignment_improvement_operator import \
    AssignmentImprovementOperator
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
        before_assignment = [student.assigned_stop for student in problem.students]
        stops_by_id = {stop.id: stop for stop in problem.stops}

        def assign(stop_of):
            for stop in problem.stops:
                stop.num_assigned_students = 0
            for student, stop in zip(problem.students, stop_of):
                student.assigned_stop = stop
                stop.num_assigned_students += 1
            problem.clear_evaluation_cache()

        assign([stops_by_id[stop_id] for stop_id in search.assignment()])
        routes = []
        for order in search.orders():
            route = Route(stops=[problem.school] + [stops_by_id[stop_id] for stop_id in order] + [problem.school])
            route.students = sum(stops_by_id[stop_id].num_assigned_students for stop_id in order)
            routes.append(route)
        problem.best_solution = SolutionRouteSBRP(routes=routes)
        if problem.violations(problem.best_solution) or \
                problem.objective_function(problem.best_solution) > before_fitness + EPSILON:
            assign(before_assignment)
            problem.best_solution = before_solution
            return False
        if problem.assign_solution is not None:
            # Importación diferida para no crear un ciclo con el paquete de la asignación inicial
            from src.problems.problem_sbrp.operators.initial_solution.stop_assignment.rebalance.\
                stop_assignment_rebalancer import StopAssignmentRebalancer
            StopAssignmentRebalancer.sync_and_validate(problem, problem.assign_solution)
        return True


class FlowSearch:
    """
    Estado de la búsqueda: rutas (conjuntos de paradas) y un flujo de grupos de estudiantes a rutas. Un grupo reúne a
    los estudiantes que alcanzan exactamente las mismas paradas, que son intercambiables para el flujo.
    """

    def __init__(self, problem: ProblemSBRP, distance_operator: DistanceOperator, neighbors: int, exact_size: int):
        self.problem = problem
        self.capacity = problem.bus_capacity
        self.fleet = len(problem.vehicles)
        self.exact_size = exact_size
        matrix = problem.distance_matrix
        size = len(problem.stops) + 1
        self.matrix = [[float(matrix[a][b]) for b in range(size)] for a in range(size)]
        self.distance = distance_operator
        reach = [frozenset(stop.id for stop in problem.stops
                           if distance_operator.calculate_distance(student.coordinates, stop.coordinates)
                           <= problem.w_distance) for student in problem.students]
        self.student_reach = reach
        index = {}
        self.group_reach, self.group_students = [], []
        for student, stops in enumerate(reach):
            if stops not in index:
                index[stops] = len(self.group_reach)
                self.group_reach.append(stops)
                self.group_students.append([])
            self.group_students[index[stops]].append(student)
        self.total = len(reach)
        self.ids = sorted(stop.id for stop in problem.stops)
        self.near = {s: sorted((t for t in self.ids if t != s), key=lambda t: (self.matrix[s][t], t))[:neighbors]
                     for s in self.ids}
        self.tours = {}
        self.routes, self.route_of, self.flow, self.load = [], {}, [], []

    # ---------- rutas ----------

    def tour(self, stops: frozenset):
        """(longitud, orden) del recorrido más corto conocido escuela → paradas → escuela."""
        if stops not in self.tours:
            ordered = tuple(sorted(stops))
            self.tours[stops] = self.exact(ordered) if len(ordered) <= self.exact_size else self.heuristic(ordered)
        return self.tours[stops]

    def length(self, order) -> float:
        matrix = self.matrix
        path = [0] + list(order) + [0]
        return sum(matrix[a][b] for a, b in zip(path, path[1:]))

    def exact(self, subset):
        matrix, size = self.matrix, len(subset)
        if size == 0:
            return 0.0, ()
        if size == 1:
            return 2 * matrix[0][subset[0]], subset
        best = {(1 << i, i): (matrix[0][subset[i]], -1) for i in range(size)}
        for mask in range(1, 1 << size):
            for last in range(size):
                current = best.get((mask, last))
                if current is None:
                    continue
                for following in range(size):
                    if mask & (1 << following):
                        continue
                    key = (mask | (1 << following), following)
                    value = current[0] + matrix[subset[last]][subset[following]]
                    if value < best.get(key, (float("inf"),))[0]:
                        best[key] = (value, last)
        full = (1 << size) - 1
        end = min(range(size), key=lambda i: (best[(full, i)][0] + matrix[subset[i]][0], i))
        order, mask, last = [], full, end
        while last != -1:
            order.append(subset[last])
            mask, last = mask ^ (1 << last), best[(mask, last)][1]
        return best[(full, end)][0] + matrix[subset[end]][0], tuple(reversed(order))

    def heuristic(self, subset):
        matrix = self.matrix
        order = []
        for stop in sorted(subset, key=lambda s: (-matrix[0][s], s)):  # inserción más barata, de lejos a cerca
            path = [0] + order + [0]
            position = min(range(len(path) - 1), key=lambda i: (
                matrix[path[i]][stop] + matrix[stop][path[i + 1]] - matrix[path[i]][path[i + 1]], i))
            order.insert(position, stop)
        return self.local_search(order)

    def local_search(self, order):
        """2-opt y or-opt hasta que ninguno acorta el recorrido."""
        matrix = self.matrix
        order = list(order)
        improved = True
        while improved:
            improved = False
            path = [0] + order + [0]
            for i in range(1, len(path) - 2):
                for j in range(i + 1, len(path) - 1):
                    if matrix[path[i - 1]][path[j]] + matrix[path[i]][path[j + 1]] < \
                            matrix[path[i - 1]][path[i]] + matrix[path[j]][path[j + 1]] - EPSILON:
                        path[i:j + 1] = reversed(path[i:j + 1])
                        improved = True
            order = path[1:-1]
            for k in range(len(order)):
                stop, rest = order[k], order[:k] + order[k + 1:]
                base = self.length(order)
                position = min(range(len(rest) + 1), key=lambda i: (self.length(rest[:i] + [stop] + rest[i:]), i))
                candidate = rest[:position] + [stop] + rest[position:]
                if self.length(candidate) < base - EPSILON:
                    order = candidate
                    improved = True
        return self.length(order), tuple(order)

    # ---------- flujo ----------

    def reset(self, routes) -> bool:
        """Toma las rutas de partida (conservando su orden si es más corto) y calcula un flujo factible."""
        for order in routes:
            stops = frozenset(order)
            known = self.tour(stops)
            if len(stops) > self.exact_size:
                known = min(known, self.local_search(order))
            given = self.length(order)
            self.tours[stops] = known if known[0] <= given else (given, tuple(order))
        self.routes = [frozenset(order) for order in routes]
        self.route_of = {stop: r for r, stops in enumerate(self.routes) for stop in stops}
        self.flow = [{} for _ in self.routes]
        self.load = [0] * len(self.routes)
        # Se parte de la asignación actual; los estudiantes que no encajan en ella se colocan con caminos de aumento
        pending = Counter()
        students = self.problem.students
        for group, members in enumerate(self.group_students):
            for student in members:
                stop = students[student].assigned_stop
                route = self.route_of.get(stop.id) if stop is not None and stop.id in self.group_reach[group] else None
                if route is None or self.load[route] >= self.capacity:
                    pending[group] += 1
                    continue
                self.flow[route][group] = self.flow[route].get(group, 0) + 1
                self.load[route] += 1
        return self.place(self.route_of, self.flow, self.load, pending)

    def place(self, route_of, flow, load, pending) -> bool:
        """
        Coloca las unidades pendientes de cada grupo con caminos de aumento: un grupo entra en una ruta alcanzable y,
        si está llena, otro grupo de esa ruta pasa a otra ruta alcanzable, hasta llegar a una ruta con sitio.
        """
        capacity, group_reach = self.capacity, self.group_reach
        for group, units in pending.items():
            while units:
                starts = {route_of[s] for s in group_reach[group] if s in route_of}
                if not starts:
                    return False
                parent = {r: None for r in starts}
                expanded = set()  # un grupo ya expandido no añade rutas nuevas
                queue, found = deque(sorted(starts)), None
                while queue:
                    route = queue.popleft()
                    if load[route] < capacity:
                        found = route
                        break
                    for other in flow[route]:
                        if other in expanded:
                            continue
                        expanded.add(other)
                        for stop in group_reach[other]:
                            target = route_of.get(stop)
                            if target is not None and target not in parent:
                                parent[target] = (other, route)
                                queue.append(target)
                if found is None:
                    return False
                push, route = min(units, capacity - load[found]), found
                while parent[route] is not None:
                    other, previous = parent[route]
                    push = min(push, flow[previous][other])
                    route = previous
                route = found
                load[found] += push
                while parent[route] is not None:
                    other, previous = parent[route]
                    flow[route][other] = flow[route].get(other, 0) + push
                    flow[previous][other] -= push
                    if not flow[previous][other]:
                        del flow[previous][other]
                    route = previous
                flow[route][group] = flow[route].get(group, 0) + push
                units -= push
        return True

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

    def run(self, deadline: float) -> int:
        moves = 0
        while time.time() < deadline:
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
        """Parada de cada estudiante: las unidades de cada grupo en cada ruta, a la parada de la ruta más cercana."""
        stop_of = [None] * self.total
        stops = {stop.id: stop for stop in self.problem.stops}
        students = self.problem.students
        for group, members in enumerate(self.group_students):
            queue = list(members)
            for r, amounts in enumerate(self.flow):
                for _ in range(amounts.get(group, 0)):
                    student = queue.pop()
                    options = sorted(self.group_reach[group] & self.routes[r])
                    stop_of[student] = min(options, key=lambda s: (
                        self.distance.calculate_distance(students[student].coordinates, stops[s].coordinates), s))
        return stop_of

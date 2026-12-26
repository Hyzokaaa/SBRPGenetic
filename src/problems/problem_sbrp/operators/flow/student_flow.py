from collections import Counter, deque

from src.native import student_flow as compiled
from src.operators.distance.distance_operator import DistanceOperator


class StudentFlow:
    """
    Reparto de los estudiantes entre las rutas como un flujo máximo: cada estudiante va a una parada visitada que
    alcanza a pie y cada bus lleva como mucho bus_capacity estudiantes. En el SBRP el objetivo solo mide las rutas, así
    que con las paradas y los buses decididos basta saber si existe un reparto factible, y el flujo lo encuentra (o
    demuestra que no existe). Un grupo reúne a los estudiantes que alcanzan exactamente las mismas paradas, que son
    intercambiables para el flujo.

    Un estado es (route_of, flow, load): la ruta de cada parada visitada, cuántos estudiantes de cada grupo lleva
    cada ruta y la carga de cada ruta. Las rutas son conjuntos de identificadores de paradas.
    """

    def __init__(self, problem, distance_operator: DistanceOperator):
        self.problem = problem
        self.capacity = problem.bus_capacity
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
        # Con pocos grupos, pasar los datos a C cuesta más que resolverlo en Python (el resultado es el mismo)
        self.native_reach = compiled.Reach(self.group_reach) \
            if compiled.native is not None and len(self.group_reach) >= compiled.MIN_GROUPS else None

    def start(self, routes):
        """
        Estado factible para las rutas partiendo de la asignación actual del problema: los estudiantes que no encajan
        en ella se colocan con caminos de aumento. None si no existe ningún reparto factible.
        """
        route_of, flow, load, pending = self.initial(routes)
        if not self.place(route_of, flow, load, pending):
            return None
        return route_of, flow, load

    def solve(self, routes):
        """
        Coloca a todos los estudiantes que puede, partiendo de la asignación actual del problema. Devuelve el estado y
        cuántos estudiantes de cada grupo quedan sin sitio (vacío si el reparto es factible).
        """
        route_of, flow, load, pending = self.initial(routes)
        missing = Counter()
        if self.native_reach is not None and pending:
            left = compiled.place(self.native_reach, self.capacity, route_of, flow, load, pending, False)
            missing.update({group: units for group, units in zip(pending, left) if units})
            return (route_of, flow, load), missing
        targets = {}
        for group, units in pending.items():
            left = self.push(group, units, route_of, flow, load, targets)
            if left:
                missing[group] = left
        return (route_of, flow, load), missing

    def initial(self, routes):
        """Estado con los estudiantes cuya parada asignada está en las rutas y cabe, y los que quedan pendientes."""
        route_of = {stop: r for r, stops in enumerate(routes) for stop in stops}
        flow = [{} for _ in routes]
        load = [0] * len(routes)
        pending = Counter()
        students = self.problem.students
        for group, members in enumerate(self.group_students):
            for student in members:
                stop = students[student].assigned_stop
                route = route_of.get(stop.id) if stop is not None and stop.id in self.group_reach[group] else None
                if route is None or load[route] >= self.capacity:
                    pending[group] += 1
                    continue
                flow[route][group] = flow[route].get(group, 0) + 1
                load[route] += 1
        return route_of, flow, load, pending

    def place(self, route_of, flow, load, pending) -> bool:
        """Coloca todas las unidades pendientes de cada grupo; False si alguna no cabe (el estado ya no sirve)."""
        if not pending:
            return True
        if self.native_reach is not None:
            return compiled.place(self.native_reach, self.capacity, route_of, flow, load, pending, True) is not None
        targets = {}
        return all(not self.push(group, units, route_of, flow, load, targets) for group, units in pending.items())

    def push(self, group, units, route_of, flow, load, targets=None) -> int:
        """
        Coloca unidades del grupo con caminos de aumento: el grupo entra en una ruta alcanzable y, si está llena, otro
        grupo de esa ruta pasa a otra ruta alcanzable, hasta llegar a una ruta con sitio. Devuelve las que no caben.
        targets guarda las rutas que alcanza cada grupo, en el orden de sus paradas; se puede compartir entre llamadas
        con el mismo route_of. La búsqueda es en anchura, así que la primera ruta con sitio que entra en la cola es la
        primera que saldría de ella: se para al encontrarla.
        """
        capacity, routes = self.capacity, len(load)
        if targets is None:
            targets = {}
        starts = targets.get(group)
        if starts is None:
            starts = targets[group] = self.routes_of(group, route_of)
        if not starts:
            return units
        starts = sorted(starts)
        while units:
            found = next((r for r in starts if load[r] < capacity), None)
            parent = dict.fromkeys(starts)
            expanded = set()  # un grupo ya expandido no añade rutas nuevas
            queue = deque(starts)
            while queue and found is None:
                route = queue.popleft()
                if len(parent) == routes:
                    break  # todas las rutas están ya en la cola y ninguna tiene sitio
                for other in flow[route]:
                    if other in expanded:
                        continue
                    expanded.add(other)
                    reached = targets.get(other)
                    if reached is None:
                        reached = targets[other] = self.routes_of(other, route_of)
                    for target in reached:
                        if target not in parent:
                            parent[target] = (other, route)
                            if load[target] < capacity:
                                found = target
                                break
                            queue.append(target)
                    if found is not None:
                        break
            if found is None:
                return units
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
        return 0

    def routes_of(self, group, route_of):
        """Rutas que alcanza el grupo, sin repetir y en el orden en que aparecen sus paradas."""
        reached = {}
        for stop in self.group_reach[group]:
            target = route_of.get(stop)
            if target is not None:
                reached.setdefault(target, None)
        return tuple(reached)

    def assignment(self, routes, flow):
        """Parada de cada estudiante: las unidades de cada grupo en cada ruta, a la parada de la ruta más cercana."""
        stop_of = [None] * self.total
        stops = {stop.id: stop for stop in self.problem.stops}
        students = self.problem.students
        for group, members in enumerate(self.group_students):
            queue = list(members)
            for r, amounts in enumerate(flow):
                for _ in range(amounts.get(group, 0)):
                    student = queue.pop()
                    options = sorted(self.group_reach[group] & routes[r])
                    stop_of[student] = min(options, key=lambda s: (
                        self.distance.calculate_distance(students[student].coordinates, stops[s].coordinates), s))
        return stop_of

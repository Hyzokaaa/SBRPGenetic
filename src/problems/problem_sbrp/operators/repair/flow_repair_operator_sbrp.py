from src.operators.repair.repair_operator import RepairOperator
from src.operators.repair.repair_parameters import RepairParameters
from src.problems.problem_sbrp.operators.flow.stop_space import StopSpace


class FlowRepairOperatorSBRP(RepairOperator):
    """
    Reparación en el espacio de paradas (factibilidad por flujo). Quita las paradas repetidas y las rutas vacías, une
    las rutas más cortas mientras haya más que buses y, mientras haya estudiantes sin sitio (StudentFlow), abre para
    uno de sus grupos la parada alcanzable no visitada que menos alarga una ruta con sitio, o una ruta nueva si la
    flota lo permite. Las rutas se recorren en el orden más corto conocido. Si no consigue la factibilidad, devuelve
    la solución reparada hasta donde llegó: la selección la penaliza por el grado de violación.
    """

    def __init__(self, max_steps: int = 200):
        if max_steps < 1:
            raise ValueError("max_steps debe ser >= 1")
        self.max_steps = max_steps

    def repair(self, parameters: RepairParameters):
        space = StopSpace.of(parameters.problem)
        return [None if solution is None else space.solution(self.repair_routes(space.routes(solution), space))
                for solution in parameters.solutions]

    def repair_routes(self, routes, space: StopSpace):
        seen, unique = set(), []
        for stops in routes:
            stops = frozenset(stops) - seen
            seen |= stops
            if stops:
                unique.append(stops)
        routes = unique
        while len(routes) > space.fleet:
            routes.sort(key=lambda stops: (space.sequencer.tour(stops)[0], sorted(stops)))
            routes = [routes[0] | routes[1]] + routes[2:]
        for _ in range(self.max_steps):
            (route_of, _, load), missing = space.flow.solve(routes)
            if not missing:
                break
            best = self.best_insertion(routes, route_of, load, space.flow.group_reach[min(missing)], space)
            if best is None:
                break
            _, stop, origin, target = best
            if origin is not None:
                routes[origin] = routes[origin] - {stop}
            if target == len(routes):
                routes.append(frozenset([stop]))
            else:
                routes[target] = routes[target] | {stop}
            routes = [stops for stops in routes if stops]
        return routes

    @staticmethod
    def best_insertion(routes, route_of, load, reach, space: StopSpace):
        """
        (coste, parada, ruta de origen, ruta de destino) más barato para dar sitio a un grupo: abrir una parada que
        alcanza en una ruta con sitio (o en una ruta nueva) o llevar allí una parada que alcanza y ya está visitada.
        """
        matrix, capacity = space.sequencer.matrix, space.flow.capacity
        orders = [[0, *space.sequencer.tour(stops)[1], 0] for stops in routes]
        targets = [r for r in range(len(routes)) if load[r] < capacity]
        best = None
        for stop in sorted(reach):
            origin = route_of.get(stop)
            saving = 0.0
            if origin is not None:
                path = orders[origin]
                k = path.index(stop)
                saving = matrix[path[k - 1]][stop] + matrix[stop][path[k + 1]] - matrix[path[k - 1]][path[k + 1]]
            for r in targets:
                if r == origin:
                    continue
                path = orders[r]
                cost = min(matrix[a][stop] + matrix[stop][b] - matrix[a][b] for a, b in zip(path, path[1:])) - saving
                if best is None or cost < best[0]:
                    best = (cost, stop, origin, r)
            if len(routes) < space.fleet:
                cost = 2 * matrix[0][stop] - saving
                if best is None or cost < best[0]:
                    best = (cost, stop, origin, len(routes))
        return best

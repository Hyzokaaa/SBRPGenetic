from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

EPSILON = 1e-7


class RouteLocalSearchOperatorSBRP:
    """
    Mejora local de las rutas con la asignación fija (la «educación» de los hijos de un algoritmo memético, como en
    Prins 2004): 2-opt dentro de cada ruta y mover una parada a otra ruta junto a una de sus neighbors paradas más
    cercanas, si el bus tiene capacidad. Aplica el primer movimiento que acorta las rutas, hasta que ninguno lo hace.
    No cambia qué paradas se visitan, así que nunca empeora la solución ni la vuelve infactible.
    """

    def __init__(self, neighbors: int = 10):
        if neighbors < 1:
            raise ValueError("neighbors debe ser >= 1")
        self.neighbors = neighbors
        self._near = (None, None)

    def improve(self, solution: SolutionRouteSBRP, problem: ProblemSBRP) -> int:
        """Mejora la solución en su sitio y devuelve el número de movimientos aplicados."""
        matrix, school = problem.distance_matrix, problem.school.id
        stops_by_id = {stop.id: stop for stop in problem.stops}
        routes = [[stop.id for stop in route.stops if stop.id != school] for route in solution.get_representation()]
        routes = [route for route in routes if route]
        load = [sum(stops_by_id[s].num_assigned_students for s in route) for route in routes]
        moves = 0
        improved = True
        while improved:
            improved = False
            for route in routes:
                moves += self.two_opt(route, matrix, school)
            if self.relocate(routes, load, stops_by_id, problem, matrix, school):
                moves += 1
                improved = True
        if moves:
            solution.set_representation([self.build_route(route, stops_by_id, problem) for route in routes if route])
        return moves

    @staticmethod
    def two_opt(route, matrix, school) -> int:
        """Invierte tramos de la ruta mientras alguno la acorta; devuelve el número de inversiones."""
        moves = 0
        improved = True
        while improved:
            improved = False
            path = [school] + route + [school]
            for i in range(1, len(path) - 2):
                for j in range(i + 1, len(path) - 1):
                    if matrix[path[i - 1]][path[j]] + matrix[path[i]][path[j + 1]] < \
                            matrix[path[i - 1]][path[i]] + matrix[path[j]][path[j + 1]] - EPSILON:
                        path[i:j + 1] = reversed(path[i:j + 1])
                        moves += 1
                        improved = True
            route[:] = path[1:-1]
        return moves

    def relocate(self, routes, load, stops_by_id, problem: ProblemSBRP, matrix, school) -> bool:
        """Aplica el primer movimiento de una parada a otra ruta (junto a una cercana) que acorta las rutas."""
        near = self.near(problem)
        position = {s: (r, k) for r, route in enumerate(routes) for k, s in enumerate(route)}
        for r, route in enumerate(routes):
            for k, s in enumerate(route):
                demand = stops_by_id[s].num_assigned_students
                previous = route[k - 1] if k > 0 else school
                following = route[k + 1] if k + 1 < len(route) else school
                saving = matrix[previous][s] + matrix[s][following] - matrix[previous][following]
                for t in near[s]:
                    if t not in position or position[t][0] == r:
                        continue
                    target, index = position[t]
                    if load[target] + demand > problem.bus_capacity:
                        continue
                    other = routes[target]
                    before = other[index - 1] if index > 0 else school
                    after = other[index + 1] if index + 1 < len(other) else school
                    # Insertar la parada justo antes o justo después de su vecina
                    for insert, a, b in ((index, before, t), (index + 1, t, after)):
                        if matrix[a][s] + matrix[s][b] - matrix[a][b] < saving - EPSILON:
                            route.pop(k)
                            other.insert(insert, s)
                            load[r] -= demand
                            load[target] += demand
                            return True
        return False

    def near(self, problem: ProblemSBRP):
        """Las neighbors paradas más cercanas a cada parada (se calculan una vez por problema)."""
        if self._near[0] is not problem:
            matrix = problem.distance_matrix
            ids = sorted(stop.id for stop in problem.stops)
            self._near = (problem, {s: sorted((t for t in ids if t != s), key=lambda t: (matrix[s][t], t))
                                        [:self.neighbors] for s in ids})
        return self._near[1]

    @staticmethod
    def build_route(route, stops_by_id, problem: ProblemSBRP) -> Route:
        stops = [stops_by_id[s] for s in route]
        built = Route(stops=[problem.school] + stops + [problem.school])
        built.students = sum(stop.num_assigned_students for stop in stops)
        return built

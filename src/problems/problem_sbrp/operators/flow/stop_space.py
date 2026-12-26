from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.operators.flow.route_sequencer import RouteSequencer
from src.problems.problem_sbrp.operators.flow.student_flow import StudentFlow
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

# Repartos guardados: se reutilizan enseguida (mutación y evaluación) y cada clave ocupa varios KB en las instancias grandes
MISSING_CACHE_SIZE = 20000


class StopSpace:
    """
    Una solución vista como qué paradas visita cada bus: el reparto de los estudiantes se deduce con un flujo
    (StudentFlow) y cada ruta se recorre en el orden más corto conocido (RouteSequencer). Es lo que usan la
    factibilidad por flujo del problema y los operadores que cambian qué paradas se visitan. Hay una por problema
    (StopSpace.of), que guarda los recorridos ya calculados. Las rutas son conjuntos de identificadores de paradas.
    """

    def __init__(self, problem, neighbors: int = 10, exact_size: int = 9):
        self.problem = problem
        self.flow = StudentFlow(problem, problem.distance_calculator)
        self.sequencer = RouteSequencer(problem, exact_size)
        self.fleet = len(problem.vehicles)
        self.stops_by_id = {stop.id: stop for stop in problem.stops}
        matrix = self.sequencer.matrix
        ids = sorted(self.stops_by_id)
        self.near = {s: sorted((t for t in ids if t != s), key=lambda t: (matrix[s][t], t))[:neighbors] for s in ids}
        # Paradas que alcanza a pie al menos un estudiante (las demás nunca hacen falta)
        self.reachable = frozenset().union(*self.flow.group_reach)
        self._missing = {}

    @staticmethod
    def of(problem) -> "StopSpace":
        """La de este problema (se crea la primera vez)."""
        space = getattr(problem, "_stop_space", None)
        if space is None or space.problem is not problem:
            space = StopSpace(problem)
            problem._stop_space = space
        return space

    def routes(self, solution):
        """Conjuntos de paradas de las rutas no vacías de la solución."""
        school = self.problem.school.id
        routes = [frozenset(stop.id for stop in route.stops if stop is not None and stop.id != school)
                  for route in solution.get_representation()]
        return [route for route in routes if route]

    def missing(self, routes) -> int:
        """
        Estudiantes que no se pueden colocar con esas rutas (0 si el reparto es factible). Es el total menos el flujo
        máximo, que no depende del punto de partida, así que se guarda por rutas: la mutación lo calcula al comprobar
        la factibilidad y la evaluación de la solución lo reutiliza.
        """
        key = tuple(routes)
        count = self._missing.get(key)
        if count is None:
            if len(self._missing) >= MISSING_CACHE_SIZE:
                self._missing.clear()
            count = self._missing[key] = sum(self.flow.solve(routes)[1].values())
        return count

    def feasible(self, routes) -> bool:
        return 0 < len(routes) <= self.fleet and not self.missing(routes)

    def length(self, routes) -> float:
        return sum(self.sequencer.tour(route)[0] for route in routes)

    def solution(self, routes) -> SolutionRouteSBRP:
        """Solución con esas rutas, cada una en el orden más corto conocido."""
        return SolutionRouteSBRP(routes=[self.route(stops) for stops in routes if stops])

    def route(self, stops) -> Route:
        order = [self.stops_by_id[s] for s in self.sequencer.tour(frozenset(stops))[1]]
        built = Route(stops=[self.problem.school] + order + [self.problem.school])
        built.students = sum(stop.num_assigned_students for stop in order)
        return built

    def assignment(self, routes):
        """Parada de cada estudiante con esas rutas (None si el reparto no es factible)."""
        state = self.flow.start(routes)
        if state is None:
            return None
        stop_ids = self.flow.assignment(routes, state[1])
        return [self.stops_by_id[s] for s in stop_ids]

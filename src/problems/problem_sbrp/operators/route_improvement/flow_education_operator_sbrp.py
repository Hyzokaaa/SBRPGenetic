import time

from src.problems.problem_sbrp.operators.assignment_improvement.flow_local_search_improvement_operator_sbrp import \
    FlowSearch
from src.problems.problem_sbrp.operators.flow.stop_space import StopSpace
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP


class FlowEducationOperatorSBRP:
    """
    Educación en el espacio de paradas (factibilidad por flujo): aplica a la solución la búsqueda local por flujo
    (FlowSearch: cerrar, abrir, sustituir, mover e intercambiar paradas y unir buses, aplicando siempre el movimiento
    que más acorta las rutas), como mucho max_moves movimientos (así el resultado solo depende de la semilla; con None,
    hasta que ninguno mejora) y, por seguridad, time_limit segundos. Comparte con los demás operadores el flujo y los
    recorridos ya calculados del problema (StopSpace). No cambia la asignación del problema y nunca empeora la solución.
    """

    def __init__(self, neighbors: int = 10, max_moves: int = 5, time_limit: float = 60.0):
        if neighbors < 0:
            raise ValueError("neighbors debe ser >= 0")
        if time_limit <= 0:
            raise ValueError("time_limit debe ser > 0")
        if max_moves is not None and max_moves < 1:
            raise ValueError("max_moves debe ser >= 1")
        self.neighbors = neighbors
        self.max_moves = max_moves
        self.time_limit = time_limit

    def improve(self, solution: SolutionRouteSBRP, problem: ProblemSBRP) -> int:
        """Mejora la solución en su sitio y devuelve el número de movimientos aplicados."""
        space = StopSpace.of(problem)
        routes = space.routes(solution)
        if not routes:
            return 0
        search = FlowSearch(problem, problem.distance_calculator, self.neighbors, space.sequencer.exact_size,
                            students=space.flow, sequencer=space.sequencer)
        if not search.reset([space.sequencer.tour(stops)[1] for stops in routes]):
            return 0
        moves = search.run(time.time() + self.time_limit, self.max_moves)
        if moves:
            solution.set_representation(space.solution(search.routes).get_representation())
        return moves

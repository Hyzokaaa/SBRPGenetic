import random

from src.operators.mutation.mutation_operator import MutationOperator
from src.operators.mutation.mutation_parameters import MutationParameters
from src.problems.problem_sbrp.operators.flow.stop_space import StopSpace

MOVES = ("close", "open", "replace", "move", "swap")


class StopMutationOperatorSBRP(MutationOperator):
    """
    Mutación en el espacio de paradas (factibilidad por flujo): cambia qué paradas se visitan o qué bus las visita.
    Elige al azar un movimiento entre cerrar una parada, abrir una parada no visitada cercana a una visitada (en el bus
    de esa visitada), sustituir una parada por una cercana no visitada, mover una parada al bus de una cercana e
    intercambiar dos paradas cercanas de buses distintos. Solo acepta el cambio si todos los estudiantes siguen
    teniendo sitio (StudentFlow); prueba hasta attempts movimientos y, si ninguno es factible, deja la solución igual.
    Las rutas cambiadas se recorren en el orden más corto conocido.
    """

    def __init__(self, attempts: int = 10):
        if attempts < 1:
            raise ValueError("attempts debe ser >= 1")
        self.attempts = attempts

    def mutate(self, parameters: MutationParameters):
        solution = parameters.solution
        space = StopSpace.of(parameters.problem)
        routes = space.routes(solution)
        if not routes:
            return solution
        for _ in range(self.attempts):
            candidate = self.random_move(routes, space)
            if candidate is not None and space.feasible(candidate):
                solution.set_representation(space.solution(candidate).get_representation())
                break
        return solution

    @staticmethod
    def random_move(routes, space: StopSpace):
        """Rutas tras un movimiento al azar (None si el movimiento elegido no es posible)."""
        route_of = {s: r for r, stops in enumerate(routes) for s in stops}
        routes = list(routes)
        stop = random.choice(sorted(route_of))
        r = route_of[stop]
        move = random.choice(MOVES)
        unvisited = [t for t in space.near[stop] if t not in route_of and t in space.reachable]
        visited = [t for t in space.near[stop] if t in route_of and route_of[t] != r]
        if move == "close":
            routes[r] = routes[r] - {stop}
        elif move == "open":
            if not unvisited:
                return None
            routes[r] = routes[r] | {random.choice(unvisited)}
        elif move == "replace":
            if not unvisited:
                return None
            routes[r] = (routes[r] - {stop}) | {random.choice(unvisited)}
        elif move == "move":
            if not visited:
                return None
            target = route_of[random.choice(visited)]
            routes[r], routes[target] = routes[r] - {stop}, routes[target] | {stop}
        else:  # swap
            if not visited:
                return None
            other = random.choice(visited)
            target = route_of[other]
            routes[r] = (routes[r] - {stop}) | {other}
            routes[target] = (routes[target] - {other}) | {stop}
        return [stops for stops in routes if stops]

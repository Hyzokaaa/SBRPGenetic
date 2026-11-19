import random

from src.operators.crossover.crossover_operator import CrossoverOperator
from src.operators.crossover.crossover_parameters import CrossoverParameters
from src.problems.problem_sbrp.operators.flow.stop_space import StopSpace


class RouteInheritanceCrossoverOperatorSBRP(CrossoverOperator):
    """
    Cruce en el espacio de paradas (factibilidad por flujo): cada hijo hereda buses completos (qué paradas visita cada
    uno) alternando entre los padres, empezando por uno distinto en cada hijo y tomando las rutas de cada padre en
    orden aleatorio. Una ruta heredada pierde las paradas que ya tiene el hijo; se deja de heredar al completar la
    flota. Así el hijo combina paradas y agrupaciones de los dos padres. Los estudiantes que queden sin sitio los
    resuelve el operador de reparación (FlowRepairOperatorSBRP).
    """

    def crossover(self, parameters: CrossoverParameters):
        space = StopSpace.of(parameters.problem)
        routes1, routes2 = space.routes(parameters.parent1), space.routes(parameters.parent2)
        return (space.solution(self.inherit(routes1, routes2, space.fleet)),
                space.solution(self.inherit(routes2, routes1, space.fleet)))

    @staticmethod
    def inherit(first, second, fleet):
        donors = [random.sample(first, len(first)), random.sample(second, len(second))]
        child, taken = [], set()
        turn = 0
        while (donors[0] or donors[1]) and len(child) < fleet:
            if donors[turn]:
                stops = donors[turn].pop() - taken
                if stops:
                    child.append(stops)
                    taken |= stops
            turn = 1 - turn
        return child

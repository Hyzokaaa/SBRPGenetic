from src.operators.distance.distance_operator import DistanceOperator
from src.operators.operator_parameters import OperatorParameters
from src.problems.problem_sbrp.operators.initial_solution.route_generation.strategy.route_generator_strategy import \
    RouteGeneratorStrategy
from src.problems.problem_sbrp.operators.initial_solution.stop_assignment.strategy.stop_assign_strategy import \
    StopAssignStrategy


class InitialConstructionParameters(OperatorParameters):
    def __init__(self,
                 problem,
                 distance_operator: DistanceOperator = None,
                 route_generator_strategy: RouteGeneratorStrategy = None,
                 stop_assign_strategy: StopAssignStrategy = None,
                 stop_assign_portfolio: list = None):
        super().__init__(problem)
        self.distance_operator = distance_operator
        self.route_generator_strategy = route_generator_strategy
        self.stop_assign_strategy = stop_assign_strategy
        # Asignaciones que se van turnando, una por solución construida (ver StopAssigner). Solo tiene sentido con
        # factibilidad por flujo, en la que la asignación es un punto de partida y no una restricción
        self.stop_assign_portfolio = stop_assign_portfolio
        self.portfolio_assignments = []  # las ya calculadas, en el mismo orden
        self.constructed = 0



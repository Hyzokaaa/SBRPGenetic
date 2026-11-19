import random

from src.operators.initial_construction.initial_construction import InitialConstructionOperator
from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
from src.operators.mutation.mutation_parameters import MutationParameters
from src.problems.problem_sbrp.operators.initial_solution.initial_solution_conform_operator_sbrp import \
    InitialSolutionOperatorSBRP
from src.problems.problem_sbrp.operators.mutation.stop_mutation_operator_sbrp import StopMutationOperatorSBRP


class StopSpaceInitialSolutionOperatorSBRP(InitialConstructionOperator):
    """
    Construcción inicial para el espacio de paradas (factibilidad por flujo): la construcción habitual (asignación y
    generación de rutas) seguida de entre 0 y max_mutations mutaciones de paradas al azar (StopMutationOperatorSBRP),
    para que la población empiece con conjuntos de paradas distintos y no solo con las paradas de la asignación.
    """

    def __init__(self, max_mutations: int = 10):
        if max_mutations < 0:
            raise ValueError("max_mutations debe ser >= 0")
        self.max_mutations = max_mutations
        self.construction = InitialSolutionOperatorSBRP()
        self.mutation = StopMutationOperatorSBRP()

    def generate(self, parameters: InitialConstructionParameters):
        solution = self.construction.generate(parameters)
        mutation_parameters = MutationParameters(problem=parameters.problem, solution=solution,
                                                 distance_operator=parameters.distance_operator)
        for _ in range(random.randint(0, self.max_mutations)):
            self.mutation.mutate(mutation_parameters)
        return solution

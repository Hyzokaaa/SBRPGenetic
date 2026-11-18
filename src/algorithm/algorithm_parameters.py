from src.operators.crossover.crossover_operator import CrossoverOperator
from src.operators.crossover.crossover_parameters import CrossoverParameters
from src.operators.initial_construction.initial_construction import InitialConstructionOperator
from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
from src.operators.mutation.mutation_operator import MutationOperator
from src.operators.mutation.mutation_parameters import MutationParameters
from src.operators.operator_parameters import OperatorParameters
from src.operators.repair.repair_operator import RepairOperator
from src.operators.diversity.diversity_operator import DiversityOperator
from src.operators.repair.repair_parameters import RepairParameters
from src.operators.replacement.replacement_operator import ReplacementOperator
from src.operators.selection.selection_operator import SelectionOperator
from src.operators.selection.selection_parameters import SelectionParameters
from src.problems.problem import Problem


class AlgorithmParameters:
    def __init__(self,
                 problem: Problem,
                 initial_construction_parameters: InitialConstructionParameters,
                 max_iter: int = 1000,
                 max_stagnation_iter: int = 50,
                 initial_population_size: int = 100,
                 objective_max: bool = True,

                 mutation_parameters: MutationParameters = None,
                 selection_parameters: SelectionParameters = None,
                 crossover_parameters: CrossoverParameters = None,
                 repair_parameters: RepairParameters = None,


                 initial_construction_operator: InitialConstructionOperator = None,
                 mutation_operator: MutationOperator = None,
                 selection_operator: SelectionOperator = None,
                 crossover_operator: CrossoverOperator = None,
                 replacement_operator: ReplacementOperator = None,
                 diversity_operator: DiversityOperator = None,

                 crossover_rate: float = 0.9,
                 mutation_rate: float = 0.10,
                 elitism_size: int = 1,
                 on_generation=None,

                 repair_operator: RepairOperator = None,
                 local_search=None,
                 local_search_interval: int = 0,
                 route_improvement=None,
                 education_rate: float = 0.0
                 ):

        # Global Parameters
        self.problem: Problem = problem
        self.max_iter: int = max_iter
        self.max_stagnation_iter = max_stagnation_iter
        self.objective_max: bool = objective_max

        self.initial_construction_parameters: InitialConstructionParameters = initial_construction_parameters
        self.initial_construction_operator: InitialConstructionOperator = initial_construction_operator
        self.mutation_operator: MutationOperator = mutation_operator
        self.mutation_parameters = mutation_parameters

        # Population-based Parameters
        self.initial_population = initial_population_size
        self.selection_operator: SelectionOperator = selection_operator
        self.crossover_operator: CrossoverOperator = crossover_operator
        # Reemplazo de la población (None = generacional con elitismo)
        self.replacement_operator: ReplacementOperator = replacement_operator
        # Mantenimiento de la diversidad (None = no actúa)
        self.diversity_operator: DiversityOperator = diversity_operator
        self.crossover_rate = crossover_rate
        self.mutation_rate = mutation_rate
        self.crossover_parameters = crossover_parameters
        self.selection_parameters = selection_parameters
        self.elitism_size = elitism_size

        # Función opcional on_generation(generation, population, problem, stats) invocada en cada generación
        self.on_generation = on_generation

        # Extra Parameters
        self.repair_operator: RepairOperator = repair_operator
        self.repair_parameters: RepairParameters = repair_parameters

        # Algoritmo memético: búsqueda local local_search(population, problem) -> (population, cambios), aplicada cada
        # local_search_interval generaciones
        self.local_search = local_search
        self.local_search_interval = local_search_interval
        # Algoritmo memético: mejora de las rutas de cada hijo, route_improvement.improve(solution, problem), con
        # probabilidad education_rate
        self.route_improvement = route_improvement
        self.education_rate = education_rate

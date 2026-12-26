import random

from src.algorithm.algorithm_parameters import AlgorithmParameters
from src.algorithm.genetic_algorithm.genetic_algorithm import MAX_DUPLICATE_ATTEMPTS, GeneticAlgorithm
from src.operators.replacement.replacement_operator import ReplacementOperator


class HybridGeneticAlgorithm(GeneticAlgorithm):
    """
    Algoritmo genético híbrido: evoluciona una población pequeña de óptimos locales distintos. Cada solución inicial y
    cada hijo pasan por la búsqueda local (route_improvement) antes de entrar en la población, así que el cruce combina
    siempre soluciones ya mejoradas. Se diferencia del memético por épocas (MemeticAlgorithm) en que este solo mejora a
    la élite cada varias generaciones y de ella conserva una solución.

    El reemplazo es de estado estacionario: cada hijo entra en cuanto está listo, si no repite a otro, y sale la peor
    solución (las mejores nunca se pierden). Una generación son tantos hijos como individuos tiene la población, de
    modo que max_iter, el estancamiento y la diversidad funcionan como en el algoritmo genético. No usa
    replacement_operator ni elitism_size.
    """

    def optimize(self, parameters: AlgorithmParameters):
        if parameters.route_improvement is None:
            raise ValueError("El algoritmo genético híbrido necesita un route_improvement_operator")
        return super().optimize(parameters)

    def initialize_operators_and_parameters(self, parameters: AlgorithmParameters):
        super().initialize_operators_and_parameters(parameters)
        self.route_improvement = parameters.route_improvement
        self.tournament_size = self.selection_parameters.tournament_size

    def construct_solution(self):
        """Solución de la construcción inicial llevada a su óptimo local (también la usan los operadores de diversidad)."""
        solution = super().construct_solution()
        self.route_improvement.improve(solution, self.initial_solution_parameters.problem)
        return solution

    def create_new_population(self, population, parameters):
        problem = parameters.problem
        population = self.distinct(population, problem)
        for _ in range(self.initial_population_size):
            child = self.create_child(population, parameters)
            signature = problem.solution_signature(child)
            if any(problem.solution_signature(solution) == signature for solution in population):
                continue
            problem.freeze(child, signature)
            population.append(child)
            population.sort(key=self.ranking_key)
            del population[self.initial_population_size:]
        return population

    def create_child(self, population, parameters):
        """Un hijo de dos padres: cruce, reparación, mutación y búsqueda local."""
        problem = parameters.problem
        parent1, parent2 = self.select_parents(population)
        child = None
        if random.random() < parameters.crossover_rate:
            self.crossover_parameters.parent1, self.crossover_parameters.parent2 = parent1, parent2
            child = self.crossover_operator.crossover(self.crossover_parameters)[0]
            self.generation_stats['crossovers'] += 1
            self.repair_parameters.parents, self.repair_parameters.solutions = [parent1, parent2], [child]
            child = self.repair_operator.repair(self.repair_parameters)[0]
        if child is None:  # sin cruce, o los padres no dieron descendencia
            child = parent1.copy()

        if random.random() < self.diversity_operator.mutation_rate(parameters.mutation_rate):
            self.mutate(child)
            self.generation_stats['mutations'] += 1
        # Un hijo idéntico a otra solución volvería al mismo óptimo local: se muta para que busque en otro sitio
        signatures = {problem.solution_signature(solution) for solution in population}
        attempts = 0
        while problem.solution_signature(child) in signatures and attempts < MAX_DUPLICATE_ATTEMPTS:
            self.mutate(child)
            self.generation_stats['duplicate_mutations'] += 1
            attempts += 1

        self.route_improvement.improve(child, problem)
        return child

    def select_parents(self, population):
        """Dos padres distintos. En las instancias pequeñas puede haber menos óptimos locales que plazas en el torneo."""
        if len(population) == 1:
            return population[0], population[0]
        self.selection_parameters.solutions = population
        self.selection_parameters.tournament_size = min(self.tournament_size, len(population) - 1)
        return self.selection_operator.selection(self.selection_parameters)[:2]

    def distinct(self, population, problem):
        """Las soluciones distintas de la población, de mejor a peor."""
        self.freeze(population, problem)
        unique = {}
        for solution in sorted(population, key=self.ranking_key):
            unique.setdefault(problem.solution_signature(solution), solution)
        return list(unique.values())

    def ranking_key(self, solution):
        return ReplacementOperator.ranking_key(solution, self.replacement_parameters)

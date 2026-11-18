from src.algorithm.genetic_algorithm.genetic_algorithm import GeneticAlgorithm


class MemeticAlgorithm(GeneticAlgorithm):
    """
    Algoritmo memético por épocas: el algoritmo genético (población inicial, selección, cruce, reparación, mutación y
    reemplazo, sin cambios) más una búsqueda local cada local_search_interval generaciones, desde la población inicial
    y salvo en la última generación (tras ella, el ejecutor ya mejora la asignación de la mejor solución). En el SBRP la
    búsqueda local mejora la asignación de las mejores soluciones; si alguna mejora a la mejor actual, fija la nueva
    mejor solución y la población sigue con su asignación, que no cambia durante la época siguiente.
    """

    def after_generation(self, generation, population, parameters, best_iteration):
        interval = parameters.local_search_interval
        if not interval or generation % interval or generation >= parameters.max_iter:
            return population, best_iteration
        population, changes = parameters.local_search(population, parameters.problem)
        if not changes:
            return population, best_iteration
        self.freeze(population, parameters.problem)
        return population, generation

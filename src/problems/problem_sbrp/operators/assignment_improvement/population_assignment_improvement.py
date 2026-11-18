from src.operators.distance.distance_operator import DistanceOperator
from src.operators.repair.repair_parameters import RepairParameters
from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.operators.assignment_improvement.assignment_improvement_operator import \
    AssignmentImprovementOperator
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

EPSILON = 1e-7


class PopulationAssignmentImprovement:
    """
    Paso memético entre épocas del algoritmo genético. Aplica la mejora de la asignación a las elite mejores soluciones
    factibles y distintas de la población, cada una con la asignación de partida, y adopta la mejor asignación
    resultante. La población sigue con ella: la solución mejorada sustituye a la peor y las demás se adaptan (se quitan
    las paradas que se han quedado sin estudiantes y la reparación inserta las que los han ganado). Durante cada época
    la asignación sigue siendo la misma para todos los individuos.
    """

    def __init__(self, improver: AssignmentImprovementOperator, distance_operator: DistanceOperator, repair_operator,
                 elite: int = 1):
        if elite < 1:
            raise ValueError("elite debe ser >= 1")
        self.improver = improver
        self.distance_operator = distance_operator
        self.repair_operator = repair_operator
        self.elite = elite

    def __call__(self, population, problem: ProblemSBRP):
        """Devuelve la población adaptada a la nueva asignación y el número de cambios (0: población intacta)."""
        candidates = self.select_elite(population, problem)
        if not candidates:
            return population, 0
        original_assignment, original_best = problem.assignment(), problem.best_solution
        before = problem.objective_function(original_best)
        best = None  # (fitness, asignación, solución, cambios)
        for index, candidate in enumerate(candidates):
            if index:
                problem.set_assignment(original_assignment)
            problem.best_solution = candidate.copy()
            changes = self.improver.improve(problem, self.distance_operator)
            fitness = problem.objective_function(problem.best_solution)
            if changes and fitness < before - EPSILON and (best is None or fitness < best[0] - EPSILON):
                best = (fitness, problem.assignment(), problem.best_solution, changes)

        if best is None:
            problem.set_assignment(original_assignment)
            problem.best_solution = original_best
            return population, 0
        _, assignment, solution, changes = best
        problem.set_assignment(assignment)
        problem.best_solution = solution
        return self.adapt(population, solution, problem), changes

    def select_elite(self, population, problem: ProblemSBRP):
        """Las elite mejores soluciones factibles con firmas distintas."""
        elite, seen = [], set()
        for solution in sorted((s for s in population if problem.is_feasible(s)), key=problem.objective_function):
            signature = problem.solution_signature(solution)
            if signature not in seen:
                seen.add(signature)
                elite.append(solution)
                if len(elite) == self.elite:
                    break
        return elite

    def adapt(self, population, solution, problem: ProblemSBRP):
        """La solución mejorada y el resto de la población, sin la peor, reparada con la nueva asignación."""
        stops_by_id = {stop.id: stop for stop in problem.stops}
        school = problem.school.id
        adapted = []
        for individual in population:
            # Las rutas pueden contener copias de las paradas: se usan las del problema, con su carga actual
            routes = [[stops_by_id[stop.id] for stop in route.stops
                       if stop is not None and stop.id != school and stops_by_id[stop.id].num_assigned_students]
                      for route in individual.get_representation()]
            stripped = SolutionRouteSBRP(routes=[Route(stops=[problem.school] + stops + [problem.school])
                                                 for stops in routes if stops])
            parameters = RepairParameters(problem=problem, solutions=[stripped], parents=[stripped])
            adapted.append(self.repair_operator.repair(parameters)[0])
        adapted.sort(key=lambda s: (problem.constraint_violation(s), problem.objective_function(s)))
        return [solution] + adapted[:len(population) - 1]

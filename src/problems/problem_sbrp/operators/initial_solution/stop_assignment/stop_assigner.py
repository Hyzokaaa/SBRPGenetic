from src.operators.initial_construction.initial_construction import InitialConstructionOperator
from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
from src.operators.operator_parameters import OperatorParameters
from src.problems.problem_sbrp.operators.initial_solution.stop_assignment.strategy.stop_assign_strategy \
    import StopAssignStrategy


class StopAssigner(InitialConstructionOperator):

    def generate(self, parameters: InitialConstructionParameters):
        if parameters.stop_assign_portfolio:
            self.next_assignment(parameters)
            return

        problem = parameters.problem
        distance_operator = parameters.distance_operator
        strategy: StopAssignStrategy = parameters.stop_assign_strategy

        if strategy is not None:
            problem.assign_solution = strategy.generate_stop_assign(problem, distance_operator)
            # Las restricciones dependen de la asignación: las evaluaciones anteriores dejan de ser válidas
            problem.clear_evaluation_cache()
            parameters.stop_assign_strategy = None

    @staticmethod
    def next_assignment(parameters: InitialConstructionParameters):
        """Pone en el problema la siguiente asignación del portafolio. Cada una se calcula una vez y se reutiliza."""
        problem, portfolio, ready = parameters.problem, parameters.stop_assign_portfolio, parameters.portfolio_assignments
        turn = parameters.constructed % len(portfolio)
        parameters.constructed += 1
        if turn == len(ready):
            # Las estrategias suman estudiantes a las paradas: antes de aplicar otra hay que quitar la anterior
            for stop in problem.stops:
                stop.num_assigned_students = 0
            for student in problem.students:
                student.assigned_stop = None
            problem.assign_solution = portfolio[turn].generate_stop_assign(problem, parameters.distance_operator)
            ready.append(problem.assignment())
            problem.clear_evaluation_cache()
        else:
            problem.set_assignment(ready[turn])

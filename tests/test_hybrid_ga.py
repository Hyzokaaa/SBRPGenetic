import pytest

from conftest import INSTANCES, operator
from src.algorithm.hybrid_genetic_algorithm.hybrid_genetic_algorithm import HybridGeneticAlgorithm
from src.operators.distance.distance_euclidean import EuclideanDistance
from src.operators.initial_construction.initial_construction_parameters import InitialConstructionParameters
from src.problems.problem_sbrp.data_io.file_data_input_sbrp import FileDataInputSBRP
from src.problems.problem_sbrp.operators.initial_solution.stop_assignment.stop_assigner import StopAssigner
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from test_ga import run_ga

INSTANCE = "real/inst78-1s40-200-c50-w20.xpress"


def run_hybrid(**overrides):
    return run_ga(23, **{"instance": INSTANCE, "initial_population_size": 6, "max_iter": 3, **overrides})


def test_result_is_feasible_reproducible_and_leaves_a_coherent_assignment():
    first, second = run_hybrid(seed=7), run_hybrid(seed=7)
    problem = first[0]
    assert first[1:3] == second[1:3]
    assert problem.is_feasible(problem.best_solution)
    assert first[1] == problem.objective_function(problem.best_solution)
    # Tras la ejecución, la asignación del problema corresponde a la mejor solución
    problem.set_feasibility("assignment")
    assert problem.is_feasible(problem.best_solution)


def test_population_holds_distinct_local_optima_and_never_loses_the_best():
    education = operator("FLOW_EDUCATION_OPERATOR_SBRP", max_moves=None)
    best = []

    def on_generation(generation, population, problem, stats):
        assert len(population) <= 6
        for solution in population:
            assert problem.is_feasible(solution)
            assert education.improve(solution.copy(), problem) == 0  # ningún movimiento la mejora
        best.append(min(problem.objective_function(solution) for solution in population))
        if generation:  # la población inicial puede repetir óptimos locales; las siguientes, no
            assert len({problem.solution_signature(solution) for solution in population}) == len(population)
            assert stats["crossovers"] == 6  # una generación son tantos hijos como individuos

    fitness = run_hybrid(on_generation=on_generation)[1]
    assert len(best) == 4 and best == sorted(best, reverse=True)
    assert fitness == best[-1]


def test_portfolio_is_mixed_in_a_single_population(monkeypatch):
    runs, assignments = [], []
    optimize, construct = HybridGeneticAlgorithm.optimize, HybridGeneticAlgorithm.construct_solution

    def recording_construct(self):
        solution = construct(self)
        assignments.append(tuple(stop.id for stop in self.initial_solution_parameters.problem.assignment()))
        return solution

    monkeypatch.setattr(HybridGeneticAlgorithm, "optimize",
                        lambda self, parameters: runs.append(1) or optimize(self, parameters))
    monkeypatch.setattr(HybridGeneticAlgorithm, "construct_solution", recording_construct)
    run_hybrid(max_iter=0)
    assert len(runs) == 1  # el GA y el memético se ejecutan una vez por asignación
    assert len(assignments) == 6 and len(set(assignments[:4])) > 1
    assert assignments[4:] == assignments[:2]  # se van turnando


def test_mixed_assignments_are_the_ones_each_strategy_gives_on_its_own():
    strategies = [operator("H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY"),
                  operator("H_STUDENT_TO_FEWEST_STOPS_STRATEGY", school_weight=1.0)]
    expected = []
    for strategy in strategies:
        problem = ProblemSBRP()
        problem.construct(FileDataInputSBRP(str(INSTANCES / INSTANCE)).conform())
        strategy.generate_stop_assign(problem, EuclideanDistance())
        expected.append([stop.id for stop in problem.assignment()])

    problem = ProblemSBRP()
    problem.construct(FileDataInputSBRP(str(INSTANCES / INSTANCE)).conform())
    parameters = InitialConstructionParameters(problem=problem, distance_operator=EuclideanDistance(),
                                               stop_assign_portfolio=strategies)
    for turn in range(5):
        StopAssigner().generate(parameters)
        assert [stop.id for stop in problem.assignment()] == expected[turn % 2]
        assert sum(stop.num_assigned_students for stop in problem.stops) == len(problem.students)


@pytest.mark.parametrize("population_size", [1, 2, 5])
def test_small_instances_with_few_local_optima(population_size):
    # Con 5 paradas hay menos óptimos locales distintos que individuos: el torneo no puede pedir más de los que hay
    problem, fitness, *_ = run_hybrid(instance="real/inst1-1s5-25-c25-w5.xpress",
                                      initial_population_size=population_size)
    assert problem.is_feasible(problem.best_solution)
    assert fitness == pytest.approx(141.01, abs=0.01)  # óptimo probado


def test_children_can_come_from_mutation_instead_of_crossover():
    stats = []
    problem, *_ = run_hybrid(crossover_rate=0.0, on_generation=lambda g, population, p, s: stats.append(s))
    assert all(s["crossovers"] == 0 for s in stats) and sum(s["duplicate_mutations"] for s in stats) > 0
    assert problem.is_feasible(problem.best_solution)


def test_crossover_without_offspring_falls_back_to_a_mutated_parent():
    class NoOffspring:
        def crossover(self, parameters):
            return None, None

    stats = []
    problem, *_ = run_hybrid(crossover_operator=NoOffspring(), on_generation=lambda g, population, p, s: stats.append(s))
    assert stats[1]["crossovers"] == 6 and stats[1]["duplicate_mutations"] >= 6
    assert problem.is_feasible(problem.best_solution)


def test_diversity_operators_act_on_the_hybrid_population():
    hypermutation, restart = [], []
    run_hybrid(max_iter=6, mutation_rate=0.25,
               diversity_operator=operator("TRIGGERED_HYPERMUTATION_DIVERSITY_OPERATOR", stagnation=1, factor=4.0),
               on_generation=lambda g, population, p, s: hypermutation.append(s["mutations"]))
    assert 6 in hypermutation  # activada, la tasa sube a 1 y muta a todos los hijos

    problem, fitness, *_ = run_hybrid(
        max_iter=6, diversity_operator=operator("CATACLYSMIC_RESTART_DIVERSITY_OPERATOR", stagnation=1),
        on_generation=lambda g, population, p, s: restart.append(min(map(p.objective_function, population))))
    assert restart == sorted(restart, reverse=True)  # el reinicio nunca pierde la mejor solución
    assert problem.is_feasible(problem.best_solution) and fitness == restart[-1]


def test_works_with_a_fixed_assignment_and_its_own_local_search():
    # No es exclusivo del espacio de paradas: con una asignación fija mejora las rutas de cada hijo
    education, stops = operator("ROUTE_LOCAL_SEARCH_OPERATOR_SBRP"), set()

    def on_generation(generation, population, problem, stats):
        stops.add(tuple(stop.id for stop in problem.assignment()))
        assert all(education.improve(solution.copy(), problem) == 0 for solution in population)

    problem, fitness, *_ = run_ga(8, instance=INSTANCE, algorithm="HYBRID_GA", route_improvement_operator=education,
                                  initial_population_size=8, tournament_size=2, max_iter=3,
                                  on_generation=on_generation)
    assert problem.is_feasible(problem.best_solution)
    assert fitness == problem.objective_function(problem.best_solution)
    assert len(stops) == 1  # la asignación no cambia


def test_needs_a_local_search_and_flow_feasibility_to_mix_assignments():
    with pytest.raises(ValueError, match="route_improvement_operator"):
        run_hybrid(route_improvement_operator=None)
    with pytest.raises(ValueError, match="flow"):
        run_hybrid(feasibility="assignment")

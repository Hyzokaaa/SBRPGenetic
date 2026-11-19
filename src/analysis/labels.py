"""Nombres legibles en español de los operadores del enumerado (compartidos por las interfaces y la API)."""

# Nombres legibles de los operadores del enumerado
OPERATOR_LABELS = {
    "H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY": "Parada más cercana a la escuela",
    "H_STUDENT_TO_STOP_CLOSEST_TO_CENTROID_STRATEGY": "Parada más cercana al centroide",
    "H_STUDENT_TO_CLOSEST_STOP_STRATEGY": "Parada más cercana al estudiante",
    "STUDENT_TO_RANDOM_STOP_STRATEGY": "Parada aleatoria",
    "H_STUDENT_TO_FEWEST_STOPS_STRATEGY": "Mínimas paradas",
    "NO_ASSIGNMENT_IMPROVEMENT_OPERATOR": "Ninguna",
    "STOP_REMOVAL_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP": "Cierre de paradas",
    "STOP_REPLACEMENT_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP": "Sustitución de paradas",
    "FLOW_LOCAL_SEARCH_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP": "Reajuste por flujo",
    "COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP": "Cierre y sustitución de paradas",
    "H_CLOSEST_NEIGHBOR_AND_RANDOM_ROUTE_GENERATOR_STRATEGY": "Vecino más cercano y aleatoria",
    "H_CLOSEST_NEIGHBOR_ROUTE_GENERATION_STRATEGY": "Vecino más cercano",
    "RANDOM_ROUTE_GENERATION_STRATEGY": "Aleatoria",
    "TOURNAMENT_SELECTION_OPERATOR": "Torneo",
    "ROULETTE_SELECTION_OPERATOR": "Ruleta",
    "RANDOM_SELECTION_OPERATOR": "Aleatoria",
    "PROBABILISTIC_TOURNAMENT_SELECTION_OPERATOR": "Torneo probabilístico",
    "LINEAR_RANKING_SELECTION_OPERATOR": "Ranking lineal",
    "GENERATIONAL_REPLACEMENT_OPERATOR": "Generacional con élite",
    "DETERMINISTIC_CROWDING_REPLACEMENT_OPERATOR_SBRP": "Crowding determinista",
    "NO_DIVERSITY_OPERATOR": "Ninguna",
    "RANDOM_IMMIGRANTS_DIVERSITY_OPERATOR": "Inmigrantes aleatorios",
    "TRIGGERED_HYPERMUTATION_DIVERSITY_OPERATOR": "Hipermutación activada",
    "CATACLYSMIC_RESTART_DIVERSITY_OPERATOR": "Reinicio cataclísmico",
    "CLEARING_DIVERSITY_OPERATOR_SBRP": "Clearing",
    "STOP_CROSSOVER_OPERATOR_SBRP": "Por paradas",
    "ONE_POINT_CROSSOVER_OPERATOR": "Un punto",
    "TWO_POINT_CROSSOVER_OPERATOR": "Dos puntos",
    "UNIFORM_CROSSOVER_OPERATOR": "Uniforme",
    "EAX_CROSSOVER_OPERATOR_SBRP": "EAX",
    "SHARED_EDGE_RUIN_CROSSOVER_OPERATOR_SBRP": "Aristas comunes y ruina",
    "BCRC_CROSSOVER_OPERATOR_SBRP": "BCRC",
    "REORDER_SEGMENT_MUTATION_OPERATOR_SBRP": "Reordenar segmento",
    "BEST_REORDER_SEGMENT_MUTATION_OPERATOR_SBRP": "Mejor reordenación de segmento",
    "RELOCATE_MUTATION_OPERATOR_SBRP": "Reubicar parada",
    "EXCHANGE_MUTATION_OPERATOR_SBRP": "Intercambiar paradas entre rutas",
    "COMPOSITE_MUTATION_OPERATOR_SBRP": "Compuesta",
    "SWAP_MUTATION_OPERATOR_SBRP": "Intercambio (swap)",
    "ROUTE_INHERITANCE_CROSSOVER_OPERATOR_SBRP": "Herencia de buses (espacio de paradas)",
    "STOP_MUTATION_OPERATOR_SBRP": "Cambiar paradas (espacio de paradas)",
    # Piezas fijas del problema (las mismas en todas las configuraciones)
    "PROBLEM_SBRP": "SBRP (rutas escolares con selección de paradas)",
    "EUCLIDEAN_DISTANCE": "Euclídea",
    "INITIAL_SOLUTION_OPERATOR_SBRP": "Construcción de la población inicial",
    "REPAIR_OPERATOR_SBRP": "Reparación (capacidad, flota y paradas)",
    "STOP_SPACE_INITIAL_SOLUTION_OPERATOR_SBRP": "Construcción inicial con paradas diversas",
    "FLOW_REPAIR_OPERATOR_SBRP": "Reparación por flujo (espacio de paradas)",
    "FLOW_EDUCATION_OPERATOR_SBRP": "Educación por flujo (espacio de paradas)",
    "ROUTE_LOCAL_SEARCH_OPERATOR_SBRP": "Educación de rutas (2-opt y reubicación)",
}
PARAMETER_LABELS = {"school_weight": "peso escuela", "neighbors": "vecinas", "random_probability": "p",
                    "pressure": "presión", "stagnation": "k", "fraction": "fracción"}


def operator_label(name: str) -> str:
    """Nombre legible de un operador; admite parámetros entre paréntesis (NOMBRE(param=valor, ...))."""
    if not name:
        return "—"
    base, _, params = str(name).partition("(")
    label = OPERATOR_LABELS.get(base, base.replace("_OPERATOR", "").replace("_SBRP", "").replace("_STRATEGY", "")
                                .replace("_", " ").title())
    if params:
        pairs = [part.split("=") for part in params.rstrip(")").split(", ") if "=" in part]
        label += " (" + ", ".join(f"{PARAMETER_LABELS.get(k, k)} {v}" for k, v in pairs) + ")"
    return label

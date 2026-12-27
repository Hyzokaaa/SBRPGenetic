"""Conversión de resultados de pandas a JSON y estadísticos pequeños comunes a varias rutas."""
import math

from src.analysis import report


def clean(value):
    """Valor serializable en JSON (NaN → None, tipos de numpy → Python)."""
    if value is None:
        return None
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def status(gap, optimal) -> str:
    """Estado de una instancia según el gap de nuestro mejor valor: nuevo mejor, óptimo, igual o por encima."""
    if gap is None or gap != gap:
        return "unknown"
    if gap < -report.TIE:
        return "new_best"
    if abs(gap) <= report.TIE:
        return "optimal" if optimal is True else "best_known"
    return "above"


def quartiles(values: list) -> dict:
    values = sorted(value for value in values if value is not None and value == value)
    count = len(values)
    if not count:
        return {"n": 0, "min": None, "q1": None, "median": None, "q3": None, "max": None, "mean": None}

    def percentile(p):
        position = (count - 1) * p
        low, high = math.floor(position), math.ceil(position)
        return values[low] + (values[high] - values[low]) * (position - low)

    return {"n": count, "min": values[0], "q1": percentile(0.25), "median": percentile(0.5), "q3": percentile(0.75),
            "max": values[-1], "mean": sum(values) / count}


def quality(row) -> dict:
    """Fila de report.quality como diccionario con nombres en inglés (los de la interfaz)."""
    return {
        "config": row["configuración"], "instances": int(row["instancias"]), "runs": int(row["corridas"]),
        "gap_mean": clean(row["gap_medio_mejor"]), "gap_median": clean(row["gap_mediano_mejor"]),
        "gap_mean_of_runs": clean(row["gap_medio_media"]),
        "reach_best_known": int(row["igualan_mejor_conocido"] + row["nuevos_mejores"]),
        "new_best": int(row["nuevos_mejores"]), "optimal_reached": int(row["óptimos_alcanzados"]),
        "optimal_total": int(row["óptimos_probados"]), "time_mean": clean(row["tiempo_medio"]),
        "feasible": clean(row["factibles"]),
    }


# Trabajos anteriores con los que se compara cada configuración en la interfaz, por año
PREVIOUS_WORKS = ("grasp_vnd", "exact_2014", "pals_2020", "hill_climbing_2020", "hils_2025", "grasp_ils_2026")


def previous_works(references, label: str) -> list:
    """Comparación con cada trabajo anterior que tenga instancias en común con las evaluadas."""
    compared = [versus(references, label, column) for column in PREVIOUS_WORKS]
    return [work for work in compared if work["instances"]]


def versus(references, label: str, column: str) -> dict:
    """Comparación de una configuración con un trabajo anterior (mejor de las semillas), de report.against_references."""
    name = report.REFERENCES[column]
    rows = references[(references["configuración"] == label) & (references["referencia"] == name)
                      & (references["valor"] == "mejor de las semillas")]
    if rows.empty:
        return {"name": name, "instances": 0, "better": 0, "equal": 0, "worse": 0, "mean_difference": None,
                "p_value": None}
    row = rows.iloc[0]
    return {"name": name, "instances": clean(row["instancias"]), "better": clean(row["mejor"]),
            "equal": clean(row["igual"]), "worse": clean(row["peor"]),
            "mean_difference": clean(row["diferencia_media"]), "p_value": clean(row["p_wilcoxon"])}

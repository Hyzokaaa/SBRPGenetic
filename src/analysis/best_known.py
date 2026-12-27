"""
Mejores valores conocidos de las 120 instancias de Schittekat et al. (data/instances/best_known.csv).

Fuentes:
- Schittekat, Kinable, Sörensen, Sevaux, Spieksma y Springael (2013), "A metaheuristic for the school bus routing
  problem with bus stop selection", EJOR 229(2), Tabla 5: óptimos del MIP (CPLEX, 2 h), cotas inferiores por
  generación de columnas y la solución de su GRASP+VND (instancias 1-112).
- Kinable, Spieksma y Vanden Berghe (2014), "School bus routing—a column generation approach", ITOR 21(3), Tabla 2: método
  exacto detenido a 1 h y cotas inferiores (instancias 1-95); exact_2014_optimal indica si terminó antes del límite, es
  decir, si el valor es un óptimo demostrado.
- Calvete, Galé, Iranzo y Toth (2020), "A Partial Allocation Local Search Matheuristic for Solving the School Bus Routing
  Problem with Bus Stop Selection", Mathematics 8(8), 1214, Tabla 1: mejor de 5 corridas de PALS (instancias 1-112).
- Pérez Pérez (2020), tesis "Una solución para el problema de planificación de rutas de autobuses escolares",
  Tablas 10-12: su escalada de mejor ascenso (ECMA_SSBSR_SpNSFR) y el EDA de Pérez-Rodríguez y
  Hernández-Aguirre (2016).
- da Costa e Silva, Teixeira, Kramer, Bulhões y Subramanian (2025), "A matheuristic algorithm for the school bus routing
  problem", JORS 76(10), Tabla 4 (instancias 1-112): hils_2025 es su mejor de 10 corridas y hils_2025_bae, la mejor
  solución de todos sus experimentos (columna BAE de la tabla).
- Nascimento Neto y Prata (2026), "A hybrid neighborhood search meta-heuristic for the School Bus Routing Problem with
  homogeneous fleet", Transportation Letters 18(7), Tabla 6: GRASP-ILS en 51 instancias, que identifican por paradas,
  estudiantes, capacidad y distancia a pie. En las 113-120 solo hay valores de este trabajo y de la escalada.

lower_bound es la mayor de las cotas inferiores publicadas. best_known es el menor valor de los trabajos anteriores salvo
el EDA; si la cota inferior es entera (LB "(i)") es el valor óptimo. optimal indica si ese valor está probado: resuelto por
el MIP o por el método exacto, cota inferior entera o una solución igual a la cota inferior. source indica de qué trabajo
procede (el primero, si coinciden varios). El EDA no se usa como referencia porque en 12 instancias queda por debajo de óptimos
probados, por lo que sus valores no son comparables.
"""
import csv
from functools import lru_cache
from pathlib import Path

BEST_KNOWN_FILE = Path(__file__).resolve().parents[2] / "data" / "instances" / "best_known.csv"


@lru_cache(maxsize=1)
def load() -> dict:
    """{nombre de instancia (sin extensión): {"best_known": float, "optimal": bool, "source": str, ...}}"""
    if not BEST_KNOWN_FILE.exists():
        return {}
    with open(BEST_KNOWN_FILE, encoding="utf-8") as file:
        return {row["instance"]: {**row, "best_known": float(row["best_known"]), "optimal": row["optimal"] == "True"}
                for row in csv.DictReader(file)}


def reference(instance: str):
    """Registro de la instancia (nombre o ruta del archivo), o None si no tiene valor conocido."""
    return load().get(Path(str(instance)).stem)


def gap(value, instance):
    """Diferencia relativa (fracción) de value respecto al mejor conocido; None si no hay referencia o valor."""
    record = reference(instance)
    if value is None or record is None or not record["best_known"]:
        return None
    return value / record["best_known"] - 1

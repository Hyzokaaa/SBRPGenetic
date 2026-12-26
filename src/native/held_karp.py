"""Acceso a la versión compilada de Held-Karp (ver build.py)."""
import ctypes

from src.native.library import function

MAX_SIZE = 12
DOUBLES = ctypes.POINTER(ctypes.c_double)
native = function("held_karp", [ctypes.c_int, DOUBLES, DOUBLES, DOUBLES, ctypes.POINTER(ctypes.c_int)], ctypes.c_double)
# Tipos de los argumentos para cada número de paradas (crearlos en cada llamada sería más lento que el cálculo)
MATRICES = [ctypes.c_double * (size * size) for size in range(MAX_SIZE + 1)]
VECTORS = [ctypes.c_double * size for size in range(MAX_SIZE + 1)]
ORDERS = [ctypes.c_int * size for size in range(MAX_SIZE + 1)]


def solve(matrix, subset):
    """(longitud, orden) del recorrido más corto por las paradas de subset, de 1 a MAX_SIZE (la escuela es la 0)."""
    size = len(subset)
    order = ORDERS[size]()
    rows = MATRICES[size](*[matrix[a][b] for a in subset for b in subset])
    school = matrix[0]
    length = native(size, rows, VECTORS[size](*[school[s] for s in subset]),
                    VECTORS[size](*[matrix[s][0] for s in subset]), order)
    return length, tuple([subset[k] for k in order])

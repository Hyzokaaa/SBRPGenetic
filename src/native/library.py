"""Biblioteca en C opcional (ver build.py). SBRP_NO_NATIVE=1 obliga a usar las versiones en Python."""
import ctypes
import os
from pathlib import Path

PATH = Path(__file__).resolve().parent / "libsbrp.so"


def function(name, argtypes, restype):
    """Función name de la biblioteca compilada, o None si no está disponible."""
    if os.environ.get("SBRP_NO_NATIVE") or not PATH.exists():
        return None
    try:
        found = getattr(ctypes.CDLL(str(PATH)), name)
    except (OSError, AttributeError):
        return None
    found.argtypes, found.restype = argtypes, restype
    return found

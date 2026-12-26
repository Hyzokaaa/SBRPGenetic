"""
Compila el código en C opcional (necesita gcc o cc): python -m src.native.build
Sin compilar todo funciona igual, solo que más despacio.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

from src.native.library import PATH

HERE = PATH.parent


def build() -> Path:
    compiler = os.environ.get("CC") or shutil.which("gcc") or shutil.which("cc")
    if compiler is None:
        sys.exit("No se encontró un compilador de C (gcc o cc).")
    sources = sorted(str(path) for path in HERE.glob("*.c"))
    # Sin -ffast-math ni contracción de operaciones: los resultados deben ser idénticos a los de Python
    subprocess.run([compiler, "-O2", "-std=c11", "-ffp-contract=off", "-shared", "-fPIC", "-o", str(PATH),
                    *sources, "-lm"], check=True)
    return PATH


if __name__ == "__main__":
    print(f"Compilado: {build()}")

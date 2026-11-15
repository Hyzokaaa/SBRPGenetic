"""Laboratorio de operadores y catálogo de operadores por familia."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.services import lab
from src.analysis.labels import operator_label

router = APIRouter()


class Population(BaseModel):
    instance: str
    assignment: str = lab.DEFAULTS["assignment"]
    route_generator: str = lab.DEFAULTS["route_generator"]
    size: int = Field(20, ge=2, le=200)
    seed: int = Field(1, ge=0, le=10 ** 6)


class CrossoverRequest(BaseModel):
    population: Population
    a: int = Field(0, ge=0)
    b: int = Field(1, ge=0)
    operator: str = lab.DEFAULTS["crossover"]
    seed: int = Field(1, ge=0, le=10 ** 6)


class MutationRequest(BaseModel):
    population: Population
    a: int = Field(0, ge=0)
    operator: str = lab.DEFAULTS["mutation"]
    times: int = Field(1, ge=1, le=100)
    seed: int = Field(1, ge=0, le=10 ** 6)


def run(function, *args):
    """Errores de parámetros (operador o instancia inexistentes, individuo fuera de la población) como 422."""
    try:
        return function(*args)
    except (ValueError, IndexError) as error:
        raise HTTPException(422, str(error) or "Parámetros no válidos.")


@router.get("/operators")
def operators():
    """Operadores de cada familia con su nombre legible, y los valores por defecto del laboratorio."""
    return {"families": {family: [{"name": name, "label": operator_label(name)} for name in names]
                         for family, names in lab.families().items()},
            "defaults": lab.DEFAULTS}


@router.post("/lab/population")
def population(body: Population):
    return run(lab.population_view, body.model_dump())


@router.post("/lab/crossover")
def crossover(body: CrossoverRequest):
    if max(body.a, body.b) >= body.population.size:
        raise HTTPException(422, f"Los padres deben estar entre 0 y {body.population.size - 1}.")
    return run(lab.crossover, body.population.model_dump(), body.a, body.b, body.operator, body.seed)


@router.post("/lab/mutation")
def mutation(body: MutationRequest):
    if body.a >= body.population.size:
        raise HTTPException(422, f"El individuo debe estar entre 0 y {body.population.size - 1}.")
    return run(lab.mutation, body.population.model_dump(), body.a, body.operator, body.times, body.seed)

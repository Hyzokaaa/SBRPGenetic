"""Panorama: calidad de la configuración recomendada en su lanzamiento canónico."""
from fastapi import APIRouter, HTTPException

from api import settings
from api.services import launches
from api.services.serialize import clean, quality as quality_row, quartiles, status, versus
from src.analysis import report

router = APIRouter()


@router.get("/overview")
def overview():
    config = settings.RECOMMENDED_CONFIG
    launch = launches.canonical_launch(config)
    if launch is None:
        raise HTTPException(404, f"No hay ningún lanzamiento terminado con {config}.")
    table = launches.table(launch)
    table = table[table["etiqueta"] == config]
    quality = quality_row(report.quality(table).iloc[0])
    references = report.against_references(table)

    instances = [{
        "name": row["instance"], "number": clean(row["número"]), "stops": clean(row["paradas"]),
        "students": clean(row["estudiantes"]), "capacity": clean(row["capacidad"]), "w": clean(row["w"]),
        "best": clean(row["mejor"]), "mean": clean(row["media"]), "best_known": clean(row["best_known"]),
        "gap": clean(row["gap_mejor"]), "optimal": row["optimal"] is True,
        "status": status(row["gap_mejor"], row["optimal"]),
    } for _, row in table.iterrows()]
    by_w = {}
    for item in instances:
        if item["gap"] is not None:
            by_w.setdefault(item["w"], []).append(item["gap"])
    return {
        "config": config,
        "launch": {"id": launch.name, "started": launches.manifest(launch).get("started"),
                   "instances": quality["instances"], "seeds": int(table["corridas"].max()), "runs": quality["runs"]},
        "quality": quality,
        "references": [versus(references, config, "grasp_vnd"), versus(references, config, "hill_climbing_2020")],
        "instances": instances,
        "gap_by_w": [{"w": w, **quartiles(values)} for w, values in sorted(by_w.items())],
    }

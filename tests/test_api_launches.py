import csv
import json
import time

import pytest
from fastapi.testclient import TestClient

from api import settings
from api.main import create_app

SUMMARY = ["config", "instance", "run", "seed", "value", "feasible", "execution_time"]
INSTANCES = {"inst1-1s5-25-c25-w5": 141.01, "inst54-7s20-100-c50-w20": 185.06, "inst113-4s80-1600-c25-w5": 4511.55}


def write_summary(folder, rows, manifest=None):
    folder.mkdir(parents=True, exist_ok=True)
    with open(folder / "summary.csv", "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=SUMMARY)
        writer.writeheader()
        writer.writerows(rows)
    if manifest is not None:
        (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


def rows_for(config, factor, seeds=(1, 2)):
    """Corridas de una configuración: el valor es el mejor conocido de cada instancia multiplicado por factor."""
    return [{"config": config, "instance": instance, "run": run, "seed": run, "value": value * factor * (1 + (run - 1) / 1000),
             "feasible": True, "execution_time": 2.0} for instance, value in INSTANCES.items() for run in seeds]


@pytest.fixture(scope="module")
def results(tmp_path_factory):
    base = tmp_path_factory.mktemp("results")
    # Una corrida real (rápida) de config19 en inst1 para el detalle de corrida y su revalidación
    from app.executor import run_single
    batch = base / "20260101_000000"
    record = run_single("config19", str(settings.CONFIGS_DIR / "config19.json"),
                        str(settings.INSTANCES_DIR / "real" / "inst1-1s5-25-c25-w5.xpress"), 1, 7, str(batch),
                        save_image=False)
    rows = rows_for("config19", 1.0) + rows_for("config18", 1.05)
    rows[0]["value"] = record["value"]
    write_summary(batch, rows, {"started": "2026-01-01T00:00:00", "status": "finished", "arguments": {},
                                "code": {"commit": "abc", "dirty": False}})
    # Una rejilla más reciente que también tiene «config19» (una combinación de la rejilla, no la del repositorio)
    grid = base / "20260201_000000"
    write_summary(grid, rows_for("config1", 1.0) + rows_for("config2", 1.2) + rows_for("config19", 1.3))
    with open(grid / "grid.csv", "w", newline="", encoding="utf-8") as file:
        file.write("config,selection_operator,mutation_operator\n"
                   "config1,TOURNAMENT_SELECTION_OPERATOR,RELOCATE_MUTATION_OPERATOR_SBRP\n"
                   "config2,ROULETTE_SELECTION_OPERATOR,RELOCATE_MUTATION_OPERATOR_SBRP\n"
                   "config19,ROULETTE_SELECTION_OPERATOR,SWAP_MUTATION_OPERATOR_SBRP\n")
    # Y una ejecución de Resolver, todavía más reciente
    write_summary(base / "20260301_000000", rows_for("config19", 1.1, seeds=(1,))[:1],
                  {"type": "solve", "job_id": "j1", "arguments": {"source": "web"}})
    return base


@pytest.fixture
def client(results, monkeypatch):
    monkeypatch.setenv("SBRP_RESULTS_DIR", str(results))
    monkeypatch.setattr(settings, "RECOMMENDED_CONFIG", "config19")     # los lanzamientos de prueba son de config19
    return TestClient(create_app())


def test_launches_are_listed_with_their_type_and_the_canonical_one_is_a_batch(client):
    launches = {item["id"]: item for item in client.get("/api/launches").json()}
    assert {key: item["type"] for key, item in launches.items()} == {
        "20260301_000000": "solve", "20260201_000000": "grid", "20260101_000000": "batch"}
    assert launches["20260101_000000"]["configs"] == ["config18", "config19"]
    assert (launches["20260101_000000"]["instances"], launches["20260101_000000"]["seeds"]) == (3, 2)
    assert launches["20260301_000000"]["source"] == "web" and launches["20260301_000000"]["job_id"] == "j1"
    # Ni la rejilla ni Resolver sirven para evaluar config19
    assert client.get("/api/meta").json()["canonical_launch"] == "20260101_000000"


def test_launch_detail_and_comparison(client):
    detail = client.get("/api/launches/20260101_000000").json()
    assert [item["config"] for item in detail["quality"]] == ["config19", "config18"]       # ordenadas por gap
    assert detail["quality"][1]["gap_mean"] == pytest.approx(0.05, abs=2e-3)
    assert [group["config"] for group in detail["gap_by_config"]] == ["config18", "config19"]

    comparison = client.get("/api/launches/20260101_000000/comparison").json()
    (pair,) = comparison["pairs"]
    assert (pair["better"] + pair["equal"] + pair["worse"], pair["p_holm"]) == (3, pytest.approx(pair["p_value"]))
    assert {item["name"] for item in comparison["instances"]} == set(INSTANCES)
    assert set(comparison["instances"][0]["results"]) == {"config18", "config19"}


def test_grid_ranking_effects_and_interaction(client):
    grid = client.get("/api/launches/20260201_000000/grid").json()
    assert grid["factors"] == ["selection_operator", "mutation_operator"] and grid["combinations"] == 3
    assert [row["config"] for row in grid["ranking"]] == ["config1", "config2", "config19"]
    assert grid["ranking"][0]["mean_rank"] == 1 and grid["ranking"][0]["p_holm"] is None
    assert [effect["level"] for effect in grid["effects"]["selection_operator"]] == [
        "TOURNAMENT_SELECTION_OPERATOR", "ROULETTE_SELECTION_OPERATOR"]
    interaction = client.get("/api/launches/20260201_000000/grid/interaction",
                             params={"rows": "selection_operator", "columns": "mutation_operator"}).json()
    assert interaction["row_levels"] == ["ROULETTE_SELECTION_OPERATOR", "TOURNAMENT_SELECTION_OPERATOR"]
    assert interaction["values"][1][1] is None                     # torneo + swap no se probó
    assert client.get("/api/launches/20260201_000000/grid/interaction",
                      params={"rows": "x", "columns": "mutation_operator"}).status_code == 422
    assert client.get("/api/launches/20260101_000000/grid").status_code == 404


def test_runs_are_paginated_and_a_saved_run_is_revalidated(client):
    page = client.get("/api/launches/20260101_000000/runs", params={"config": "config19", "limit": 2}).json()
    assert page["total"] == 6 and len(page["rows"]) == 2 and page["rows"][0]["feasible"] is True
    run = client.get("/api/launches/20260101_000000/runs/config19/inst1-1s5-25-c25-w5/1").json()
    assert run["seed"] == 7 and run["feasible"] and run["routes"] and sum(run["loads"].values()) == 25
    assert run["revalidation"]["available"] and run["revalidation"]["violations"] == []
    assert run["revalidation"]["value"] == pytest.approx(run["value"])
    assert client.get("/api/launches/20260101_000000/runs/config19/inst1-1s5-25-c25-w5/9").status_code == 404
    assert client.get("/api/launches/20260101_000000/runs/..%2F..%2Fx/inst1/1").status_code == 404


def test_instances_and_configs_show_their_results(client):
    data = client.get("/api/instances").json()
    assert (data["config"], data["launch"]) == ("config19", "20260101_000000") and len(data["instances"]) == 120
    by_name = {row["name"]: row for row in data["instances"]}
    assert by_name["inst54-7s20-100-c50-w20"]["status"] == "best_known"
    assert by_name["inst2-7s5-25-c50-w5"]["status"] == "unknown" and by_name["inst2-7s5-25-c50-w5"]["runs"] == 0
    assert client.get("/api/instances", params={"config": "config18"}).json()["instances"][0]["gap"] > 0.04

    instance = client.get("/api/instances/inst54-7s20-100-c50-w20", params={"results": True}).json()
    assert instance["walk_distance"] == 20 and instance["references"]["grasp_vnd"] == 185.06
    assert sorted(row["config"] for row in instance["results"]) == ["config18", "config19"]   # solo lanzamientos batch

    configs = {row["name"]: row for row in client.get("/api/configs").json()}
    assert configs["config19"]["result"]["launch"] == "20260101_000000" and configs["config1"]["result"] is None
    detail = client.get("/api/configs/config18").json()
    assert [item["key"] for item in detail["differences"]] == ["assignment_improvement_operator"]
    assert detail["json"]["max_iter"] == 25 and [row["launch"] for row in detail["results"]] == ["20260101_000000"]
    assert client.get("/api/configs/config999").status_code == 404


def test_report_files_are_restricted_and_unknown_api_paths_are_404(client):
    assert client.get("/api/launches/20260101_000000/report/report.html").status_code == 404
    assert client.get("/api/launches/20260101_000000/report/summary.csv").status_code == 404
    assert client.get("/api/launches/nada").status_code == 404
    assert client.get("/api/no-existe").status_code in (404, 405)


@pytest.mark.slow
def test_report_job_generates_the_report(client):
    job = client.post("/api/jobs", json={"type": "report", "launch": "20260101_000000", "no_pdf": True}).json()
    for _ in range(600):
        job = client.get(f"/api/jobs/{job['id']}").json()["job"]
        if job["status"] != "running":
            break
        time.sleep(0.25)
    assert job["status"] == "done", job["error"]
    assert "report.html" in job["result"]["files"]
    response = client.get("/api/launches/20260101_000000/report/report.html")
    assert response.status_code == 200 and "config19" in response.text
    assert "report.html" in client.get("/api/launches/20260101_000000").json()["report"]

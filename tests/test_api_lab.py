import json
import time

import pytest
from fastapi.testclient import TestClient

from api.main import create_app

POPULATION = {"instance": "inst54-7s20-100-c50-w20", "size": 6, "seed": 3}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBRP_RESULTS_DIR", str(tmp_path))
    return TestClient(create_app())


def test_operator_families_and_population(client):
    families = client.get("/api/operators").json()["families"]
    names = {family: [item["name"] for item in items] for family, items in families.items()}
    assert "TRIGGERED_HYPERMUTATION_DIVERSITY_OPERATOR" not in names["mutation"]
    assert "STOP_REPLACEMENT_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP" not in names["replacement"]
    assert families["crossover"][0]["label"]

    first = client.post("/api/lab/population", json=POPULATION).json()
    again = client.post("/api/lab/population", json=POPULATION).json()
    assert len(first["individuals"]) == 6 and first == again                     # determinista
    assert all(item["feasible"] for item in first["individuals"]) and sum(first["loads"].values()) == 100


def test_crossover_explains_where_each_edge_comes_from(client):
    data = client.post("/api/lab/crossover", json={"population": POPULATION, "a": 0, "b": 1}).json()
    assert len(data["raw"]) == len(data["repaired"]) == 2
    for child in data["repaired"]:
        assert child["feasible"] and child["routes"]
        assert sum(child["counts"].values()) == len(child["edges"])
        assert {kind for *_, kind in child["edges"]} <= {"A", "B", "AB", "nueva"}
    # Autocruce: un cruce que respeta lo común devuelve aristas solo comunes
    same = client.post("/api/lab/crossover", json={"population": POPULATION, "a": 2, "b": 2}).json()
    assert same["parents"][0] == same["parents"][1]


def test_mutation_and_validation(client):
    data = client.post("/api/lab/mutation", json={"population": POPULATION, "a": 0, "times": 4}).json()
    assert [step["step"] for step in data["steps"]] == [1, 2, 3, 4]
    assert data["result"]["value"] == pytest.approx(data["steps"][-1]["value"])
    assert sum(1 for *_, kind in data["edges"] if kind == "nueva") == data["new"]
    assert client.post("/api/lab/mutation", json={"population": POPULATION, "a": 6}).status_code == 422
    assert client.post("/api/lab/crossover", json={"population": POPULATION, "operator": "NADA"}).status_code == 422
    assert client.post("/api/lab/population", json={**POPULATION, "instance": "inst999"}).status_code == 422


def test_references_and_batch_estimate(client):
    references = client.get("/api/references").json()
    assert references["instances"] == 120 and references["optimal"] == 59
    assert [item["used"] for item in references["references"]][-1] is False             # el EDA no es referencia
    estimate = client.post("/api/jobs/estimate", json={"type": "batch", "configs": ["config18", "config19"],
                                                       "instances": ["inst1-1s5-25-c25-w5"], "seeds": 3}).json()
    assert estimate["runs"] == 6 and estimate["seconds"] is None        # sin lanzamientos en esta carpeta de resultados
    bad = client.post("/api/jobs/estimate", json={"type": "batch", "configs": ["config999"], "seeds": 1})
    assert bad.status_code == 422


@pytest.mark.slow
def test_batch_job_runs_configs_with_common_seeds(client, tmp_path):
    body = {"type": "batch", "configs": ["config14", "config15"], "instances": ["inst1-1s5-25-c25-w5"], "seeds": 2,
            "workers": 2, "seed": 5}
    job = client.post("/api/jobs", json=body).json()
    for _ in range(1200):
        job = client.get(f"/api/jobs/{job['id']}").json()["job"]
        if job["status"] != "running":
            break
        time.sleep(0.25)
    assert job["status"] == "done", job["error"]
    assert job["result"]["completed"] == 4 and job["progress"]["done"] == 4
    manifest = json.loads((tmp_path / job["launch_id"] / "manifest.json").read_text(encoding="utf-8"))
    seeds = {(run["config"], run["run"]): run["seed"] for run in manifest["runs"]}
    assert seeds[("config14", 1)] == seeds[("config15", 1)] == 5 and seeds[("config14", 2)] == 6
    assert manifest["job_id"] == job["id"] and manifest["arguments"]["source"] == "web"
    launch = client.get(f"/api/launches/{job['launch_id']}").json()
    assert launch["type"] == "batch" and launch["configs"] == ["config14", "config15"] and launch["source"] == "web"

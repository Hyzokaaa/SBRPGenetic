import csv
import queue

import pytest
from fastapi.testclient import TestClient

from api import settings
from api.main import create_app
from api.services import catalog
from api.services.solve_worker import solve


def write_launch(folder, config, rows):
    folder.mkdir(parents=True)
    with open(folder / "summary.csv", "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=["config", "instance", "run", "seed", "value", "feasible",
                                                  "execution_time"])
        writer.writeheader()
        for instance, value in rows:
            for run in (1, 2):
                writer.writerow({"config": config, "instance": instance, "run": run, "seed": run,
                                 "value": value * (1 + (run - 1) / 100), "feasible": True, "execution_time": 2.0})


@pytest.fixture
def client(tmp_path, monkeypatch):
    # inst1 tiene óptimo probado 141.01; inst54, mejor conocido 184.38 (sin óptimo); inst113, 4511.55 (tesis)
    write_launch(tmp_path / "20260101_000000", "config23",
                 [("inst1-1s5-25-c25-w5", 141.01), ("inst54-7s20-100-c50-w20", 194.31),
                  ("inst113-4s80-1600-c25-w5", 4400.0)])
    write_launch(tmp_path / "20250101_000000", "config23", [("inst1-1s5-25-c25-w5", 150.0)])
    write_launch(tmp_path / "20260201_000000", "config8", [("inst1-1s5-25-c25-w5", 160.0)])
    monkeypatch.setenv("SBRP_RESULTS_DIR", str(tmp_path))
    return TestClient(create_app())


def test_meta_points_to_the_latest_launch_of_the_recommended_config(client):
    meta = client.get("/api/meta").json()
    assert meta["recommended_config"] == "config23" and meta["canonical_launch"] == "20260101_000000"
    assert meta["operator_labels"]["BCRC_CROSSOVER_OPERATOR_SBRP"] == "BCRC" and meta["read_only"] is False


def test_overview_summarizes_the_recommended_config(client):
    data = client.get("/api/overview").json()
    assert data["launch"] == {"id": "20260101_000000", "started": None, "instances": 3, "seeds": 2, "runs": 6}
    quality = data["quality"]
    assert (quality["reach_best_known"], quality["new_best"], quality["optimal_reached"]) == (2, 1, 1)
    assert quality["gap_mean"] == pytest.approx((0 + (194.31 / 184.38 - 1) + (4400 / 4511.55 - 1)) / 3, abs=1e-4)
    statuses = {item["name"].split("-")[0]: item["status"] for item in data["instances"]}
    assert statuses == {"inst1": "optimal", "inst54": "above", "inst113": "new_best"}
    assert [reference["name"].split(",")[0] for reference in data["references"]] == [
        "Schittekat et al. (2013)", "Kinable et al. (2014)", "Calvete et al. (2020)", "Pérez Pérez (2020)",
        "da Costa e Silva et al. (2025)", "Nascimento Neto y Prata (2026)"]
    assert [group["w"] for group in data["gap_by_w"]] == [5, 20]


def test_overview_without_launches_explains_what_is_missing(tmp_path, monkeypatch):
    monkeypatch.setenv("SBRP_RESULTS_DIR", str(tmp_path / "vacío"))
    response = TestClient(create_app()).get("/api/overview")
    assert response.status_code == 404 and "config23" in response.json()["detail"]


def test_read_only_mode(client, monkeypatch):
    monkeypatch.setenv("SBRP_READ_ONLY", "1")
    assert client.get("/api/meta").json()["read_only"] is True


def test_hybrid_config_is_described_as_a_single_run_that_mixes_the_assignments(client):
    hybrid = client.get("/api/configs/config23").json()["description"]
    assert hybrid["search"].startswith("GA híbrido") and hybrid["search"].endswith("búsqueda local en cada hijo")
    assert len(hybrid["portfolio"]) == 4 and "por reparto" not in hybrid["budget"]
    assert "por reparto" in client.get("/api/configs/config22").json()["description"]["budget"]


def test_grids_start_from_a_config_with_a_fixed_assignment(client):
    # Los operadores de la rejilla trabajan con la asignación fija; la recomendada la decide a la vez que las rutas
    base = client.get("/api/meta").json()["grid_base_config"]
    assert catalog.read_config(base).get("feasibility", "assignment") == "assignment"
    assert catalog.read_config(settings.RECOMMENDED_CONFIG)["feasibility"] == "flow"


@pytest.mark.parametrize("config, operators, phases", [
    ("config23", {}, 1),                                                        # mezcla los 4 repartos en una ejecución
    ("config22", {}, 4),                                                        # una ejecución por reparto
    ("config22", {"stop_assign_strategy": "H_STUDENT_TO_CLOSEST_STOP_STRATEGY"}, 1),
])
def test_solver_announces_the_phases_it_runs(tmp_path, config, operators, phases):
    instance = "inst1-1s5-25-c25-w5"
    events = queue.Queue()
    solve({"job_id": "prueba", "instance": instance, "instance_path": str(catalog.instance_path(instance)),
           "config": config, "seed": 1, "overrides": {"initial_population_size": 20, "max_iter": 1},
           "operators": operators, "results_dir": str(tmp_path)}, events)
    received = [events.get() for _ in range(events.qsize())]
    start = next(event["data"] for event in received if event["type"] == "start")
    labels = [event["data"]["label"] for event in received if event["type"] == "phase"]
    assert received[-1]["type"] == "done" and received[-1]["data"]["feasible"]
    assert start["phases_total"] == phases and len({*labels}) == phases
    assert start["labels"] == (labels if phases > 1 else [])

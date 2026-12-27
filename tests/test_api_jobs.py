import json
import time

import pytest
from fastapi.testclient import TestClient

from api.main import create_app
from api.services.jobs import JobManager

pytestmark = pytest.mark.slow

SMALL = {"instance": "inst1-1s5-25-c25-w5", "config": "config19", "seed": 3,
         "overrides": {"initial_population_size": 20, "max_iter": 3}}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBRP_RESULTS_DIR", str(tmp_path))
    return TestClient(create_app())


def wait(client, job_id, timeout=120):
    for _ in range(timeout * 4):
        snapshot = client.get(f"/api/jobs/{job_id}").json()
        if snapshot["job"]["status"] != "running":
            return snapshot
        time.sleep(0.25)
    raise AssertionError("el trabajo no terminó a tiempo")


def test_solve_job_streams_its_evolution_and_saves_a_launch(client, tmp_path):
    job = client.post("/api/jobs", json=SMALL).json()
    snapshot = wait(client, job["id"])
    assert snapshot["job"]["status"] == "done", snapshot["job"]["error"]
    assert len(snapshot["phases"]) == 4 and len(snapshot["labels"]) == 4        # portafolio de 4 repartos
    assert snapshot["best"]["final"] and snapshot["best"]["routes"]
    result = snapshot["job"]["result"]
    launch = tmp_path / result["launch_id"]
    manifest = json.loads((launch / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["type"] == "solve" and manifest["status"] == "finished"
    assert (launch / "summary.csv").read_text(encoding="utf-8").count("\n") == 2
    assert result["fitness"] == pytest.approx(141.01, abs=0.01)                 # óptimo de inst1

    # El WebSocket reenvía los eventos a partir del número de secuencia indicado y se cierra al terminar
    with client.websocket_connect(f"/api/jobs/{job['id']}/events?since={snapshot['seq'] - 2}") as socket:
        events = [socket.receive_json(), socket.receive_json()]
    assert [event["seq"] for event in events] == [snapshot["seq"] - 1, snapshot["seq"]] and events[-1]["type"] == "done"


def test_cancel_stops_a_running_job(client):
    job = client.post("/api/jobs", json={**SMALL, "overrides": {"initial_population_size": 200, "max_iter": 500}}).json()
    cancelled = client.post(f"/api/jobs/{job['id']}/cancel").json()
    assert cancelled["status"] == "cancelled"
    assert client.get("/api/jobs").json()[0]["status"] == "cancelled"


def test_restart_marks_unfinished_jobs_as_interrupted(tmp_path):
    folder = tmp_path / ".jobs"
    folder.mkdir()
    (folder / "abc.json").write_text(json.dumps({"id": "abc", "type": "solve", "status": "running", "params": {},
                                                 "created_at": "2026-01-01T00:00:00"}), encoding="utf-8")
    job = JobManager(folder).get("abc")
    assert job["status"] == "failed" and "reinició" in job["error"]


@pytest.mark.parametrize("body, status", [
    ({**SMALL, "instance": "inst999"}, 422),
    ({**SMALL, "config": "config999"}, 422),
    ({**SMALL, "overrides": {"max_iter": 0}}, 422),
])
def test_invalid_requests_are_rejected(client, body, status):
    assert client.post("/api/jobs", json=body).status_code == status


def test_the_population_must_leave_rivals_for_the_last_tournament(client):
    # config19 elige 2 padres en torneos de 15 y el primer ganador no participa en el segundo: hacen falta 16 individuos
    body = {**SMALL, "overrides": {"initial_population_size": 15, "max_iter": 1}}
    response = client.post("/api/jobs", json=body)
    assert response.status_code == 422 and "al menos 16" in response.json()["detail"]
    body["overrides"]["initial_population_size"] = 16
    job = wait(client, client.post("/api/jobs", json=body).json()["id"])["job"]
    assert job["status"] == "done", job["error"]


def test_read_only_mode_forbids_jobs(client, monkeypatch):
    monkeypatch.setenv("SBRP_READ_ONLY", "1")
    assert client.post("/api/jobs", json=SMALL).status_code == 403


def test_solve_job_accepts_operator_overrides(client):
    body = {**SMALL, "operators": {"stop_assign_strategy": "H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY",
                                   "crossover_operator": "EAX_CROSSOVER_OPERATOR_SBRP"}}
    snapshot = wait(client, client.post("/api/jobs", json=body).json()["id"])
    assert snapshot["job"]["status"] == "done", snapshot["job"]["error"]
    assert snapshot["labels"] == [] and len(snapshot["phases"]) == 1        # un reparto en lugar del portafolio
    assert snapshot["job"]["params"]["operators"]["crossover_operator"] == "EAX_CROSSOVER_OPERATOR_SBRP"
    for operators in ({"crossover_operator": "RELOCATE_MUTATION_OPERATOR_SBRP"}, {"problem": "PROBLEM_SBRP"}):
        assert client.post("/api/jobs", json={**SMALL, "operators": operators}).status_code == 422

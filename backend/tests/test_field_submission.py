import uuid

import pytest


def household_payload():
    return {
        "name": "Offline household",
        "postal_address": "Test address",
        "email": "household@example.test",
        "district": "Tawau",
    }


@pytest.mark.parametrize("kind", ["household", "plot"])
def test_field_submission_retry_returns_the_same_record(client, mill_id, kind):
    path = f"/mills/{mill_id}"
    submission = {"id": str(uuid.uuid4()), "kind": kind, "payload": household_payload()}
    if kind == "plot":
        household = client.post(f"{path}/households", json=household_payload()).json()
        submission["household_id"] = household["id"]
        submission["payload"] = {
            "polygon": [[117, 4], [117.001, 4], [117.001, 4.001], [117, 4.001]],
            "centroid_lat": "4.000500",
            "centroid_lon": "117.000500",
            "area_ha": "1.2000",
            "collected_by": "officer",
            "collected_at": "2026-01-02T02:00:00Z",
        }

    first = client.post(f"{path}/field-submissions", json=submission)
    second = client.post(f"{path}/field-submissions", json=submission)
    assert first.status_code == second.status_code == 201, (first.text, second.text)
    assert first.json() == second.json()

    if kind == "household":
        records = client.get(f"{path}/dashboard").json()
        assert [record["household_id"] for record in records] == [first.json()["id"]]
        submission["payload"]["name"] = "Different household"
    else:
        records = client.get(f"{path}/households/{household['id']}/plots").json()
        assert [record["id"] for record in records] == [first.json()["id"]]
        submission["payload"]["collected_by"] = "different officer"

    assert client.post(f"{path}/field-submissions", json=submission).status_code == 409


def test_invalid_submission_can_be_fixed_and_sent_with_the_same_id(client, mill_id):
    path = f"/mills/{mill_id}/field-submissions"
    submission = {"id": str(uuid.uuid4()), "kind": "household", "payload": household_payload()}
    submission["payload"]["email"] = 42
    error = client.post(path, json=submission)
    assert error.status_code == 422
    assert error.json()["detail"][0]["loc"] == ["body", "payload", "email"]

    submission["payload"]["email"] = "household@example.test"
    assert client.post(path, json=submission).status_code == 201

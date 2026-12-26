import uuid

from backend.services.auth import service as auth
from shared_types.auth import UserCreate
from shared_types.enums import UserRole


def test_household_correction_requires_review_and_preserves_history(
    client, db_session, mill_id, mill_client
):
    reviewer = auth.create_user(
        db_session,
        UserCreate(email="reviewer@example.com", password="reviewer-password", role=UserRole.ADMIN),
    )
    token, _ = auth.create_access_token(reviewer)
    headers = {"Authorization": f"Bearer {token}"}
    base = f"/mills/{mill_id}"
    original = {
        "name": "Original name",
        "postal_address": "1 Jalan Test",
        "district": "Miri",
        "email": "household@example.com",
    }
    household = client.post(f"{base}/households", json=original).json()
    path = f"{base}/evidence-corrections"
    proposal = {
        "id": str(uuid.uuid4()),
        "household_id": household["id"],
        "kind": "household",
        "reason": "Correct the spelling",
        "proposed": {**original, "name": "Corrected name"},
    }
    response = client.post(path, json=proposal)
    assert response.status_code == 201, response.text
    assert client.post(path, json=proposal).json()["id"] == proposal["id"]
    assert client.get(f"{base}/households/{household['id']}").json()["name"] == original["name"]
    assert mill_client(mill_id).get(path).status_code == 403

    detail = f"{path}/{proposal['id']}"
    assert client.patch(detail, json={"status": "approved"}).status_code == 403
    response = client.patch(detail, headers=headers, json={"status": "approved"})
    assert response.status_code == 200, response.text
    assert response.json()["before"] == original
    assert client.get(detail).json()["status"] == "approved"
    assert client.get(f"{base}/households/{household['id']}").json()["name"] == "Corrected name"
    assert client.patch(detail, headers=headers, json={"status": "approved"}).status_code == 409

    proposal["id"] = str(uuid.uuid4())
    proposal["proposed"]["name"] = "Unverified name"
    response = client.post(path, json=proposal)
    assert response.status_code == 201, response.text
    detail = f"{path}/{proposal['id']}"
    response = client.patch(
        detail, headers=headers, json={"status": "rejected", "note": "Confirm the name."}
    )
    assert response.status_code == 200, response.text
    assert client.get(detail).json()["review_note"] == "Confirm the name."
    assert client.get(f"{base}/households/{household['id']}").json()["name"] == "Corrected name"

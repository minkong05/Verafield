def test_field_evidence_shows_existing_records_without_caching_their_values(
    client, mill_client, register_mill
):
    mill = register_mill()
    other_mill = register_mill()
    household_path = f"/mills/{mill}/households"
    household = client.post(
        household_path,
        json={
            "name": "Existing household",
            "email": "household@example.test",
            "postal_address": "Test address",
            "district": "Tawau",
        },
    ).json()
    consent = client.post(
        f"{household_path}/{household['id']}/consent",
        json={
            "mykad_last4": "1234",
            "credit_referral_consent_given": True,
            "collected_by": "officer",
            "collected_at": "2026-01-02T02:00:00Z",
            "signature_method": "signature",
        },
    )
    assert consent.status_code == 201, consent.text

    path = f"/mills/{mill}/field-evidence"
    response = client.get(path)
    assert response.json() == [
        {
            "household_id": household["id"],
            "records": [{"id": consent.json()["id"], "kind": "consent", "plot_id": None}],
        }
    ]
    detail = f"{path}/{household['id']}/consent"
    assert client.get(detail).json()["payload"]["mykad_last4"] == "1234"
    assert (
        client.get(f"/mills/{other_mill}/field-evidence/{household['id']}/consent").status_code
        == 404
    )
    assert client.get(f"/mills/{other_mill}/field-evidence").json() == []
    assert mill_client(mill).get(path).status_code == 403
    assert mill_client(mill).get(detail).status_code == 403

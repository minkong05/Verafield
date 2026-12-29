import uuid

from sqlalchemy.orm import Session

from backend.db.models.gap_assessment import GapAssessment
from backend.db.models.household import Household
from backend.db.models.labour_declaration import ConsentRecord, LabourDeclaration
from backend.db.models.national_integration import NationalSystemsLookup
from backend.db.models.plot import Plot
from backend.db.models.rules_engine import LandOwnershipAssessment
from backend.db.models.verification_engine import (
    DeforestationCheck,
    FieldVerificationCheck,
    YieldLicenceCheck,
)
from backend.services.renewal.service import household_renewal_is_lapsed
from packages.shared_types.dashboard import ReviewQueueItem


def list_review_queue(db: Session, mill_id: uuid.UUID) -> list[ReviewQueueItem]:
    """Build the analyst queue from current mill-scoped evidence records."""
    households = db.query(Household).filter(Household.mill_id == mill_id).all()
    items: list[ReviewQueueItem] = []

    for household in households:
        hid = household.id

        def add(
            key: str,
            category: str,
            summary: str,
            priority: str = "medium",
            household_id: uuid.UUID = hid,
            supplier_name: str = household.name,
            district: str = household.district,
        ) -> None:
            items.append(
                ReviewQueueItem(
                    id=f"{household_id}-{key}",
                    household_id=household_id,
                    supplier_name=supplier_name,
                    district=district,
                    category=category,
                    summary=summary,
                    priority=priority,
                )
            )

        gap = db.query(GapAssessment).filter_by(mill_id=mill_id, household_id=hid).one_or_none()
        if gap is None:
            add("gap-missing", "Evidence", "Gap assessment has not been collected")
        else:
            for entry in gap.items:
                if entry.status != "present":
                    add(
                        f"gap-{entry.category}",
                        "Evidence",
                        f"{entry.category.replace('_', ' ')} is {entry.status.replace('_', ' ')}",
                    )

        land = (
            db.query(LandOwnershipAssessment)
            .filter_by(mill_id=mill_id, household_id=hid)
            .one_or_none()
        )
        if land is None:
            add("land-missing", "Land", "Land ownership assessment is missing")
        elif land.status != "cleared":
            add(
                "land-status",
                "Land",
                f"Land ownership is {land.status.replace('_', ' ')}",
                "high" if land.status == "failed" else "medium",
            )

        labour = (
            db.query(LabourDeclaration).filter_by(mill_id=mill_id, household_id=hid).one_or_none()
        )
        consent = db.query(ConsentRecord).filter_by(mill_id=mill_id, household_id=hid).one_or_none()
        if labour is None:
            add("labour-missing", "Labour", "Labour declaration is missing")
        if consent is None:
            add("consent-missing", "Consent", "Consent record is missing")
        if labour is not None:
            if labour.has_land_dispute:
                add("land-dispute", "Labour", "Household reported a land dispute", "high")
            if not labour.no_child_labour_confirmed:
                add(
                    "child-labour", "Labour", "No-child-labour declaration is not confirmed", "high"
                )

        plots = db.query(Plot).filter_by(mill_id=mill_id, household_id=hid).all()
        for plot in plots:
            short_id = str(plot.id)[:8]
            deforestation = (
                db.query(DeforestationCheck)
                .filter_by(mill_id=mill_id, plot_id=plot.id)
                .one_or_none()
            )
            field = (
                db.query(FieldVerificationCheck)
                .filter_by(mill_id=mill_id, plot_id=plot.id)
                .one_or_none()
            )
            if deforestation is None:
                add(
                    f"deforestation-{plot.id}",
                    "Deforestation",
                    f"Plot {short_id} has no deforestation check",
                )
            elif deforestation.status != "compliant":
                add(
                    f"deforestation-{plot.id}",
                    "Deforestation",
                    f"Plot {short_id} is {deforestation.status.replace('_', ' ')}",
                    "high" if deforestation.status == "non_compliant" else "medium",
                )
            if field is None:
                add(
                    f"field-{plot.id}",
                    "Field verification",
                    f"Plot {short_id} has no field verification",
                )
            elif field.status == "needs_review":
                add(
                    f"field-{plot.id}",
                    "Field verification",
                    f"Plot {short_id} has mismatched field signals",
                )

        yield_check = (
            db.query(YieldLicenceCheck).filter_by(mill_id=mill_id, household_id=hid).one_or_none()
        )
        if yield_check is None:
            add("yield-missing", "Yield and licence", "Yield and licence check is missing")
        elif yield_check.status == "needs_review":
            add("yield-review", "Yield and licence", "Yield or licence data requires review")

        national = (
            db.query(NationalSystemsLookup)
            .filter_by(mill_id=mill_id, household_id=hid)
            .one_or_none()
        )
        if national is not None and national.status == "needs_review":
            add("national-review", "National systems", "National systems lookup requires review")
        if household_renewal_is_lapsed(db, mill_id, hid):
            add("renewal-lapsed", "Renewal", "Annual evidence renewal has lapsed", "high")

    return sorted(
        items, key=lambda item: (0 if item.priority == "high" else 1, item.supplier_name, item.id)
    )

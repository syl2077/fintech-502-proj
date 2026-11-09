"""Initialize midpoint.db with the model-update scenario (v1 live, v2 drafted)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from db import init_db, connect


def seed() -> None:
    init_db(force=True)
    conn = connect()
    cur = conn.cursor()

    today = datetime.now(timezone.utc).date()
    ack_deadline = (today + timedelta(days=7)).isoformat()
    effective = (today + timedelta(days=14)).isoformat()
    v1_published = (
        datetime.now(timezone.utc) - timedelta(days=180)
    ).replace(microsecond=0).isoformat()

    participants = [
        ("p_strat", "NorthStar Model Strategists", "strategist"),
        ("p_plat_a", "Summit Platform Co.", "platform"),
        ("p_plat_b", "Harbor TAMP", "platform"),
        ("p_cust", "Lakeview Custodian", "custodian"),
        ("p_ctrl", "Ecosystem Control Team", "control"),
    ]
    cur.executemany(
        "INSERT INTO participants (id, name, role) VALUES (?, ?, ?)", participants
    )

    rules = [
        ("strategist", "publish_version"),
        ("platform", "acknowledge_version"),
        ("platform", "record_implementation"),
        ("custodian", "acknowledge_version"),
        ("control", "resolve_exception"),
        ("control", "reconcile"),
    ]
    cur.executemany("INSERT INTO rules (role, action) VALUES (?, ?)", rules)

    cur.execute(
        "INSERT INTO models (id, name, asset_class) VALUES (?, ?, ?)",
        ("m_alt_growth", "ALT Growth Private Markets Sleeve", "alternatives"),
    )

    v1_payload = {
        "weights": {"PE Fund A": 0.4, "Private Credit B": 0.35, "Real Assets C": 0.25},
        "note": "Baseline pacing targets",
    }
    v2_payload = {
        "weights": {"PE Fund A": 0.35, "Private Credit B": 0.4, "Real Assets C": 0.25},
        "note": "Shift 5% from private equity to private credit for Q4 pacing",
    }
    cur.executemany(
        """INSERT INTO model_versions
           (id, model_id, version_label, effective_date, status, payload_json, published_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        [
            (
                "mv_v1",
                "m_alt_growth",
                "v1",
                (today - timedelta(days=170)).isoformat(),
                "published",
                json.dumps(v1_payload),
                v1_published,
            ),
            (
                "mv_v2",
                "m_alt_growth",
                "v2",
                effective,
                "draft",
                json.dumps(v2_payload),
                None,
            ),
        ],
    )

    cur.executemany(
        """INSERT INTO calendar_items (id, model_version_id, kind, due_at, label)
           VALUES (?, ?, ?, ?, ?)""",
        [
            ("cal_ack", "mv_v2", "ack_deadline", ack_deadline, "Confirmation deadline"),
            ("cal_eff", "mv_v2", "effective_date", effective, "v2 takes effect"),
        ],
    )

    cur.executemany(
        """INSERT INTO acknowledgments (id, model_version_id, participant_id, status, acked_at)
           VALUES (?, ?, ?, 'pending', NULL)""",
        [
            ("ack_plat_a", "mv_v2", "p_plat_a"),
            ("ack_cust", "mv_v2", "p_cust"),
            ("ack_plat_b", "mv_v2", "p_plat_b"),
        ],
    )

    cur.execute(
        "INSERT INTO investors (id, name, adviser_participant_id) VALUES (?, ?, ?)",
        ("inv_lee", "Lee Endowment Account", None),
    )
    cur.execute(
        """INSERT INTO subscriptions
           (id, model_version_id, investor_id, lifecycle_stage, commitment_amount, funded_amount, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        ("sub_lee", "mv_v1", "inv_lee", "subscribe", 1_000_000, 0, "active"),
    )

    cur.execute(
        """INSERT INTO ledger_events
           (id, subscription_id, model_version_id, actor_participant_id, event_type,
            payload_json, created_at, previous_event_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            "le_1",
            None,
            "mv_v1",
            "p_strat",
            "MODEL_PUBLISHED",
            json.dumps({"version": "v1"}),
            v1_published,
            None,
        ),
    )

    conn.commit()
    conn.close()
    from db import DB_PATH

    print(f"Seeded database at {DB_PATH}")


if __name__ == "__main__":
    seed()

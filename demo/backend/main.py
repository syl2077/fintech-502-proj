from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from db import DB_PATH, LIFECYCLE_STAGES, connect, init_db, row_to_dict

WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"

app = FastAPI(title="Midpoint Operations API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def get_participant(conn, participant_id: str) -> dict:
    row = conn.execute(
        "SELECT * FROM participants WHERE id = ?", (participant_id,)
    ).fetchone()
    p = row_to_dict(row)
    if not p:
        raise HTTPException(status_code=404, detail="Participant not found")
    return p


def allowed_actions(conn, role: str) -> set[str]:
    rows = conn.execute(
        "SELECT action FROM rules WHERE role = ?", (role,)
    ).fetchall()
    return {r["action"] for r in rows}


def append_ledger(
    conn,
    *,
    event_type: str,
    actor_participant_id: str | None,
    model_version_id: str | None = None,
    subscription_id: str | None = None,
    payload: dict | None = None,
) -> str:
    prev = conn.execute(
        "SELECT id FROM ledger_events ORDER BY created_at DESC, id DESC LIMIT 1"
    ).fetchone()
    event_id = new_id("le")
    conn.execute(
        """INSERT INTO ledger_events
           (id, subscription_id, model_version_id, actor_participant_id, event_type,
            payload_json, created_at, previous_event_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            event_id,
            subscription_id,
            model_version_id,
            actor_participant_id,
            event_type,
            json.dumps(payload or {}),
            utc_now(),
            prev["id"] if prev else None,
        ),
    )
    return event_id


class ActionRequest(BaseModel):
    participant_id: str
    action: str
    model_version_id: str | None = None
    subscription_id: str | None = None
    exception_id: str | None = None
    note: str | None = None


@app.on_event("startup")
def on_startup() -> None:
    if not DB_PATH.exists():
        init_db()
        from seed import seed

        seed()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "database": str(DB_PATH)}


@app.get("/api/participants")
def list_participants() -> list[dict]:
    conn = connect()
    rows = conn.execute("SELECT * FROM participants ORDER BY name").fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/api/dashboard")
def dashboard() -> dict[str, Any]:
    conn = connect()
    versions = conn.execute(
        """SELECT mv.*, m.name AS model_name
           FROM model_versions mv
           JOIN models m ON m.id = mv.model_id
           ORDER BY mv.effective_date DESC"""
    ).fetchall()
    pending_acks = conn.execute(
        """SELECT a.*, p.name AS participant_name, mv.version_label
           FROM acknowledgments a
           JOIN participants p ON p.id = a.participant_id
           JOIN model_versions mv ON mv.id = a.model_version_id
           WHERE a.status = 'pending'"""
    ).fetchall()
    calendar = conn.execute(
        """SELECT c.*, mv.version_label, m.name AS model_name
           FROM calendar_items c
           JOIN model_versions mv ON mv.id = c.model_version_id
           JOIN models m ON m.id = mv.model_id
           ORDER BY c.due_at"""
    ).fetchall()
    open_exceptions = conn.execute(
        "SELECT * FROM exceptions WHERE status = 'open' ORDER BY created_at DESC"
    ).fetchall()
    subs = conn.execute(
        """SELECT s.*, i.name AS investor_name, mv.version_label
           FROM subscriptions s
           JOIN investors i ON i.id = s.investor_id
           JOIN model_versions mv ON mv.id = s.model_version_id
           ORDER BY s.id"""
    ).fetchall()
    conn.close()
    return {
        "model_versions": [dict(r) for r in versions],
        "pending_acknowledgments": [dict(r) for r in pending_acks],
        "calendar_items": [dict(r) for r in calendar],
        "open_exceptions": [dict(r) for r in open_exceptions],
        "subscriptions": [dict(r) for r in subs],
    }


@app.get("/api/models/{model_id}")
def get_model(model_id: str) -> dict[str, Any]:
    conn = connect()
    model = row_to_dict(
        conn.execute("SELECT * FROM models WHERE id = ?", (model_id,)).fetchone()
    )
    if not model:
        conn.close()
        raise HTTPException(status_code=404, detail="Model not found")
    versions = conn.execute(
        """SELECT * FROM model_versions WHERE model_id = ? ORDER BY effective_date DESC""",
        (model_id,),
    ).fetchall()
    conn.close()
    out_versions = []
    for v in versions:
        d = dict(v)
        d["payload"] = json.loads(d.pop("payload_json"))
        out_versions.append(d)
    return {"model": model, "versions": out_versions}


@app.get("/api/model-versions/{version_id}")
def get_model_version(version_id: str) -> dict[str, Any]:
    conn = connect()
    mv = row_to_dict(
        conn.execute(
            "SELECT * FROM model_versions WHERE id = ?", (version_id,)
        ).fetchone()
    )
    if not mv:
        conn.close()
        raise HTTPException(status_code=404, detail="Model version not found")
    mv["payload"] = json.loads(mv.pop("payload_json"))
    acks = conn.execute(
        """SELECT a.*, p.name AS participant_name, p.role
           FROM acknowledgments a
           JOIN participants p ON p.id = a.participant_id
           WHERE a.model_version_id = ?""",
        (version_id,),
    ).fetchall()
    calendar = conn.execute(
        "SELECT * FROM calendar_items WHERE model_version_id = ? ORDER BY due_at",
        (version_id,),
    ).fetchall()
    conn.close()
    return {
        "version": mv,
        "acknowledgments": [dict(r) for r in acks],
        "calendar_items": [dict(r) for r in calendar],
    }


@app.get("/api/ledger")
def get_ledger(
    subscription_id: str | None = None, model_version_id: str | None = None
) -> list[dict]:
    conn = connect()
    q = """SELECT le.*, p.name AS actor_name
           FROM ledger_events le
           LEFT JOIN participants p ON p.id = le.actor_participant_id
           WHERE 1=1"""
    params: list[Any] = []
    if subscription_id:
        q += " AND le.subscription_id = ?"
        params.append(subscription_id)
    if model_version_id:
        q += " AND le.model_version_id = ?"
        params.append(model_version_id)
    q += " ORDER BY le.created_at ASC, le.id ASC"
    rows = conn.execute(q, params).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["payload"] = json.loads(d.pop("payload_json"))
        out.append(d)
    return out


@app.get("/api/exceptions")
def list_exceptions(status: str | None = None) -> list[dict]:
    conn = connect()
    if status:
        rows = conn.execute(
            "SELECT * FROM exceptions WHERE status = ? ORDER BY created_at DESC",
            (status,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM exceptions ORDER BY created_at DESC"
        ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/api/rules")
def rules_for_role(role: str) -> list[str]:
    conn = connect()
    rows = conn.execute(
        "SELECT action FROM rules WHERE role = ? ORDER BY action", (role,)
    ).fetchall()
    conn.close()
    return [r["action"] for r in rows]


@app.get("/api/context")
def action_context(participant_id: str) -> dict[str, Any]:
    conn = connect()
    p = get_participant(conn, participant_id)
    actions = allowed_actions(conn, p["role"])
    pending_ack = conn.execute(
        """SELECT a.id, a.model_version_id, mv.version_label
           FROM acknowledgments a
           JOIN model_versions mv ON mv.id = a.model_version_id
           WHERE a.participant_id = ? AND a.status = 'pending'""",
        (participant_id,),
    ).fetchall()
    subs = conn.execute(
        """SELECT s.id, s.lifecycle_stage, s.status, i.name AS investor_name
           FROM subscriptions s
           JOIN investors i ON i.id = s.investor_id
           WHERE s.status IN ('active', 'exception')"""
    ).fetchall()
    open_ex = conn.execute(
        "SELECT id, type, subscription_id FROM exceptions WHERE status = 'open'"
    ).fetchall()
    conn.close()
    suggestions: list[dict[str, str]] = []
    if "acknowledge_version" in actions and pending_ack:
        for a in pending_ack:
            suggestions.append(
                {
                    "action": "acknowledge_version",
                    "label": f"Acknowledge {a['version_label']}",
                    "model_version_id": a["model_version_id"],
                }
            )
    if "advance_lifecycle" in actions:
        for s in subs:
            if s["status"] == "active" and s["lifecycle_stage"] != "transfer":
                suggestions.append(
                    {
                        "action": "advance_lifecycle",
                        "label": f"Advance {s['investor_name']} ({s['lifecycle_stage']})",
                        "subscription_id": s["id"],
                    }
                )
    if "resolve_exception" in actions:
        for e in open_ex:
            suggestions.append(
                {
                    "action": "resolve_exception",
                    "label": f"Resolve {e['type']}",
                    "exception_id": e["id"],
                }
            )
    if "reconcile" in actions and open_ex:
        for e in open_ex:
            suggestions.append(
                {
                    "action": "reconcile",
                    "label": f"Reconcile after {e['type']}",
                    "exception_id": e["id"],
                    "subscription_id": e["subscription_id"] or "",
                }
            )
    return {
        "participant": p,
        "allowed_actions": sorted(actions),
        "suggested_actions": suggestions,
    }


@app.post("/api/actions")
def perform_action(body: ActionRequest) -> dict[str, Any]:
    conn = connect()
    p = get_participant(conn, body.participant_id)
    actions = allowed_actions(conn, p["role"])
    if body.action not in actions:
        conn.close()
        raise HTTPException(
            status_code=403,
            detail=f"Role '{p['role']}' cannot perform '{body.action}'",
        )

    result: dict[str, Any] = {"action": body.action, "participant_id": p["id"]}

    if body.action == "acknowledge_version":
        if not body.model_version_id:
            conn.close()
            raise HTTPException(status_code=400, detail="model_version_id required")
        ack = conn.execute(
            """SELECT * FROM acknowledgments
               WHERE model_version_id = ? AND participant_id = ?""",
            (body.model_version_id, body.participant_id),
        ).fetchone()
        if not ack:
            conn.close()
            raise HTTPException(status_code=404, detail="No acknowledgment row")
        if ack["status"] == "acked":
            conn.close()
            raise HTTPException(status_code=409, detail="Already acknowledged")
        conn.execute(
            """UPDATE acknowledgments SET status = 'acked', acked_at = ?
               WHERE id = ?""",
            (utc_now(), ack["id"]),
        )
        append_ledger(
            conn,
            event_type="VERSION_ACKNOWLEDGED",
            actor_participant_id=body.participant_id,
            model_version_id=body.model_version_id,
            payload={"participant": p["name"], "note": body.note},
        )
        result["model_version_id"] = body.model_version_id

    elif body.action == "advance_lifecycle":
        if not body.subscription_id:
            conn.close()
            raise HTTPException(status_code=400, detail="subscription_id required")
        sub = row_to_dict(
            conn.execute(
                "SELECT * FROM subscriptions WHERE id = ?", (body.subscription_id,)
            ).fetchone()
        )
        if not sub:
            conn.close()
            raise HTTPException(status_code=404, detail="Subscription not found")
        if sub["status"] != "active":
            conn.close()
            raise HTTPException(status_code=409, detail="Subscription not active")
        idx = LIFECYCLE_STAGES.index(sub["lifecycle_stage"])
        if idx >= len(LIFECYCLE_STAGES) - 1:
            conn.close()
            raise HTTPException(status_code=409, detail="Already at final stage")
        new_stage = LIFECYCLE_STAGES[idx + 1]
        funded = sub["funded_amount"]
        if new_stage == "fund" and funded == 0:
            funded = sub["commitment_amount"] * 0.4
        conn.execute(
            """UPDATE subscriptions SET lifecycle_stage = ?, funded_amount = ?
               WHERE id = ?""",
            (new_stage, funded, sub["id"]),
        )
        if new_stage == "transfer":
            conn.execute(
                "UPDATE subscriptions SET status = 'completed' WHERE id = ?",
                (sub["id"],),
            )
        append_ledger(
            conn,
            event_type="LIFECYCLE_ADVANCED",
            actor_participant_id=body.participant_id,
            subscription_id=sub["id"],
            model_version_id=sub["model_version_id"],
            payload={"from": sub["lifecycle_stage"], "to": new_stage},
        )
        result["subscription_id"] = sub["id"]
        result["new_stage"] = new_stage

    elif body.action == "publish_version":
        if not body.model_version_id:
            conn.close()
            raise HTTPException(status_code=400, detail="model_version_id required")
        mv = row_to_dict(
            conn.execute(
                "SELECT * FROM model_versions WHERE id = ?", (body.model_version_id,)
            ).fetchone()
        )
        if not mv:
            conn.close()
            raise HTTPException(status_code=404, detail="Version not found")
        if mv["status"] != "draft":
            conn.close()
            raise HTTPException(status_code=409, detail="Only draft can be published")
        conn.execute(
            """UPDATE model_versions SET status = 'superseded'
               WHERE model_id = ? AND status = 'published'""",
            (mv["model_id"],),
        )
        conn.execute(
            """UPDATE model_versions SET status = 'published', published_at = ?
               WHERE id = ?""",
            (utc_now(), mv["id"]),
        )
        append_ledger(
            conn,
            event_type="MODEL_PUBLISHED",
            actor_participant_id=body.participant_id,
            model_version_id=mv["id"],
            payload={"version": mv["version_label"]},
        )
        result["model_version_id"] = mv["id"]

    elif body.action == "record_implementation":
        if not body.subscription_id or not body.model_version_id:
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="subscription_id and model_version_id required",
            )
        sub = row_to_dict(
            conn.execute(
                """SELECT s.*, i.name AS investor_name
                   FROM subscriptions s JOIN investors i ON i.id = s.investor_id
                   WHERE s.id = ?""",
                (body.subscription_id,),
            ).fetchone()
        )
        used = row_to_dict(
            conn.execute(
                "SELECT * FROM model_versions WHERE id = ?", (body.model_version_id,)
            ).fetchone()
        )
        if not sub or not used:
            conn.close()
            raise HTTPException(status_code=404, detail="Subscription or version not found")
        authoritative = row_to_dict(
            conn.execute(
                """SELECT * FROM model_versions
                   WHERE model_id = ? AND status = 'published'
                   ORDER BY effective_date DESC LIMIT 1""",
                (used["model_id"],),
            ).fetchone()
        )
        append_ledger(
            conn,
            event_type="IMPLEMENTATION_RECORDED",
            actor_participant_id=body.participant_id,
            subscription_id=sub["id"],
            model_version_id=used["id"],
            payload={
                "participant": p["name"],
                "investor": sub["investor_name"],
                "version": used["version_label"],
            },
        )
        if authoritative and authoritative["id"] != used["id"]:
            ex_id = new_id("ex")
            conn.execute(
                """INSERT INTO exceptions
                   (id, subscription_id, model_version_id, type, status, description, created_at)
                   VALUES (?, ?, ?, 'VERSION_MISMATCH', 'open', ?, ?)""",
                (
                    ex_id,
                    sub["id"],
                    authoritative["id"],
                    f"{p['name']} processed {sub['investor_name']} on "
                    f"{used['version_label']}; the authoritative record is "
                    f"{authoritative['version_label']}.",
                    utc_now(),
                ),
            )
            conn.execute(
                "UPDATE subscriptions SET status = 'exception' WHERE id = ?",
                (sub["id"],),
            )
            append_ledger(
                conn,
                event_type="EXCEPTION_RAISED",
                actor_participant_id=None,
                subscription_id=sub["id"],
                model_version_id=authoritative["id"],
                payload={
                    "exception_id": ex_id,
                    "type": "VERSION_MISMATCH",
                    "implemented": used["version_label"],
                    "authoritative": authoritative["version_label"],
                },
            )
            result["exception_id"] = ex_id

    elif body.action == "raise_exception":
        if not body.subscription_id:
            conn.close()
            raise HTTPException(status_code=400, detail="subscription_id required")
        sub = row_to_dict(
            conn.execute(
                "SELECT * FROM subscriptions WHERE id = ?", (body.subscription_id,)
            ).fetchone()
        )
        if not sub:
            conn.close()
            raise HTTPException(status_code=404, detail="Subscription not found")
        ex_id = new_id("ex")
        desc = body.note or "Exception reported through operations workflow"
        conn.execute(
            """INSERT INTO exceptions
               (id, subscription_id, model_version_id, type, status, description, created_at)
               VALUES (?, ?, ?, ?, 'open', ?, ?)""",
            (
                ex_id,
                sub["id"],
                sub["model_version_id"],
                "MANUAL",
                desc,
                utc_now(),
            ),
        )
        conn.execute(
            "UPDATE subscriptions SET status = 'exception' WHERE id = ?",
            (sub["id"],),
        )
        append_ledger(
            conn,
            event_type="EXCEPTION_RAISED",
            actor_participant_id=body.participant_id,
            subscription_id=sub["id"],
            model_version_id=sub["model_version_id"],
            payload={"exception_id": ex_id, "type": "MANUAL"},
        )
        result["exception_id"] = ex_id

    elif body.action == "resolve_exception":
        if not body.exception_id:
            conn.close()
            raise HTTPException(status_code=400, detail="exception_id required")
        ex = row_to_dict(
            conn.execute(
                "SELECT * FROM exceptions WHERE id = ?", (body.exception_id,)
            ).fetchone()
        )
        if not ex:
            conn.close()
            raise HTTPException(status_code=404, detail="Exception not found")
        if ex["status"] != "open":
            conn.close()
            raise HTTPException(status_code=409, detail="Exception not open")
        conn.execute(
            "UPDATE exceptions SET status = 'resolved' WHERE id = ?",
            (ex["id"],),
        )
        append_ledger(
            conn,
            event_type="EXCEPTION_RESOLVED",
            actor_participant_id=body.participant_id,
            subscription_id=ex["subscription_id"],
            model_version_id=ex["model_version_id"],
            payload={"exception_id": ex["id"], "type": ex["type"]},
        )
        result["exception_id"] = ex["id"]

    elif body.action == "reconcile":
        if not body.exception_id:
            conn.close()
            raise HTTPException(status_code=400, detail="exception_id required")
        ex = row_to_dict(
            conn.execute(
                "SELECT * FROM exceptions WHERE id = ?", (body.exception_id,)
            ).fetchone()
        )
        if not ex:
            conn.close()
            raise HTTPException(status_code=404, detail="Exception not found")
        if ex["subscription_id"]:
            conn.execute(
                """UPDATE subscriptions SET model_version_id = ?, status = 'active'
                   WHERE id = ?""",
                (ex["model_version_id"], ex["subscription_id"]),
            )
        append_ledger(
            conn,
            event_type="RECONCILED",
            actor_participant_id=body.participant_id,
            subscription_id=ex["subscription_id"],
            model_version_id=ex["model_version_id"],
            payload={
                "exception_id": ex["id"],
                "note": body.note or "Aligned to authoritative model version",
            },
        )
        result["exception_id"] = ex["id"]

    else:
        conn.close()
        raise HTTPException(status_code=400, detail="Unknown action")

    conn.commit()
    conn.close()
    return {"ok": True, "result": result}


SCENARIO_MODEL = "m_alt_growth"
SCENARIO_NEXT = "mv_v2"
SCENARIO_PRIOR = "mv_v1"
SCENARIO_SUB = "sub_lee"


def scenario_step(conn) -> int:
    nxt = conn.execute(
        "SELECT status FROM model_versions WHERE id = ?", (SCENARIO_NEXT,)
    ).fetchone()
    if nxt["status"] == "draft":
        return 1
    early = conn.execute(
        """SELECT COUNT(*) AS n FROM acknowledgments
           WHERE model_version_id = ? AND participant_id IN ('p_plat_a', 'p_cust')
             AND status = 'pending'""",
        (SCENARIO_NEXT,),
    ).fetchone()
    if early["n"]:
        return 2
    ex = conn.execute(
        "SELECT status FROM exceptions WHERE subscription_id = ? ORDER BY created_at DESC",
        (SCENARIO_SUB,),
    ).fetchone()
    if not ex:
        return 3
    sub = conn.execute(
        "SELECT model_version_id FROM subscriptions WHERE id = ?", (SCENARIO_SUB,)
    ).fetchone()
    if ex["status"] == "open" or sub["model_version_id"] != SCENARIO_NEXT:
        return 4
    return 5


@app.get("/api/scenario")
def scenario() -> dict[str, Any]:
    conn = connect()
    step = scenario_step(conn)
    model = dict(
        conn.execute("SELECT * FROM models WHERE id = ?", (SCENARIO_MODEL,)).fetchone()
    )
    versions = {}
    for key, vid in (("prior", SCENARIO_PRIOR), ("next", SCENARIO_NEXT)):
        v = dict(
            conn.execute("SELECT * FROM model_versions WHERE id = ?", (vid,)).fetchone()
        )
        v["payload"] = json.loads(v.pop("payload_json"))
        versions[key] = v
    calendar = {
        r["kind"]: r["due_at"]
        for r in conn.execute(
            "SELECT kind, due_at FROM calendar_items WHERE model_version_id = ?",
            (SCENARIO_NEXT,),
        ).fetchall()
    }
    acks = {
        r["participant_id"]: dict(r)
        for r in conn.execute(
            "SELECT participant_id, status, acked_at FROM acknowledgments WHERE model_version_id = ?",
            (SCENARIO_NEXT,),
        ).fetchall()
    }
    participants = [
        {**dict(r), "ack": acks.get(r["id"])}
        for r in conn.execute("SELECT * FROM participants").fetchall()
    ]
    sub = dict(
        conn.execute(
            """SELECT s.*, i.name AS investor_name, mv.version_label
               FROM subscriptions s
               JOIN investors i ON i.id = s.investor_id
               JOIN model_versions mv ON mv.id = s.model_version_id
               WHERE s.id = ?""",
            (SCENARIO_SUB,),
        ).fetchone()
    )
    ex = row_to_dict(
        conn.execute(
            "SELECT * FROM exceptions WHERE subscription_id = ? ORDER BY created_at DESC",
            (SCENARIO_SUB,),
        ).fetchone()
    )
    conn.close()
    return {
        "step": step,
        "model": model,
        "versions": versions,
        "calendar": calendar,
        "participants": participants,
        "subscription": sub,
        "exception": ex,
        "ledger": get_ledger(),
    }


SCENARIO_ACTIONS: dict[int, list[ActionRequest]] = {
    1: [
        ActionRequest(
            participant_id="p_strat", action="publish_version", model_version_id=SCENARIO_NEXT
        )
    ],
    2: [
        ActionRequest(
            participant_id=pid, action="acknowledge_version", model_version_id=SCENARIO_NEXT
        )
        for pid in ("p_plat_a", "p_cust")
    ],
    3: [
        ActionRequest(
            participant_id="p_plat_b",
            action="record_implementation",
            subscription_id=SCENARIO_SUB,
            model_version_id=SCENARIO_PRIOR,
        )
    ],
    4: [
        ActionRequest(
            participant_id="p_plat_b", action="acknowledge_version", model_version_id=SCENARIO_NEXT
        ),
        ActionRequest(participant_id="p_ctrl", action="resolve_exception"),
        ActionRequest(participant_id="p_ctrl", action="reconcile"),
    ],
}


@app.post("/api/scenario/advance")
def advance_scenario() -> dict[str, Any]:
    conn = connect()
    step = scenario_step(conn)
    ex = conn.execute(
        "SELECT id, status FROM exceptions WHERE subscription_id = ? ORDER BY created_at DESC",
        (SCENARIO_SUB,),
    ).fetchone()
    harbor = conn.execute(
        "SELECT status FROM acknowledgments WHERE model_version_id = ? AND participant_id = 'p_plat_b'",
        (SCENARIO_NEXT,),
    ).fetchone()
    conn.close()
    if step not in SCENARIO_ACTIONS:
        raise HTTPException(status_code=409, detail="Scenario already complete")
    for req in SCENARIO_ACTIONS[step]:
        if req.action == "acknowledge_version" and req.participant_id == "p_plat_b":
            if harbor["status"] == "acked":
                continue
        if req.action in ("resolve_exception", "reconcile"):
            if not ex or (req.action == "resolve_exception" and ex["status"] != "open"):
                continue
            req = req.model_copy(update={"exception_id": ex["id"]})
        perform_action(req)
    return scenario()


@app.post("/api/admin/reseed")
def reseed() -> dict[str, Any]:
    from seed import seed

    seed()
    return {"ok": True, "message": "Environment restored to initial snapshot"}


@app.get("/", response_model=None)
def serve_ui_root():
    index = WEB_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return JSONResponse(
        content={
            "product": "Midpoint Operations",
            "health": "/api/health",
            "documentation": "/docs",
        },
    )


_assets_dir = WEB_DIST / "assets"
if _assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

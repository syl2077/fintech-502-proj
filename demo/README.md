# Midpoint — local stack

Full stack: **React → FastAPI → SQLite**, with role-based workflow for Capture, Calendar, Rule Book, and Mirror Ledger.

## Prerequisites

- Python 3.11+
- Node.js 20+

## Quick start

**One command (recommended — port 8000, opens browser):**

```bash
chmod +x demo/scripts/start.sh
./demo/scripts/start.sh
```

Leave that terminal open. Stop the server with **Ctrl+C**.

If the page will not load, use **http://127.0.0.1:8000** (not port 5173 unless you started `npm run dev` in a second terminal with the API already running).

---

**Two terminals (dev with hot reload):**

Terminal 1 — API and database:

```bash
cd demo/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python seed.py          # optional; also runs on first startup if no DB
uvicorn main:app --reload --port 8000
```

Terminal 2 — frontend:

```bash
cd demo/web
npm install
npm run dev
```

**Open the UI** (pick one):

| Mode | URL |
|------|-----|
| Dev (hot reload) | http://localhost:5173 — backend must be on :8000 |
| Single port | `cd demo/web && npm run build`, then http://localhost:8000 |

Run `npm run build` before using port 8000 for the UI (otherwise only the API responds at `/`).

## Walkthrough

One scenario: NorthStar updates the ALT Growth sleeve from v1 to v2. Each step shows **Today** (fragmented) next to **With a DTCC shared record**. Click the green button or press **→** to advance.

1. **Capture** — NorthStar publishes v2 once; every firm receives the same version, weights, and effective date.
2. **Calendar** — Summit and Lakeview confirm; Harbor TAMP stays visibly pending.
3. **Rule Book** — Harbor processes the Lee Endowment subscription on its local v1; the shared record flags the conflict before v2 takes effect.
4. **Mirror Ledger** — Control resolves once; every party shows v2 with one event chain.
5. **So what** — side-by-side outcome table and where DTCC fits (standards, permissioning, secure routing, traceability).

Reset with **Restart scenario** in the header or `POST /api/admin/reseed`.

## API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/scenario` | Current step, participant status, investor, exception, ledger |
| POST | `/api/scenario/advance` | Run the next scenario step |
| POST | `/api/actions` | Execute a single workflow operation |
| GET | `/api/ledger` | Event history |

Actions: `publish_version`, `acknowledge_version`, `record_implementation` (flags `VERSION_MISMATCH` when the version used is not the authoritative one), `resolve_exception`, `reconcile`.

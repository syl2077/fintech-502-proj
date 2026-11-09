import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "midpoint.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"

LIFECYCLE_STAGES = [
    "onboard",
    "subscribe",
    "fund",
    "value",
    "distribute",
    "transfer",
]


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(force: bool = False) -> None:
    if force and DB_PATH.exists():
        DB_PATH.unlink()
    conn = connect()
    conn.executescript(SCHEMA_PATH.read_text())
    conn.commit()
    conn.close()


def row_to_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return dict(row)

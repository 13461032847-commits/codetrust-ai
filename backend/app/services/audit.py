import sqlite3
from datetime import UTC, datetime

from ..config import Settings
from ..models import ApprovalRecord, ApprovalRequest


class AuditRepository:
    def __init__(self, settings: Settings) -> None:
        self.database_path = settings.database_path
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialize(self) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS approvals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    task_id TEXT NOT NULL,
                    reviewer TEXT NOT NULL,
                    decision TEXT NOT NULL,
                    note TEXT NOT NULL,
                    checklist TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )

    def create(self, request: ApprovalRequest) -> ApprovalRecord:
        import json

        created_at = datetime.now(UTC)
        with self._connect() as connection:
            cursor = connection.execute(
                """
                INSERT INTO approvals (task_id, reviewer, decision, note, checklist, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    request.task_id,
                    request.reviewer,
                    request.decision,
                    request.note,
                    json.dumps(request.checklist, ensure_ascii=False),
                    created_at.isoformat(),
                ),
            )
        return ApprovalRecord(id=cursor.lastrowid or 0, created_at=created_at, **request.model_dump())

    def list_for_task(self, task_id: str) -> list[ApprovalRecord]:
        import json

        with self._connect() as connection:
            rows = connection.execute(
                "SELECT * FROM approvals WHERE task_id = ? ORDER BY created_at ASC",
                (task_id,),
            ).fetchall()
        return [
            ApprovalRecord(
                id=row["id"],
                task_id=row["task_id"],
                reviewer=row["reviewer"],
                decision=row["decision"],
                note=row["note"],
                checklist=json.loads(row["checklist"]),
                created_at=datetime.fromisoformat(row["created_at"]),
            )
            for row in rows
        ]

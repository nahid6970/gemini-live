"""Small SQLite store for local conversation history."""

import sqlite3
from datetime import datetime, timezone
from pathlib import Path


DATABASE_PATH = Path(__file__).parent / "data" / "chat_history.sqlite3"


def _connect():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _now():
    return datetime.now(timezone.utc).isoformat()


def initialize_database():
    with _connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                model TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                position INTEGER NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                text TEXT NOT NULL,
                UNIQUE (conversation_id, position)
            );

            CREATE INDEX IF NOT EXISTS idx_conversations_updated
                ON conversations(updated_at DESC);
            """
        )


def create_conversation(conversation_id, title, model):
    now = _now()
    clean_title = " ".join((title or "New conversation").split())[:80] or "New conversation"
    with _connect() as connection:
        connection.execute(
            "INSERT INTO conversations (id, title, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (conversation_id, clean_title, model, now, now),
        )
        row = connection.execute(
            "SELECT id, title, model, created_at, updated_at FROM conversations WHERE id = ?",
            (conversation_id,),
        ).fetchone()
        return dict(row)


def list_conversations():
    with _connect() as connection:
        rows = connection.execute(
            """
            SELECT c.id, c.title, c.model, c.created_at, c.updated_at,
                   COUNT(m.id) AS message_count
            FROM conversations c
            LEFT JOIN messages m ON m.conversation_id = c.id
            GROUP BY c.id
            ORDER BY c.updated_at DESC
            """
        ).fetchall()
        return [dict(row) for row in rows]


def get_conversation(conversation_id):
    with _connect() as connection:
        row = connection.execute(
            "SELECT id, title, model, created_at, updated_at FROM conversations WHERE id = ?",
            (conversation_id,),
        ).fetchone()
        if row is None:
            return None

        messages = connection.execute(
            "SELECT role, text FROM messages WHERE conversation_id = ? ORDER BY position",
            (conversation_id,),
        ).fetchall()
        return {**dict(row), "messages": [dict(message) for message in messages]}


def save_messages(conversation_id, messages, model=None):
    now = _now()
    first_user_message = next((message["text"].strip() for message in messages
                               if message["role"] == "user" and message["text"].strip()), "")
    with _connect() as connection:
        exists = connection.execute(
            "SELECT 1 FROM conversations WHERE id = ?", (conversation_id,)
        ).fetchone()
        if exists is None:
            return False

        if first_user_message:
            connection.execute(
                "UPDATE conversations SET title = ?, model = COALESCE(?, model), updated_at = ? WHERE id = ?",
                (" ".join(first_user_message.split())[:80], model, now, conversation_id),
            )
        else:
            connection.execute(
                "UPDATE conversations SET model = COALESCE(?, model), updated_at = ? WHERE id = ?",
                (model, now, conversation_id),
            )

        connection.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
        connection.executemany(
            "INSERT INTO messages (conversation_id, position, role, text) VALUES (?, ?, ?, ?)",
            [(conversation_id, position, message["role"], message["text"])
             for position, message in enumerate(messages)],
        )
        return True


def delete_conversation(conversation_id):
    with _connect() as connection:
        cursor = connection.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
        return cursor.rowcount > 0

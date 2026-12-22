"""Local courses and learner data."""
import json
import os
import re
import tempfile
from html import unescape
from pathlib import Path

from engine.pack import list_packs, load_pack


class App:
    """Where courses and learner data live, plus the session token the browser must send."""

    def __init__(self, courses_dir: Path, data_dir: Path, token: str):
        self.courses_dir, self.data_dir, self.token = Path(courses_dir), Path(data_dir), token

    def packs(self) -> dict:
        # Reloaded on every request so edits to a pack show up on refresh.
        return {load_pack(p)["id"]: p for p in list_packs(self.courses_dir)}

    def course(self, cid):
        """(course dict, pack folder) for a course id, or (None, None)."""
        pack = self.packs().get(cid)
        return (load_pack(pack), pack) if pack else (None, None)

    def file(self, cid, kind, item_id, ext) -> Path:
        """Where a learner file is saved; ids are checked against ID_RE before they get here."""
        return self.data_dir / cid / kind / f"{item_id}{ext}"

    def note_files(self, cid, nid):
        """(html, md) paths for a note. Rich-text notes are .html; older notes may still be .md."""
        notes_dir = self.data_dir / cid / "notes"
        return notes_dir / f"{nid}.html", notes_dir / f"{nid}.md"

    def list_notes(self, cid) -> list:
        """Every note as {id, modified, text}, newest first. An .html note wins over an .md of the same id."""
        notes_dir = self.data_dir / cid / "notes"
        if not notes_dir.is_dir():
            return []
        out = []
        for path in notes_dir.iterdir():
            if path.suffix == ".html" or (path.suffix == ".md" and not path.with_suffix(".html").exists()):
                raw = path.read_text()
                out.append({"id": path.stem, "modified": int(path.stat().st_mtime * 1000),
                            "text": plain_text(raw) if path.suffix == ".html" else raw})
        return sorted(out, key=lambda n: -n["modified"])

    def state(self, cid) -> dict:
        """The learner's progress for a course; a fresh state if none is saved yet."""
        path = self.data_dir / cid / "state.json"
        try:
            return json.loads(path.read_text())
        except (OSError, json.JSONDecodeError):
            return {"done": [], "checklist": {}, "links": {}, "last": ""}


def plain_text(html: str) -> str:
    """Note HTML -> plain text, one line per block. Used for titles, previews and search."""
    text = re.sub(r"<(br|/div|/p|/li|/h[1-6]|/pre)\b[^>]*>", "\n", html, flags=re.I)
    text = unescape(re.sub(r"<[^>]+>", "", text)).replace("\xa0", " ")
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())


def write_atomic(path: Path, text: str):
    """Write via a temp file and rename, so a crash mid-write never leaves a half-written file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)

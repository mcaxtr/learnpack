"""Load and validate course packs. A pack is a folder with course.json (see course.schema.json).

server.py serves packs through public_course (tests and solutions stripped), `server.py validate`
runs validate_pack, and webbuild bundles packs for the static web version.
"""
import copy
import json
import re
from pathlib import Path

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
FORMAT = 1  # the pack format this engine reads; bump on breaking changes
LANGUAGES = ("python", "javascript", "typescript")
# Interface features a pack can switch off with "features": {"timer": false}. There is no settings screen.
FEATURES = ("notes", "timer", "focusMode", "studyStats", "review", "browser")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
# Fields that may be written inline or as {"file": "path"} in course.json (mirrored in web/local.js).
TEXT_FIELDS = {"description", "summary", "body", "prompt", "starter", "tests", "solution", "brief", "question", "explanation"}


def practice_lang(course: dict, p: dict) -> str:
    """A practice item's language: its own, else the course's, else Python."""
    return p.get("language") or course.get("language") or "python"


class PackError(Exception):
    """A pack can't be loaded: bad JSON, a missing file, or a path that leaves the pack."""


def _read(pack_dir: Path, rel: str) -> str:
    # Pack files come from course authors, so a path like ../../secret must not escape the pack folder.
    path = (pack_dir / rel).resolve()
    if not path.is_relative_to(pack_dir.resolve()):
        raise PackError(f"file outside pack: {rel}")
    if not path.is_file():
        raise PackError(f"missing file: {rel}")
    return path.read_text(encoding="utf-8")


COVER_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml"}


def cover_files(course: dict, pack_dir: Path) -> dict:
    """theme.cover as {"light": Path, "dark": Path}. One image may be given for both; empty if none."""
    cover = (course.get("theme") or {}).get("cover")
    if not cover:
        return {}
    rels = cover if isinstance(cover, dict) else {"light": cover, "dark": cover}
    if set(rels) - {"light", "dark"} or not all(isinstance(r, str) for r in rels.values()):
        raise PackError('theme.cover must be an image path, or {"light": ..., "dark": ...}')
    out = {}
    for mode in ("light", "dark"):
        rel = rels.get(mode) or rels.get("light" if mode == "dark" else "dark")  # one mode given: use it for both
        path = (pack_dir / rel).resolve()
        if not path.is_relative_to(Path(pack_dir).resolve()):
            raise PackError(f"file outside pack: {rel}")
        if not path.is_file():
            raise PackError(f"missing file: {rel}")
        if path.suffix.lower() not in COVER_TYPES:
            raise PackError(f"{rel}: covers must be {', '.join(COVER_TYPES)}")
        out[mode] = path
    return out


def _resolve(node, pack_dir: Path):
    """Replace every {"file": ...} text field with the file's contents."""
    if isinstance(node, list):
        return [_resolve(x, pack_dir) for x in node]
    if isinstance(node, dict):
        if set(node) == {"include"}:  # {"include": "sections/x.json"} splits big courses into files
            try:
                return _resolve(json.loads(_read(pack_dir, node["include"])), pack_dir)
            except json.JSONDecodeError as e:
                raise PackError(f"{node['include']}: {e}") from e
        out = {}
        for k, v in node.items():
            if k in TEXT_FIELDS and isinstance(v, dict) and set(v) == {"file"}:
                out[k] = _read(pack_dir, v["file"])
            else:
                out[k] = _resolve(v, pack_dir)
        return out
    return node


def load_pack(pack_dir: Path) -> dict:
    """course.json with every include and {"file": ...} field resolved. Raises PackError."""
    pack_dir = Path(pack_dir)
    try:
        raw = json.loads((pack_dir / "course.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        raise PackError(f"course.json: {e}") from e
    return _resolve(raw, pack_dir)


def lessons(course: dict):
    """Yield (section, lesson) for every lesson, in course order."""
    for section in course.get("sections", []):
        for lesson in section.get("lessons", []):
            yield section, lesson


def practice_items(course: dict):
    """Yield every practice item (code or quiz) in course order."""
    for _, lesson in lessons(course):
        yield from lesson.get("practice", [])


def find_practice(course: dict, practice_id: str):
    """The practice item with this id, or None."""
    return next((p for p in practice_items(course) if p.get("id") == practice_id), None)


def validate_pack(pack_dir: Path) -> list[str]:
    """Every problem found in the pack, as readable messages. An empty list means the pack is valid."""
    try:
        course = load_pack(pack_dir)
    except PackError as e:
        return [str(e)]
    problems = []
    seen = set()  # ids must be unique across the whole course, since they name saved files and URLs

    def need(obj, where, *keys):
        for k in keys:
            if k not in obj:
                problems.append(f"{where}: missing '{k}'")

    def check_id(obj, where):
        item_id = obj.get("id")
        if not isinstance(item_id, str) or not ID_RE.match(item_id):
            problems.append(f"{where}: bad id {item_id!r} (use lowercase letters, digits, dashes)")
        elif item_id in seen:
            problems.append(f"{where}: duplicate id {item_id!r}")
        else:
            seen.add(item_id)

    need(course, "course", "id", "title", "sections")
    check_id(course, "course")
    if course.get("format", FORMAT) != FORMAT:
        problems.append(f"course: format {course.get('format')!r} isn't supported; this engine reads format {FORMAT}")
    if course.get("language", "python") not in LANGUAGES:
        problems.append(f"course: language must be one of {', '.join(LANGUAGES)}")
    for k, v in (course.get("features") or {}).items():
        if k not in FEATURES or not isinstance(v, bool):
            problems.append(f"course: features.{k} isn't a known feature ({', '.join(FEATURES)}) set to true/false")
    theme = course.get("theme") or {}
    if "accent" in theme and not COLOR_RE.match(str(theme["accent"])):
        problems.append("course: theme.accent must be a colour like #E4471B")
    if "css" in theme:
        try:
            _read(Path(pack_dir), theme["css"])
        except PackError as e:
            problems.append(f"course: theme.css: {e}")
    try:
        cover_files(course, Path(pack_dir))
    except PackError as e:
        problems.append(f"course: theme.cover: {e}")
    activities = course.get("interactives", {})
    if not isinstance(activities, dict):
        problems.append("course: interactives must be an object")
        activities = {}
    for name, activity in activities.items():
        if not ID_RE.fullmatch(name) or not isinstance(activity, dict) or not all(
            isinstance(activity.get(k), str) and activity[k].strip() for k in ("title", "body")
        ):
            problems.append(f"interactive {name}: expected a valid id, title and HTML body")
    for s in course.get("sections", []):
        sw = f"section {s.get('id')}"
        check_id(s, sw)
        need(s, sw, "title")
        if s.get("status", "ready") not in ("ready", "coming-soon"):
            problems.append(f"{sw}: status must be 'ready' or 'coming-soon'")
        for l in s.get("lessons", []):
            lw = f"lesson {l.get('id')}"
            check_id(l, lw)
            need(l, lw, "title", "body")
            if "interactive" in l and (not isinstance(l["interactive"], str) or l["interactive"] not in activities):
                problems.append(f"{lw}: unknown interactive {l['interactive']!r}")
            practice_ids = {p.get("id") for p in l.get("practice", [])}
            for v in l.get("videos", []):
                if not (v.get("youtube") or v.get("playlist")):
                    problems.append(f"{lw}: video needs 'youtube' or 'playlist'")
                clips = v.get("clips")
                if clips is None:
                    continue
                if not v.get("youtube"):
                    problems.append(f"{lw}: clips need a single 'youtube' video, not a playlist")
                if not isinstance(clips, list):
                    problems.append(f"{lw}: clips must be a list")
                    continue
                for i, clip in enumerate(clips, 1):
                    cw = f"{lw}: clip {i}"
                    start, end = clip.get("start"), clip.get("end")
                    if not clip.get("title"):
                        problems.append(f"{cw} needs a title")
                    # type() rather than isinstance(): True/False are ints too, and aren't valid times.
                    if not (type(start) is int and type(end) is int and 0 <= start < end):
                        problems.append(f"{cw} needs whole-second start and end, with start < end")
                    if "then" in clip and clip["then"] not in practice_ids:
                        problems.append(f"{cw}: 'then' points to {clip['then']!r}, which isn't a practice item in this lesson")
            for r in l.get("resources", []):
                if not str(r.get("url", "")).startswith(("http://", "https://")):
                    problems.append(f"{lw}: resource url must be http(s)")
            for p in l.get("practice", []):
                pw = f"practice {p.get('id')}"
                check_id(p, pw)
                if p.get("type") == "code":
                    need(p, pw, "title", "prompt", "starter", "tests", "solution")
                    if practice_lang(course, p) not in LANGUAGES:
                        problems.append(f"{pw}: language must be one of {', '.join(LANGUAGES)}")
                elif p.get("type") == "quiz":
                    need(p, pw, "question", "options", "answer")
                    if not (isinstance(p.get("answer"), int) and 0 <= p["answer"] < len(p.get("options", []))):
                        problems.append(f"{pw}: answer must be an index into options")
                else:
                    problems.append(f"{pw}: type must be 'code' or 'quiz'")
        if "project" in s:
            project = s["project"]
            need(project, f"project in {sw}", "title", "brief")
            if not isinstance(project.get("checklist", []), list):
                problems.append(f"project in {sw}: checklist must be a list")
    return problems


def public_course(course: dict) -> dict:
    """What the browser may see: no hidden tests or reference solutions."""
    pub = copy.deepcopy(course)
    for p in practice_items(pub):
        if p.get("type") == "code":
            p.pop("tests", None)
            p.pop("solution", None)
    return pub


def list_packs(courses_dir: Path) -> list[Path]:
    """Pack folders in courses_dir, skipping ones starting with _ (like _template)."""
    return sorted(p for p in Path(courses_dir).iterdir()
                  if p.is_dir() and not p.name.startswith("_") and (p / "course.json").is_file())

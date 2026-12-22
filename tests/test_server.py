"""End-to-end tests for server.py: a real server on a free port, serving a copy of courses/_template."""
import json
import shutil
import threading
import time
from io import BytesIO
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from engine import tutor
from server import serve

ROOT = Path(__file__).resolve().parent.parent
TOKEN = "t0k"


@pytest.fixture
def base(tmp_path):
    courses = tmp_path / "courses"
    shutil.copytree(ROOT / "courses" / "_template", courses / "demo")
    httpd, _ = serve(0, courses, tmp_path / "data", TOKEN)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{port}"
    httpd.shutdown()


def req(url, method="GET", data=None, token=TOKEN, host=None):
    r = urllib.request.Request(url, method=method, data=data)
    if token:
        r.add_header("X-Learn-Token", token)
    if host:
        r.add_header("Host", host)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def test_missing_token_403(base):
    assert req(base + "/api/courses", token=None)[0] == 403


def test_bad_host_403(base):
    assert req(base + "/api/courses", host="evil.com")[0] == 403


def test_state_roundtrip(base):
    s = {"done": ["first-lesson"], "checklist": {}, "links": {}, "last": "first-lesson"}
    assert req(base + "/api/courses/my-course/state", "PUT", json.dumps(s).encode())[0] == 200
    assert json.loads(req(base + "/api/courses/my-course/state")[1]) == s


def test_notes_roundtrip(base):
    req(base + "/api/courses/my-course/notes/first-lesson", "PUT", "my *note*".encode())
    assert req(base + "/api/courses/my-course/notes/first-lesson")[1] == "my *note*"


def test_code_defaults_to_starter(base):
    assert req(base + "/api/courses/my-course/code/add-two")[1].startswith("def add(a, b):")


def test_traversal_id_404(base):
    assert req(base + "/api/courses/my-course/notes/..%2F..%2Fetc")[0] == 404


def test_course_has_no_solutions(base):
    body = req(base + "/api/courses/my-course")[1]
    assert "return a + b" not in body and "test_small" not in body


def test_run_check(base):
    payload = json.dumps({"practice": "add-two", "code": "def add(a, b):\n    return a + b\n", "mode": "check"})
    r = json.loads(req(base + "/api/courses/my-course/run", "POST", payload.encode())[1])
    assert all(t["passed"] for t in r["results"]) and len(r["results"]) == 2


def test_notes_list_empty_and_delete(base):
    url = base + "/api/courses/my-course/notes"
    req(url + "/first-lesson", "PUT", b"<div>My title</div><div>second &amp; line</div>")
    notes = json.loads(req(url)[1])
    assert [(n["id"], n["text"]) for n in notes] == [("first-lesson", "My title\nsecond & line")]
    req(url + "/first-lesson", "PUT", b"<div><br></div>")  # emptied -> removed
    assert json.loads(req(url)[1]) == []
    req(url + "/note-x1", "PUT", b"<div>Free note</div>")
    assert req(url + "/note-x1", "DELETE")[0] == 200
    assert json.loads(req(url)[1]) == [] and req(url + "/note-x1")[1] == ""


def test_browse_rejects_local_and_needs_token(base):
    assert req(base + "/api/browse?url=http%3A%2F%2F127.0.0.1%2F")[0] == 400
    assert "network" in req(base + "/api/browse?url=http%3A%2F%2Flocalhost%2F")[1]
    assert req(base + "/api/browse?url=https%3A%2F%2Fexample.com", token=None)[0] == 403


@pytest.fixture
def tutor_env(monkeypatch):
    settings = {}
    monkeypatch.setattr("engine.tutor.project_env", lambda: settings)
    return settings


def test_lesson_tutor(base, monkeypatch, tutor_env):

    url = base + "/api/courses/my-course/tutor/first-lesson"
    requests = []

    def claude(request, timeout):
        assert request.full_url == "https://api.anthropic.com/v1/messages"
        assert request.get_header("X-api-key") == "test-key"
        requests.append(json.loads(request.data))
        assert requests[-1]["stream"]
        return events({"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Try an example."}},
                      {"type": "message_delta", "delta": {"stop_reason": "end_turn"}},
                      {"type": "message_stop"})

    tutor_env["ANTHROPIC_API_KEY"] = "test-key"
    monkeypatch.setattr("engine.tutor.urlopen", claude)
    first = b'{"question":"How do I add?", "turns":0}'
    assert req(url, "POST", first, token=None)[0] == 403
    assert req(url.replace("first-lesson", "missing"), "POST", first)[0] == 404
    assert req(url, "POST", b'{"question":"  ","turns":0}')[0] == 400
    assert req(url, "POST", first)[0] == 200
    assert req(url, "POST", first)[0] == 409
    assert req(url, "POST", b'{"question":"Why?", "turns":1}')[0] == 200
    assert len(requests) == 2
    messages = requests[-1]["messages"]
    context = messages[0]["content"]
    assert "Lessons are **Markdown**" in context and "Write `add(a, b)`" in context
    assert "Which file describes a course?" in context
    assert "test_small" not in context and "return a + b" not in context
    assert messages[1:] == [{"role": "assistant", "content": "Try an example."},
                            {"role": "user", "content": "Why?"}]
    assert [turn["question"] for turn in json.loads(req(url)[1])] == ["How do I add?", "Why?"]


def test_tutor_failure_preserves_history(base, monkeypatch, tutor_env):
    url = base + "/api/courses/my-course/tutor/first-lesson"
    question = b'{"question":"Help?", "turns":0}'
    assert req(url, "POST", question)[0] == 503

    def offline(request, timeout):
        raise TimeoutError("private details")

    tutor_env["ANTHROPIC_API_KEY"] = "test-key"
    monkeypatch.setattr("engine.tutor.urlopen", offline)
    status, body = req(url, "POST", question)
    assert status == 502 and "private details" not in body
    assert json.loads(req(url)[1]) == []


@pytest.mark.parametrize("explicit", [False, True])
def test_openai_tutor(base, monkeypatch, tutor_env, explicit):
    url = base + "/api/courses/my-course/tutor/first-lesson"
    tutor_env["OPENAI_API_KEY"] = "openai-test-key"
    if explicit:
        tutor_env.update(ANTHROPIC_API_KEY="other", LEARNPACK_TUTOR_PROVIDER="openai",
                         LEARNPACK_TUTOR_MODEL="custom-model")

    def respond(request, timeout):
        assert request.full_url == "https://api.openai.com/v1/responses"
        assert request.get_header("Authorization") == "Bearer openai-test-key"
        payload = json.loads(request.data)
        assert payload["model"] == ("custom-model" if explicit else "gpt-4.1-mini")
        assert payload["store"] is False
        assert "Lessons are **Markdown**" in payload["input"][0]["content"]
        assert payload["stream"]
        return events({"type": "response.created"}, {"type": "response.output_text.delta", "delta": "Try "},
                      {"type": "response.output_text.delta", "delta": "a list."}, {"type": "response.completed"})

    monkeypatch.setattr("engine.tutor.urlopen", respond)
    before = int(time.time() * 1000)
    status, body = req(url, "POST", b'{"question":"Example?", "turns":0}')
    assert status == 200
    turn, = json.loads(body)
    assert before <= turn.pop("repliedAt") <= int(time.time() * 1000)
    assert turn == {"question": "Example?", "answer": "Try a list."}
    assert req(url)[1] == body


@pytest.mark.parametrize(("provider", "partial", "ending"), [
    ("OPENAI", {"type": "response.output_text.delta", "delta": "Partial"}, [{"type": "response.incomplete"}]),
    ("OPENAI", {"type": "response.output_text.delta", "delta": "Partial"}, []),
    ("ANTHROPIC", {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Partial"}},
     [{"type": "message_delta", "delta": {"stop_reason": "max_tokens"}}, {"type": "message_stop"}]),
])
def test_incomplete_reply_is_not_saved(base, monkeypatch, tutor_env, provider, partial, ending):
    url = base + "/api/courses/my-course/tutor/first-lesson"
    tutor_env[provider + "_API_KEY"] = "test-key"
    monkeypatch.setattr(tutor, "urlopen", lambda *a, **kw: events(partial, *ending))
    assert req(url, "POST", b'{"question":"Example?", "turns":0}')[0] == 502
    assert json.loads(req(url)[1]) == []


def events(*items):
    return BytesIO(b"".join(b"data: " + json.dumps(item).encode() + b"\n\n" for item in items))


@pytest.mark.parametrize("complete", [True, False])
def test_streaming_tutor(base, monkeypatch, tutor_env, complete):
    url = base + "/api/courses/my-course/tutor/first-lesson"
    tutor_env["OPENAI_API_KEY"] = "test-key"
    resume = threading.Event()

    def chunks(*_):
        yield "First "
        assert resume.wait(5), "The client must see the first chunk before generation ends"
        yield "part."
        if not complete:
            raise ValueError("private provider error")

    monkeypatch.setitem(tutor.PROVIDERS, "openai", chunks)
    request = urllib.request.Request(url, data=b'{"question":"Explain", "turns":0}',
                                     headers={"X-Learn-Token": TOKEN, "Accept": "text/event-stream"})
    with urllib.request.urlopen(request, timeout=4) as response:
        try:
            assert response.headers.get_content_type() == "text/event-stream"
            assert json.loads(response.readline().removeprefix(b"data: ")) == {"delta": "First "}
        finally:
            resume.set()
        rest = [json.loads(line[6:]) for line in response if line.startswith(b"data: ")]
    assert rest[0] == {"delta": "part."}
    saved = json.loads(req(url)[1])
    if complete:
        assert saved == [rest[1]["turn"]]
        assert saved[0]["answer"] == "First part."
    else:
        assert "error" in rest[1] and "private" not in rest[1]["error"]
        assert saved == []

"""Deliver incremental tutor replies to chat and JSON to other API clients."""
import json

from engine.tutor import tutor_request


def serve_tutor(handler, course, lesson_id, path):
    body = handler.body() if handler.command == "POST" else None
    stream = body is not None and handler.headers.get("Accept") == "text/event-stream"
    started = False

    def emit(event):
        nonlocal started
        if not started:
            handler.send_response(200)
            handler.send_header("Content-Type", "text/event-stream; charset=utf-8")
            handler.send_header("Cache-Control", "no-store, no-transform")
            handler.send_header("Connection", "close")
            handler.end_headers()
            handler.close_connection = True
            started = True
        handler.wfile.write(b"data: " + json.dumps(event).encode() + b"\n\n")
        handler.wfile.flush()

    def send_delta(text):
        emit({"delta": text})

    try:
        status, result = tutor_request(course, lesson_id, path, body, send_delta if stream else None)
        if started:
            emit({"turn": result[-1]} if status == 200 else result)
        else:
            handler.send(status, result)
    except ConnectionError:
        handler.close_connection = True

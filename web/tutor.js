import { renderDiagrams } from "./tutor-diagrams.js";

// The local server sends one JSON object per SSE data line. Network chunks
// can split a line or contain several events. Only a saved turn completes it.
async function readReply(body, onDelta) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error("Reply interrupted. Reopen the tutor to check chat history.");
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const event = JSON.parse(line.slice(5));
        if (event.error) throw new Error(event.error);
        if (event.turn) return event.turn;
        if (typeof event.delta === "string") onDelta(event.delta);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// Each panel owns its request and draft, even if the learner changes lessons mid-reply.
export function openTutor(panel, load, ask, markdown) {
  if (!panel.querySelector("form")) {
    panel.insertAdjacentHTML("beforeend", `
      <div class="panel-resize" role="separator" aria-orientation="vertical" aria-label="Resize tutor chat"
        tabindex="0" title="Drag or use the arrow keys to resize"></div>
      <div class="tutor-chat">
        <div class="tutor-log" role="log" aria-label="Lesson chat"></div>
        <div class="tutor-start" hidden>
          <h3>Where would you like to start?</h3>
          <button type="button">Explain the main idea in simple terms</button>
          <button type="button">Walk me through an example</button>
          <button type="button">Show me how it works with a diagram</button>
          <button type="button">Quiz me on this lesson</button>
        </div>
        <form>
          <div role="status"></div>
          <div class="tutor-compose">
            <textarea rows="1" maxlength="4000" required aria-label="Question for the tutor"
              placeholder="Ask about this lesson…"></textarea>
            <button class="btn" type="submit" aria-label="Send" title="Send (Enter)">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 20V4m-7 7 7-7 7 7"/>
              </svg>
            </button>
          </div>
        </form>
      </div>`);
    enablePanelResize(panel, "tutorWidth");
    panel.querySelector(".tutor-log").addEventListener("themechange", event => renderDiagrams(event.target));
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.stopPropagation();
        panel.open = false;
        panel.querySelector("summary").focus({ preventScroll: true });
      }
    });
  }
  const form = panel.querySelector("form");
  const input = form.querySelector("textarea");
  const button = form.querySelector("button");
  const status = form.querySelector("[role=status]");
  const log = panel.querySelector(".tutor-log");
  const start = panel.querySelector(".tutor-start");
  input.focus({ preventScroll: true });
  if (form.matches("[aria-busy=true]")) return;

  // Keep example HTML visible and avoid loading remote images from chat messages.
  const renderer = new marked.Renderer();
  renderer.html = esc;
  renderer.image = (url, title, alt) => esc(alt);
  const format = text => markdown(text, { renderer, breaks: true });

  function message(kind, text, repliedAt) {
    const item = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = kind === "question" ? "You" : "Tutor";
    if (Number.isFinite(repliedAt)) {
      const date = new Date(repliedAt);
      const time = document.createElement("time");
      time.dateTime = date.toISOString();
      time.title = fmtLong(repliedAt);
      time.textContent = fmtTime(date);
      label.append(" ", time);
    }
    item.className = kind;
    const content = document.createElement("div");
    content.className = "prose";
    content.innerHTML = format(text);
    item.append(label, content);
    return item;
  }

  let turnCount;
  async function loadHistory() {
    const turns = await load();
    turnCount = turns.length;
    start.hidden = turnCount > 0;
    log.replaceChildren(...turns.flatMap(turn => [
      message("question", turn.question), message("answer", turn.answer, turn.repliedAt),
    ]));
    renderDiagrams(log);
    if (log.lastElementChild) {
      log.scrollTop = log.lastElementChild.offsetTop - log.firstElementChild.offsetTop;
    }
  }

  async function send(question) {
    const draft = input.value;
    const sent = message("question", question);
    const reply = message("answer", "Thinking…");
    reply.classList.add("pending");
    input.value = "";
    start.hidden = true;
    log.append(sent, reply);
    log.scrollTop = log.scrollHeight;

    // Keep following the reply unless the learner has scrolled up to read.
    function updateReply(paint) {
      const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 24;
      paint();
      if (follow) log.scrollTop = log.scrollHeight;
    }

    let text = "";
    let frame;
    function showDelta(delta) {
      text += delta;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        updateReply(() => { reply.querySelector(".prose").innerHTML = format(text); });
      });
    }

    let turn;
    try {
      turn = await ask({ question, turns: turnCount }, body => readReply(body, showDelta));
    } catch (error) {
      sent.remove();
      reply.remove();
      input.value = draft;
      start.hidden = turnCount > 0;
      throw error;
    } finally {
      cancelAnimationFrame(frame);
    }
    turnCount++;
    const answer = message("answer", turn.answer, turn.repliedAt);
    updateReply(() => reply.replaceWith(answer));
    renderDiagrams(answer);
  }

  async function update(question) {
    form.setAttribute("aria-busy", "true");
    button.disabled = true;
    input.readOnly = true;
    status.textContent = question ? "" : "Loading chat…";
    try {
      if (question) await send(question);
      else await loadHistory();
      status.textContent = "";
      button.disabled = false;
    } catch (error) {
      status.textContent = error.message;
      button.disabled = !question;
    } finally {
      form.removeAttribute("aria-busy");
      input.readOnly = false;
      if (panel.open && form.contains(document.activeElement)) input.focus({ preventScroll: true });
    }
  }

  start.onclick = (event) => {
    const suggestion = event.target.closest("button");
    if (!suggestion || input.readOnly) return;
    const separator = input.value.trim() ? "\n" : "";
    input.setRangeText(separator + suggestion.textContent, input.value.length, input.value.length, "end");
    input.focus({ preventScroll: true });
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!button.disabled) form.requestSubmit();
    }
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (question && !button.disabled) update(question);
  };
  update();
}

// Each panel owns its request and draft, even if the learner changes lessons mid-reply.
export function openTutor(panel, load, ask) {
  if (!panel.querySelector("form")) {
    panel.insertAdjacentHTML("beforeend", `
      <div class="tutor-chat">
        <div class="tutor-log" role="log" aria-label="Lesson chat"></div>
        <form>
          <div role="status"></div>
          <div class="tutor-compose">
            <textarea rows="2" maxlength="4000" required aria-label="Question for the tutor"
              placeholder="Ask about this lesson…"></textarea>
            <button class="btn small" type="submit">Send</button>
          </div>
          <small>Your provider receives lesson content and recent chat. API charges apply.</small>
        </form>
      </div>`);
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
  input.focus({ preventScroll: true });
  if (form.matches("[aria-busy=true]")) return;

  function message(kind, text) {
    const item = document.createElement("p");
    const label = document.createElement("strong");
    label.textContent = kind === "question" ? "You" : "Tutor";
    item.className = kind;
    item.append(label, text);
    return item;
  }

  let turnCount;
  async function update(question) {
    form.setAttribute("aria-busy", "true");
    button.disabled = true;
    input.readOnly = true;
    status.textContent = question ? "Waiting for a reply…" : "Loading chat…";
    try {
      const turns = question ? await ask({ question, turns: turnCount }) : await load();
      turnCount = turns.length;
      log.replaceChildren(...turns.flatMap((turn) => [
        message("question", turn.question), message("answer", turn.answer),
      ]));
      log.scrollTop = log.scrollHeight;
      if (question) {
        input.value = "";
        if (panel.open && panel.contains(document.activeElement)) input.focus({ preventScroll: true });
      }
      status.textContent = "";
      button.disabled = false;
    } catch (error) {
      status.textContent = error.message;
      button.disabled = !question;
    } finally {
      form.removeAttribute("aria-busy");
      input.readOnly = false;
    }
  }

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

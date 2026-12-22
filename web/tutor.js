// Each panel owns its request and draft, even if the learner changes lessons mid-reply.
export function openTutor(panel, load, ask) {
  if (!panel.querySelector("form")) {
    panel.insertAdjacentHTML("beforeend", `
      <p class="meta">Your configured provider receives the lesson text, practice prompts, your question and recent chat. API charges apply.</p>
      <div class="tutor-log" role="log" aria-label="Lesson chat"></div>
      <form>
        <textarea rows="3" maxlength="4000" required aria-label="Question for the tutor"
          placeholder="What would you like to understand?"></textarea>
        <div class="tutor-actions">
          <span role="status"></span>
          <button class="btn small" type="submit">Ask tutor</button>
        </div>
      </form>`);
  }
  const form = panel.querySelector("form");
  const input = form.querySelector("textarea");
  const button = form.querySelector("button");
  const status = form.querySelector("[role=status]");
  const log = panel.querySelector(".tutor-log");
  if (form.matches("[aria-busy=true]")) return;

  function message(author, text) {
    const item = document.createElement("p");
    const label = document.createElement("strong");
    label.textContent = author;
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
        message("You", turn.question), message("Tutor", turn.answer),
      ]));
      log.scrollTop = log.scrollHeight;
      if (question) input.value = "";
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

  form.onsubmit = (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (question && !button.disabled) update(question);
  };
  update();
}

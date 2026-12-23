// Pack scripts run only on explicit launch, in a document with its own opaque origin.
// No messages, API token, learner state or other course content cross into the frame.
function mountInteractive(host, course, lesson, step) {
  const activity = Object.hasOwn(course.interactives ?? {}, lesson.interactive)
    ? course.interactives[lesson.interactive] : null;
  if (typeof activity?.body !== "string" || !activity.body.trim() || typeof activity.title !== "string") {
    host.textContent = "This interactive is missing from the course pack.";
    return;
  }
  const label = document.createElement("div");
  label.className = "step-label";
  label.textContent = `Step ${step} · Explore`;
  const bar = document.createElement("div");
  bar.className = "activity-tools";
  const title = document.createElement("h2");
  title.textContent = activity.title;
  const launch = document.createElement("button");
  launch.className = "btn";
  launch.textContent = "Open simulator";
  bar.append(title, launch);
  host.append(label, bar);

  launch.onclick = () => {
    const frame = document.createElement("iframe");
    frame.title = activity.title;
    frame.className = "activity-frame";
    frame.sandbox = "allow-scripts";
    frame.referrerPolicy = "no-referrer";
    const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
    frame.srcdoc = `<!doctype html><html data-lesson="${esc(lesson.id)}"><head>
      <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta name="referrer" content="no-referrer"></head><body>${activity.body}</body></html>`;
    host.append(frame);
    const close = document.createElement("button");
    close.className = "btn ghost small";
    close.textContent = "Close";
    close.onclick = () => {
      frame.remove();
      bar.replaceChildren(title, launch);
      launch.focus();
    };
    launch.replaceWith(close);
    if (document.fullscreenEnabled) {
      const expand = document.createElement("button");
      expand.className = close.className;
      expand.textContent = "Expand";
      expand.onclick = () => frame.requestFullscreen().catch(() => toastError("Fullscreen is unavailable."));
      close.before(expand);
    }
    frame.focus({ preventScroll: true });
    host.scrollIntoView({ block: "start" });
  };
}

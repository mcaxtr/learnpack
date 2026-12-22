// The renderer runs without access to the app's origin. Treat its output as
// untrusted even when downloaded and opened as a standalone SVG document.
function diagramURL(svg, surface) {
  const clean = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["a", "image", "foreignObject", "animate", "set", "script"],
    RETURN_DOM_FRAGMENT: true,
  });
  const root = clean.firstElementChild;
  if (root?.localName !== "svg" || !root.hasAttribute("viewBox")) return;
  root.style.backgroundColor = surface;
  for (const node of root.querySelectorAll("[href], [*|href]")) {
    for (const attr of [...node.attributes]) {
      if (attr.localName === "href" && !attr.value.startsWith("#")) node.removeAttributeNode(attr);
    }
  }
  const xml = new XMLSerializer().serializeToString(root);
  if (/@import|url\(\s*["']?[^#\s"']/i.test(xml)) return;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
}

function diagramView() {
  const view = document.createElement("div");
  view.className = "diagram";
  view.innerHTML = `
    <div class="diagram-tools">
      <button type="button" aria-label="Zoom out" title="Zoom out">−</button>
      <button class="diagram-reset" type="button" aria-label="Reset zoom" title="Reset zoom">100%</button>
      <button type="button" aria-label="Zoom in" title="Zoom in">+</button>
      <button type="button" aria-label="Fullscreen" title="Fullscreen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path class="expand" d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/><path class="close" d="M5 5l14 14M19 5 5 19"/></svg>
      </button>
      <a download="diagram.svg" aria-label="Download SVG" title="Download SVG">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
      </a>
    </div>
    <div class="diagram-scroll">
      <button type="button" class="diagram-preview" aria-label="Enlarge diagram">
        <img alt="Tutor diagram">
      </button>
    </div>`;
  const preview = view.querySelector(".diagram-preview");
  const [minus, reset, plus, expand] = view.querySelectorAll(".diagram-tools button");
  let zoom = 100;
  function scale(value) {
    zoom = value;
    preview.style.setProperty("--zoom", zoom / 100);
    preview.style.width = reset.textContent = zoom + "%";
    minus.disabled = zoom <= 50;
    plus.disabled = zoom >= 400;
  }
  minus.onclick = () => scale(zoom - 25);
  plus.onclick = () => scale(zoom + 25);
  reset.onclick = () => scale(100);
  const dialog = document.createElement("dialog");
  dialog.className = "diagram-full";
  dialog.setAttribute("aria-label", "Tutor diagram");
  dialog.onkeydown = (event) => event.stopPropagation();
  dialog.onclose = () => {
    dialog.replaceWith(view);
    preview.ariaLabel = "Enlarge diagram";
    expand.ariaLabel = expand.title = "Fullscreen";
    expand.focus({ preventScroll: true });
  };
  preview.onclick = expand.onclick = () => {
    if (dialog.open) return dialog.close();
    view.replaceWith(dialog);
    dialog.append(view);
    preview.ariaLabel = "Exit fullscreen";
    expand.ariaLabel = expand.title = "Close";
    dialog.showModal();
    expand.focus();
  };
  return view;
}

export function renderDiagrams(log) {
  log.querySelector(".diagram-renderer")?.remove();
  const blocks = [...log.querySelectorAll(".answer:not(.pending) pre > code.language-mermaid")];
  if (!blocks.length) return;
  const style = getComputedStyle(log);
  const color = name => style.getPropertyValue("--" + name).trim();
  const palette = {
    dark: style.colorScheme === "dark",
    surface: color("surface"), ink: color("ink"), muted: color("muted"),
  };
  const frame = document.createElement("iframe");
  frame.sandbox = "allow-scripts";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.className = "diagram-renderer";
  const { port1, port2 } = new MessageChannel();
  const timer = setTimeout(dispose, 30000);
  function dispose() {
    clearTimeout(timer);
    port1.close();
    frame.remove();
  }
  port1.onmessage = ({ data }) => {
    if (data.done || !frame.isConnected) return dispose();
    const code = blocks[data.index];
    if (!code?.isConnected) return;
    const url = diagramURL(data.svg, palette.surface);
    if (!url) return;
    const pre = code.parentElement;
    let view = pre.closest(".diagram-block")?.querySelector(".diagram");
    if (!view) {
      view = diagramView();
      const source = document.createElement("details");
      source.className = "diagram-source";
      source.innerHTML = "<summary>Diagram source</summary>";
      const block = document.createElement("div");
      block.className = "diagram-block";
      pre.replaceWith(block);
      block.append(view, source);
      source.append(pre);
    }
    view.querySelector("img").src = url;
    view.querySelector("a").href = url;
  };
  frame.onload = () => {
    if (!frame.isConnected) return dispose();
    const payload = { ...palette, blocks: blocks.map(code => code.textContent) };
    frame.contentWindow.postMessage(payload, "*", [port2]);
  };
  frame.src = "tutor-renderer.html";
  log.append(frame);
}

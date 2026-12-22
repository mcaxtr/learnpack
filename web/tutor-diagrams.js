// The renderer runs without access to the app's origin. Treat its output as
// untrusted even when downloaded and opened as a standalone SVG document.
function diagramURL(svg) {
  const clean = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["a", "image", "foreignObject", "animate", "set", "script"],
    RETURN_DOM_FRAGMENT: true,
  });
  const root = clean.firstElementChild;
  if (root?.localName !== "svg" || !root.hasAttribute("viewBox")) return;
  for (const node of root.querySelectorAll("[href], [*|href]")) {
    for (const attr of [...node.attributes]) {
      if (attr.localName === "href" && !attr.value.startsWith("#")) node.removeAttributeNode(attr);
    }
  }
  const xml = new XMLSerializer().serializeToString(root);
  if (/@import|url\(\s*["']?[^#\s"']/i.test(xml)) return;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
}

function diagramView(url) {
  const view = document.createElement("div");
  view.className = "diagram";
  view.innerHTML = `
    <div class="diagram-tools">
      <button type="button" aria-label="Zoom out">−</button>
      <button type="button" aria-label="Reset zoom">100%</button>
      <button type="button" aria-label="Zoom in">+</button>
      <button type="button">Fullscreen</button>
      <a download="diagram.svg" aria-label="Download SVG">↓ SVG</a>
    </div>
    <div class="diagram-scroll"><img alt="Tutor diagram"></div>`;
  const img = view.querySelector("img");
  img.src = url;
  view.querySelector("a").href = url;
  const [minus, reset, plus, expand] = view.querySelectorAll("button");
  let zoom = 100;
  function scale(value) {
    zoom = value;
    img.style.setProperty("--zoom", zoom / 100);
    img.style.width = reset.textContent = zoom + "%";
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
    expand.textContent = "Fullscreen";
    expand.focus({ preventScroll: true });
  };
  expand.onclick = () => {
    if (dialog.open) return dialog.close();
    view.replaceWith(dialog);
    dialog.append(view);
    expand.textContent = "Close";
    dialog.showModal();
    expand.focus();
  };
  return view;
}

export function renderDiagrams(log) {
  const blocks = [...log.querySelectorAll(".answer pre > code.language-mermaid")];
  if (!blocks.length) return;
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
    if (data.done || !log.isConnected) return dispose();
    const code = blocks[data.index];
    if (!code?.isConnected) return;
    const url = diagramURL(data.svg);
    if (!url) return;
    const source = document.createElement("details");
    source.innerHTML = "<summary>Diagram source</summary>";
    const pre = code.parentElement;
    pre.replaceWith(diagramView(url), source);
    source.append(pre);
  };
  frame.onload = () => {
    if (frame.isConnected) frame.contentWindow.postMessage(blocks.map(code => code.textContent), "*", [port2]);
  };
  frame.src = "tutor-renderer.html";
  log.append(frame);
}

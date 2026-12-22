const assert = require("node:assert/strict");
const fs = require("node:fs/promises");

const reply = [
  "Try <b>one example</b>.", "", "**Steps**", "", "- Use `next()`.", "",
  "```python", "print(1)", "```", "",
  "```mermaid", "flowchart LR", "  A[Start] --> B[Finish]", "```", "",
  "```mermaid", "invalid!", "```",
].join("\n");

// Pause the provider until the browser has displayed the first part of the reply.
const provider = [
  "def reply(*args):",
  `    first, rest = ${JSON.stringify(reply)}.split('\\n', 1)`,
  "    yield first",
  "    input()",
  "    yield '\\n' + rest",
  "patch.dict('engine.tutor.PROVIDERS', openai=reply).start()",
];

async function checkStreaming(page, input, resume) {
  await input.press("Enter");
  const log = page.getByRole("log");
  await log.getByText("Try <b>one example</b>.").waitFor();
  assert.equal(await input.inputValue(), "");
  assert.equal(await log.getByText("Why use []?", { exact: true }).count(), 1);
  assert.equal(await log.locator("time").count(), 0);
  resume();
}

async function checkDiagram(page) {
  const view = page.locator(".diagram");
  await view.locator("img").evaluate(img => img.decode());
  await view.getByLabel("Zoom in").click();
  assert.equal(await view.getByLabel("Reset zoom").textContent(), "125%");
  const image = view.locator("img");
  const before = await image.getAttribute("src");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(src => document.querySelector(".diagram img").src !== src, before);
  await image.evaluate(img => img.decode());
  assert.equal(await view.getByLabel("Reset zoom").textContent(), "125%");
  await page.setViewportSize({ width: 320, height: 740 });
  await view.getByLabel("Enlarge diagram").click();
  await page.getByRole("dialog").getByLabel("Close").click();
  await page.locator(".diagram-full").waitFor({ state: "detached" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    view.getByLabel("Download SVG").click(),
  ]);
  const svg = await fs.readFile(await download.path(), "utf8");
  assert.match(svg, /^<svg/);
  assert.match(svg, /Start/);
  assert.equal(await page.locator(".answer pre:visible code.language-mermaid").textContent(), "invalid!\n");
}

module.exports = { provider, checkStreaming, checkDiagram };

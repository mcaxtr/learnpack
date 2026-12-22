const assert = require("node:assert/strict");
const fs = require("node:fs/promises");

const reply = [
  "Try <b>one example</b>.", "", "**Steps**", "", "- Use `next()`.", "",
  "```python", "print(1)", "```", "",
  "```mermaid", "flowchart LR", "  A[Start] --> B[Finish]", "```", "",
  "```mermaid", "invalid!", "```",
].join("\n");

async function checkDiagram(page) {
  const view = page.locator(".diagram");
  await view.locator("img").evaluate(img => img.decode());
  await view.getByLabel("Zoom in").click();
  assert.equal(await view.getByLabel("Reset zoom").textContent(), "125%");
  await view.getByText("Fullscreen").click();
  await page.getByRole("dialog").getByText("Close").click();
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

module.exports = { reply, checkDiagram };

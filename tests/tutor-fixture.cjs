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

async function checkTutor({ page, lesson, errors, resume }) {
  const openChat = async () => {
    await page.getByLabel("Ask the AI tutor", { exact: true }).click();
    await page.locator(".tutor form:not([aria-busy]) button:enabled").waitFor();
  };
  await page.goto(lesson("first"));
  const launcher = page.getByLabel("Ask the AI tutor", { exact: true });
  await launcher.waitFor();
  const before = await launcher.boundingBox();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.deepEqual(await launcher.boundingBox(), before);
  await openChat();
  const input = page.getByLabel("Question for the tutor");
  const suggestion = page.getByRole("button", { name: "Walk me through an example" });
  await suggestion.click();
  assert.equal(await input.inputValue(), "Walk me through an example");
  await input.fill("Why use []?");
  await input.press("Escape");
  await openChat();
  assert.equal(await input.inputValue(), "Why use []?");
  await checkStreaming(page, input, resume);
  const reply = page.getByRole("log").getByText("Try <b>one example</b>.");
  await reply.waitFor();
  const time = page.locator(".tutor .answer time");
  const sent = await time.getAttribute("datetime");
  assert.ok(Number.isFinite(Date.parse(sent)));
  assert.ok(await time.textContent());
  const answer = page.locator(".tutor .answer .prose");
  assert.equal(await answer.locator("strong").textContent(), "Steps");
  assert.equal(await answer.locator("li code").textContent(), "next()");
  assert.equal(await answer.locator("pre code.language-python").textContent(), "print(1)\n");
  assert.equal(await answer.locator("b").count(), 0);
  assert.ok((await page.locator(".tutor").boundingBox()).height > page.viewportSize().height - 130);
  await checkDiagram(page);
  await page.getByLabel("Minimize AI tutor").click();
  await page.locator("#next-lesson").click();
  await page.getByRole("heading", { name: "Second lesson", exact: true }).waitFor();
  await openChat();
  assert.equal(await page.getByRole("log").textContent(), "");
  await page.goto(lesson("first"));
  await page.reload();
  await openChat();
  await reply.waitFor();
  assert.equal(await time.getAttribute("datetime"), sent);
  assert.match(await page.getByRole("log").textContent(), /Why use/);
  assert.deepEqual(errors, []);
}

module.exports = { provider, checkTutor };

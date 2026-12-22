<p><img src="docs/images/logo.svg" alt="" width="56"></p>

# LearnPack

[![CI](https://github.com/theolodocoder/learnpack/actions/workflows/ci.yml/badge.svg)](https://github.com/theolodocoder/learnpack/actions/workflows/ci.yml) [![Web version](https://github.com/theolodocoder/learnpack/actions/workflows/pages.yml/badge.svg)](https://theolodocoder.github.io/learnpack/) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A local, Udacity-style learning platform that turns a folder of JSON and Markdown into a full course.**

Written lessons with embedded videos, practice exercises you write and run with real Python or TypeScript and check against hidden tests, quizzes, Apple Notes-style notes, section projects, a focus timer, study streaks and spaced review. All of it runs on your own computer, with your progress saved as plain files.

The platform knows nothing about any subject. Every course is a **course pack**: drop a folder into `courses/` and you get a complete course interface for it. Anyone can write a pack, share it or sell it.

![LearnPack dashboard: course outline with progress, today's study time against a daily goal, day streak and week chart](docs/images/dashboard.png)

<table>
  <tr>
    <td width="50%"><img src="docs/images/lesson.png" alt="A lesson: embedded videos as tabs above a full written lesson"><br><sub><b>Lessons:</b> videos plus a full written page</sub></td>
    <td width="50%"><img src="docs/images/practice.png" alt="A code exercise: editor, Check and Run buttons, and every hidden test passing"><br><sub><b>Practice:</b> write real code, and Check runs hidden tests</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/notes.png" alt="The notes drawer next to a lesson, with a title, a heading and a checklist"><br><sub><b>Notes:</b> Apple Notes-style, one per lesson, searchable</sub></td>
    <td width="50%"><img src="docs/images/dark.png" alt="Dark mode with a focus session running in the top bar"><br><sub><b>Dark mode</b> and the focus timer</sub></td>
  </tr>
</table>

```
courses/
├── ai-engineering/        ← included, free: Python → shipping LLM products in 3 months
├── software-engineering/  ← included, free: zero → job-ready junior engineer
├── music-theory-keys/     ← included, free: notes to gospel and Afro progressions on the keys
└── your-course/           ← write your own: docs/writing-packs.md
```

---

## Contents

- [Quick start](#quick-start)
- [What you get](#what-you-get)
- [Included courses](#included-courses)
- [Course packs](#course-packs)
- [How it works](#how-it-works)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

---

## Quick start

### Use it in your browser (nothing to install)

Open **[theolodocoder.github.io/learnpack](https://theolodocoder.github.io/learnpack/)**. It's the same app: lessons, notes, quizzes, the focus timer, and exercises that run Python ([Pyodide](https://pyodide.org)) or TypeScript right in your browser. Your progress stays in that browser; use **Back up** on a course page to save it to a file.

The web version runs every exercise in both included courses (one AI Engineering asyncio timeout test can occasionally fail in browsers; Check again). Things that need a real computer, such as calling an AI API with your own key or exact Node event-loop behaviour, need the download below. Some sites refuse to be shown inside another page; those links open in a new tab.

After your first visit it works offline: the app, the courses, and Python with any packages an exercise has used are cached in your browser. Updates arrive on your next visit after a release.

Got a pack file from someone? Drag the `.learnpack.json` or `.zip` onto the home page.

### Download it (full version)

**You need:** [Python 3.10+](https://www.python.org/downloads/). For JavaScript/TypeScript courses you also need [Node.js 24+](https://nodejs.org/). A modern browser.

1. **Download** this repository: **Code → Download ZIP** on GitHub, then unzip it. Or clone it:
   ```bash
   git clone https://github.com/theolodocoder/learnpack.git
   ```
2. **Start it:**
   - **Mac:** double-click **`Start Learning.command`**
   - **Windows:** double-click **`Start Learning.bat`**
   - **Linux / terminal:**
     ```bash
     python3 server.py
     ```

   Your browser opens at http://localhost:8000. Keep the small window that appears open while you study; closing it stops the app.

The first launch takes about a minute while it installs the packages the exercises use. Every launch after that is instant.

> **Mac, first time only:** if macOS says the file is from an unidentified developer, right-click `Start Learning.command` → **Open** → **Open**.

The full walkthrough, including API keys for the AI course and troubleshooting, is in **[docs/getting-started.md](docs/getting-started.md)**.

---

### Ask the AI tutor (downloaded version)

Set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in the `.env` file beside `server.py`. Open a lesson and select **AI tutor** in the bottom-right corner. Press Enter to send or Shift+Enter for a new line. Your question appears immediately and the reply streams into the chat. If generation fails, the question returns to the input for retry.
Drag the left edge of the chat or focus it and use the arrow keys to change its width. Your browser remembers the width.
The tutor can include a diagram when it helps explain a concept. You can also ask for one. Diagrams follow the current theme. Zoom in, open it fullscreen, download the SVG or expand the source. If the diagram cannot render, the source stays visible.
With both keys configured, LearnPack uses Anthropic. Set `LEARNPACK_TUTOR_PROVIDER` to `openai` or `anthropic` to select a provider explicitly.
The default models are `gpt-4.1-mini` for OpenAI and `claude-haiku-5-5` for Anthropic. Set `LEARNPACK_TUTOR_MODEL` to override the model.

Each question sends the lesson text, practice prompts, starter code, quiz options and up to six prior exchanges to the selected provider. API charges apply.
LearnPack saves each lesson’s chat in `learner-data/<course>/tutor/<lesson>.json`. Exercises run locally with access to the project’s environment variables.

## What you get

| | |
|---|---|
| **Lessons** | Full written pages (Markdown, highlighted code), embedded YouTube videos and playlists, "Go deeper" links |
| **Practice** | Code exercises in Python, JavaScript or TypeScript: **Run** shows your output, **Check** runs hidden tests and reports each one as passed or failed, **Show solution** reveals the answer. Plus multiple-choice quizzes with explanations |
| **Projects** | A project per section, with a brief, a tickable checklist, and fields for your repo and live URL |
| **Links** | Every link opens in a built-in viewer panel beside the lesson, so you never leave the course. Sites that block embedding show as a reading copy |
| **Notes** | An Apple Notes-style drawer: rich text, checklists, headings, search, one note per lesson plus free notes |
| **Focus** | A Pomodoro timer in the top bar, and focus mode (press **F**) to go full screen |
| **Progress** | Mark lessons done, see progress per section, pick up where you left off |
| **Study stats** | Minutes studied today against a daily goal, a day streak and a 7-day chart |
| **Review** | Quiz questions you miss come back 1, 3, 7 and 14 days later until you've learned them |
| **Your data** | Plain files in `learner-data/`: progress (JSON), notes (HTML), your code. Nothing leaves your machine |
| **Look** | Light and dark mode. Each course sets its own colour and can restyle anything |

---

## Included courses

### AI Engineering
*`courses/ai-engineering/`: Python exercises*

From rusty Python to shipping LLM-powered products in about 3 months: Python for AI, LLM APIs and prompting, FastAPI and RAG, agents and evals, shipping (Docker, CI, tracing), a capstone product, and getting paid work. An optional maths track runs alongside.

That's 53 lessons and 89 exercises. The exercises that call Claude are checked against a fake client, so **Check** is always free and offline. Add an API key to try them for real with **Run**.

Every video and link was checked to exist before release. Every exercise's reference solution passes its own tests, and CI re-checks this on every change.

### Software Engineering: Zero to Job-Ready
*`courses/software-engineering/`: Python exercises*

From never having programmed to a hireable junior software engineer: how computers and the terminal work, Python, debugging, Git and GitHub, clean code, testing, data structures and algorithms, SQL, HTTP and building APIs, shipping software, working on a team, and interviews.

That's 66 lessons, 122 exercises with hidden tests, 138 quizzes and a project for every section. Every exercise uses only Python's standard library (plus FastAPI in the web section), so all of them also run in the web version.

### Music Theory for the Keys
*`courses/music-theory-keys/`: fill-in exercises, no coding needed*

Notes, half and whole steps, scales and key signatures, intervals, triads, seventh chords and inversions, the number system, transposing for a singer or choir, the gospel 2-5-1, time signatures and the 12/8 feel, ear training, and working out a real song. It's taught from the keyboard, with examples from gospel and Afro styles.

That's 16 lessons, 16 exercises, 52 quizzes and a keyboard project for every section. Each long video is cut into short clips at the creator's own chapter marks, with practice after each clip. The exercises are fill-in answers (`["D", "F#", "A"]`), and C# or Db both count.

More course packs will be available separately. Any pack drops into `courses/` the same way.

---

## Course packs

A course pack is one folder:

```
courses/my-course/
├── course.json              ← describes the whole course
├── lessons/…/*.md           ← written lessons
├── practice/<id>/           ← prompt.md, starter, tests, solution (.py / .js / .ts)
├── projects/*.md            ← project briefs
├── theme.css                ← optional styling add-on
└── support/                 ← optional helpers for exercises (e.g. fake API clients)
```

`course.json` controls everything: the content, the language its exercises use, which features the interface shows (`notes`, `timer`, `focusMode`, `studyStats`, `review`), and how it looks (`theme.accent`, `theme.css`). There is deliberately no settings screen: a course is configured by its pack.

```json
{
  "format": 1,
  "id": "my-course",
  "title": "My Course",
  "version": "1.0.0",
  "author": { "name": "You" },
  "license": "CC-BY-4.0",
  "language": "typescript",
  "features": { "timer": false },
  "theme": { "accent": "#0F766E" },
  "sections": [ { "include": "sections/basics.json" } ]
}
```

Check a pack before you share it:

```bash
python3 server.py validate courses/my-course
```

This checks the structure, ids and file references, then **runs every exercise's reference solution against its tests**.

- **Write a pack:** [docs/writing-packs.md](docs/writing-packs.md). Covers writing by hand, writing with AI, and distributing or selling packs.
- **Full format reference:** [docs/pack-format.md](docs/pack-format.md), plus the machine-readable [`course.schema.json`](course.schema.json).
- **Smallest working example:** [`courses/_template/`](courses/_template/).

---

## How it works

```
Browser (web/: plain HTML, CSS, JS; no build step)
   │  JSON API over 127.0.0.1, with a per-launch token
   ▼
server.py (Python standard library only)
   ├── engine/pack.py     loads + validates course packs
   ├── engine/runner.py   runs learner code: Python, or Node for JS/TS
   └── learner-data/      progress, notes, saved code (plain files)
```

- **No database, no build step, no accounts.** The server has no third-party dependencies.
- Learner code runs as a real local process with a 60-second limit. Python exercises use the course's `.venv` if it exists, so they can import real packages; JavaScript and TypeScript run on Node 24, which runs `.ts` directly.
- Hidden tests run in a temporary folder. The browser never receives a test file or a solution unless the learner clicks **Show solution**.

The web version is the same `web/` folder served as static files: `python3 server.py build-web site/` writes it, with each pack bundled into one JSON file. With no server, `web/local.js` answers the same API from IndexedDB and `web/runner.js` runs code in Web Workers (`py-worker.js` with Pyodide, `js-worker.js` with the TypeScript compiler). GitHub Actions publishes it to GitHub Pages on every push to `main`.

More detail is in [CONTRIBUTING.md](CONTRIBUTING.md#architecture).

---

## Documentation

| Guide | For |
|---|---|
| [Getting started](docs/getting-started.md) | Installing, launching, API keys, troubleshooting |
| [Writing packs](docs/writing-packs.md) | Creating, validating and distributing your own courses |
| [Pack format reference](docs/pack-format.md) | Every field of `course.json` |
| [Contributing](CONTRIBUTING.md) | Developing the platform: setup, architecture, tests |
| [Security](SECURITY.md) | What the app protects against, and what it doesn't |
| [Code of conduct](CODE_OF_CONDUCT.md) | How we work together |

---

## Contributing

Bug reports, fixes, features and new course packs are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). New here? Look for issues labelled [good first issue](https://github.com/theolodocoder/learnpack/contribute).

```bash
pip install pytest && python -m pytest -q   # platform tests
node --test tests/study.test.js             # study logic tests
python3 server.py validate courses/<id>     # a course pack
```

---

## License

- **Platform code:** [MIT](LICENSE) © 2026 Promise Okafor.
- **Included course packs:** written content under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as declared in each pack's `course.json`.
- **Linked videos and articles:** they belong to their creators. Packs link to and embed them; they never copy them.
- **Your own packs:** any licence you choose.

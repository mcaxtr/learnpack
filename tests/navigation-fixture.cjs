// Minimal course packs and saved progress for local and static browser tests.
const fs = require("node:fs/promises");
const path = require("node:path");

const CID = "navigation-demo";

async function createCourses(temporary, { keyboard, secondCourse }) {
  const course = {
    format: 1, id: CID, title: "Navigation test",
    features: { notes: keyboard, timer: false, focusMode: false, studyStats: false, review: false },
    sections: [{
      id: "lessons", title: "Lessons", lessons: ["first", "second", "third"].map((id) => ({
        id, title: id[0].toUpperCase() + id.slice(1) + " lesson", body: "A written lesson.",
      })),
    }],
  };
  course.interactives = { demo: {
    title: "Explore numbers",
    body: '<button onclick="this.textContent=document.documentElement.dataset.lesson">Try</button>',
  }};
  course.sections[0].lessons[2].interactive = "demo";
  if (keyboard) course.sections[0].lessons[1].practice = [{
    id: "brackets", type: "code", language: "javascript", title: "Brackets", prompt: "Write an array.",
    starter: "", solution: "[]", tests: "test('example', () => {});",
  }];
  const data = path.join(temporary, "data", CID);
  await fs.mkdir(data, { recursive: true });
  const courses = [course];
  if (secondCourse) courses.push({ ...course, id: "other", title: "Other" });
  for (const pack of courses) {
    const dir = path.join(temporary, "courses", pack.id);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "course.json"), JSON.stringify(pack));
  }
  const initialState = {
    done: [], last: "", checklist: { retained: true }, links: {}, passed: ["prior-exercise"],
  };
  await fs.writeFile(path.join(data, "state.json"), JSON.stringify(initialState));
  return initialState;
}

module.exports = { CID, createCourses };

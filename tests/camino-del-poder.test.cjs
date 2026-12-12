const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function loadCamino() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync("assets/js/camino-del-poder.js", "utf8"), context, {
    filename: "assets/js/camino-del-poder.js"
  });
  return context.window.CaminoDelPoder;
}

const camino = loadCamino();

test("camino defines the ten power levels in the requested order", () => {
  assert.deepEqual([...camino.LEVELS.map((level) => level.name)], [
    "Principiante", "Disciplina", "Constancia", "Fortaleza", "Resistencia",
    "Rendimiento", "Alto Rendimiento", "Elite", "Campeón", "Zona de Poder"
  ]);
  assert.deepEqual([...camino.LEVELS.map((level) => level.level)], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (let index = 1; index < camino.LEVELS.length; index += 1) {
    assert.ok(camino.LEVELS[index].min > camino.LEVELS[index - 1].min, "level thresholds must ascend");
  }
});

test("camino tracks every required XP habit exactly once", () => {
  assert.deepEqual([...camino.HABITS.map((habit) => habit.id)], [
    "sleep", "water", "breakfast", "midmorning", "lunch", "snack", "dinner",
    "training", "weight", "recovery", "mood"
  ]);
  assert.equal(new Set(camino.HABITS.map((habit) => habit.id)).size, camino.HABITS.length);
  camino.HABITS.forEach((habit) => assert.ok(habit.xp > 0, `${habit.id} must award XP`));
});

test("XP per day counts water per glass and caps the counter", () => {
  assert.equal(camino.xpForDay({ sleep: 1, water: 3 }), 20 + 15);
  assert.equal(camino.xpForDay({ water: 8 }), 40);
  assert.equal(camino.xpForDay({ water: 99 }), 40, "water cannot exceed the daily cap");
  assert.equal(camino.xpForDay({ weight: 78.5, mood: "ðŸ™‚" }), 20);
  assert.equal(camino.xpForDay({}), 0);
  assert.equal(camino.xpForDay(null), 0);
});

test("levels map XP to the matching summit", () => {
  assert.equal(camino.levelFor(0).name, "Principiante");
  assert.equal(camino.levelFor(149).name, "Principiante");
  assert.equal(camino.levelFor(150).name, "Disciplina");
  assert.equal(camino.levelFor(8000).name, "Zona de Poder");
  assert.equal(camino.levelFor(999999).name, "Zona de Poder");
});

test("streaks count consecutive active days", () => {
  const days = {
    "2026-12-08": { sleep: 1 },
    "2026-12-09": { water: 2 },
    "2026-12-10": { training: 1 },
    "2026-12-01": { sleep: 1 }
  };
  const streak = camino.computeStreak(days, "2026-12-10");
  assert.equal(streak.current, 3);
  assert.equal(streak.best, 3);
  assert.equal(camino.computeStreak(days, "2026-12-12").current, 0);
  assert.equal(camino.computeStreak(days, "2026-12-11").current, 3, "yesterday keeps the streak alive");
});

test("state sanitization rejects invalid habits, days and metadata", () => {
  const clean = camino.sanitizeState({
    days: {
      "2026-12-10": { sleep: true, water: 99, weight: 900, recovery: 9, mood: "hack", training: 1 },
      "no-es-fecha": { sleep: 1 }
    },
    missions: { 1: "2026-12-10T00:00:00.000Z", 9: "x", bad: "y" },
    sound: false,
    achievements: { "first-step": "2026-12-10T00:00:00.000Z", "<bad>": "x" },
    badges: { spark: "2026-12-10T00:00:00.000Z" },
    updatedAt: "2026-12-10T00:00:00.000Z"
  });
  assert.deepEqual([...Object.keys(clean.days)], ["2026-12-10"]);
  assert.equal(clean.days["2026-12-10"].water, 8);
  assert.equal(clean.days["2026-12-10"].weight, undefined);
  assert.equal(clean.days["2026-12-10"].recovery, undefined);
  assert.equal(clean.days["2026-12-10"].mood, undefined);
  assert.equal(clean.days["2026-12-10"].training, 1);
  assert.deepEqual([...Object.keys(clean.missions)], ["1"]);
  assert.equal(clean.sound, false);
  assert.deepEqual([...Object.keys(clean.achievements)], ["first-step"]);
  assert.deepEqual([...Object.keys(clean.badges)], ["spark"]);
});

test("merging devices keeps the newest state without losing unlocks", () => {
  const local = camino.sanitizeState({
    days: { "2026-12-10": { sleep: 1, water: 3 } },
    achievements: { "first-step": "2026-12-10T10:00:00.000Z" },
    updatedAt: "2026-12-10T12:00:00.000Z"
  });
  const remote = camino.sanitizeState({
    days: { "2026-12-10": { water: 5, training: 1 }, "2026-12-09": { sleep: 1 } },
    achievements: { "streak-3": "2026-12-09T08:00:00.000Z" },
    updatedAt: "2026-12-09T20:00:00.000Z"
  });
  const merged = camino.mergeStates(local, remote);
  assert.equal(merged.days["2026-12-10"].water, 5);
  assert.equal(merged.days["2026-12-10"].sleep, 1);
  assert.equal(merged.days["2026-12-10"].training, 1);
  assert.equal(merged.days["2026-12-09"].sleep, 1);
  assert.deepEqual([...Object.keys(merged.achievements)].sort(), ["first-step", "streak-3"]);
});

test("summary powers achievements and the avatar level", () => {
  const days = {};
  for (let day = 1; day <= 12; day += 1) {
    days[`2026-12-${String(day).padStart(2, "0")}`] = {
      sleep: 1, water: 8, breakfast: 1, midmorning: 1, lunch: 1, snack: 1, dinner: 1, training: 1, weight: 78, recovery: 4, mood: "ðŸ™‚"
    };
  }
  const summary = camino.summarize({ days, missions: { 1: "x" }, achievements: {}, badges: {} });
  assert.equal(summary.perfectDays, 12);
  assert.equal(summary.totalHabits, 12 * 11);
  assert.equal(summary.waterFullDays, 12);
  assert.equal(summary.trainingDays, 12);
  assert.ok(summary.xp > 2000);
  assert.ok(summary.level.level >= 5);
});

test("Camino del Poder is mounted in habits and in the student dashboard", () => {
  const html = fs.readFileSync("index.html", "utf8");
  assert.match(html, /assets\/js\/camino-del-poder\.js/);
  assert.match(html, /assets\/css\/camino-del-poder\.css/);
  assert.equal((html.match(/data-camino-mount/g) || []).length, 3, "public, student and coach preview mounts");
  assert.match(html, /data-student-panel="camino"/);
  assert.match(html, /data-student-dashboard-panel="camino"/);
  assert.match(html, /zp_camino/, "progress must sync with Supabase user metadata");
  assert.match(html, /CaminoDelPoder/);
  assert.match(html, /setRoutineMission/, "the five-day wellness routine must feed the gamification");
  const worker = fs.readFileSync("service-worker.js", "utf8");
  assert.match(worker, /camino-del-poder\.js/);
  assert.match(worker, /camino-del-poder\.css/);
});

test("trainer-configured habits replace the default list and drive XP", () => {
  camino.setHabits([
    { id: "custom-1", name: "Estirar", icon: "🧘", xp: 25 },
    { id: "custom-2", name: "Meditar", icon: "🧠", xp: 15, active: false }
  ]);
  assert.deepEqual([...camino.getHabits().map((habit) => habit.id)], ["custom-1", "custom-2"]);
  assert.equal(camino.xpForDay({ "custom-1": 1, "custom-2": 1 }), 40);
  assert.equal(camino.xpForDay({ sleep: 1 }), 0, "default habits no longer count once replaced");
  const clean = camino.sanitizeState({ days: { "2026-12-10": { "custom-1": 1, sleep: 1 } } });
  assert.deepEqual([...Object.keys(clean.days["2026-12-10"])], ["custom-1"]);
  camino.setHabits(null);
  assert.equal(camino.getHabits().length, 11, "guest mode falls back to the base routine");
});

test("ranking keeps valid rows and marks the current athlete", () => {
  camino.setRanking([
    { name: "Ana", xp: 120 },
    { name: "Luis", xp: 0 },
    { name: "Yo", xp: 80, isMe: true },
    { name: "", xp: -5 }
  ]);
  const rows = [...camino.getRanking()];
  assert.deepEqual(rows.map((row) => row.name), ["Ana", "Yo"]);
  assert.equal(rows[1].isMe, true);
  assert.equal(rows[0].xp, 120);
  camino.setRanking([]);
});

test("coach panel and Supabase schema wire the per-athlete Camino", () => {
  const html = fs.readFileSync("index.html", "utf8");
  for (const id of ["coach-camino", "coach-habit-form", "coach-habit-list", "coach-camino-compliance", "coach-ranking-list"]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing coach control ${id}`);
  }
  for (const marker of ["athlete_habits", "camino_progress", "camino_players", "camino_leaderboard"]) {
    assert.match(html, new RegExp(marker), `index.html must use ${marker}`);
  }
  const schema = fs.readFileSync("supabase-schema.sql", "utf8");
  for (const table of ["athlete_habits", "camino_progress", "camino_players"]) {
    assert.match(schema, new RegExp(`create table if not exists public\\.${table}`), `schema missing ${table}`);
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`), `${table} needs RLS`);
  }
  assert.match(schema, /function public\.camino_leaderboard/);
  assert.match(schema, /grant execute on function public\.camino_leaderboard\(\) to authenticated/);
});



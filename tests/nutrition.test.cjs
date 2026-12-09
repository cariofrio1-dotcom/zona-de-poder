const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function loadBrowserModule(path, context) {
  vm.runInNewContext(fs.readFileSync(path, "utf8"), context, { filename: path });
}

test("nutrition engine validates bounds and calculates targets consistently", () => {
  const context = { window: {} };
  loadBrowserModule("assets/js/nutrition-engine.js", context);
  const engine = context.window.NutritionEngine;
  const profile = { weight: 70, height: 175, age: 30, sex: "male", activity: 1.55, goal: "maintain" };
  const result = engine.calculateTargets(profile);
  assert.equal(engine.validateProfile(profile), "");
  assert.equal(result.bmr, 1648.75);
  assert.equal(result.tdee, 2555.5625);
  assert.equal(result.calories, 2556);
  assert.ok(result.protein > 0 && result.fat > 0 && result.carbs > 0);
  assert.match(engine.validateProfile({ ...profile, age: 14 }), /edad/i);
  assert.throws(() => engine.calculateTargets({ ...profile, activity: 0 }), { name: "RangeError" });
});

test("protein and fat targets follow goal-specific Fit Generation guidance", () => {
  const context = { window: {} };
  loadBrowserModule("assets/js/nutrition-engine.js", context);
  const engine = context.window.NutritionEngine;
  const base = { weight: 70, height: 175, age: 30, sex: "male", activity: 1.55 };
  const maintenance = engine.calculateTargets({ ...base, goal: "maintain" });
  assert.equal(maintenance.protein, 84); // 1.2 g/kg within the cited 0.8–1.6 g/kg band.
  assert.ok(maintenance.fat >= Math.round(maintenance.calories * 0.2 / 9));
  assert.ok(maintenance.fat >= Math.round(base.weight * 0.8));
  assert.ok(maintenance.fat <= Math.round(base.weight * 1.1));
  assert.match(maintenance.proteinGuidance, /0,8–1,6/);
  assert.match(maintenance.fatGuidance, /20–30%/);

  const deficit = engine.calculateTargets({ ...base, goal: "lose" });
  assert.equal(deficit.protein, 140); // ~2 g/kg, the page's deficit recommendation.
  assert.ok(deficit.fat >= Math.round(deficit.calories * 0.2 / 9));
  assert.ok(deficit.fat >= Math.round(base.weight * 0.6));
  assert.match(deficit.proteinGuidance, /2 g\/kg/);
  assert.match(deficit.fatGuidance, /0,6 g\/kg/);

  const surplus = engine.calculateTargets({ ...base, goal: "gain" });
  assert.equal(surplus.protein, 112); // 1.6 g/kg, within the source's maintenance/surplus reference band.
  assert.match(surplus.fatGuidance, /20–35%/);
});

test("nutrition storage keeps dated diaries and validates restored entries", () => {
  const values = new Map();
  const localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  const context = { window: { localStorage }, Date, console };
  loadBrowserModule("assets/js/nutrition-storage.js", context);
  const data = { targets: { calories: 2000 }, entries: [{ id: "one", foodId: "rice", grams: 150 }] };
  assert.equal(context.window.saveNutritionData(data, "2026-12-08"), true);
  const loaded = context.window.loadNutritionData("2026-12-08");
  assert.equal(loaded.date, "2026-12-08");
  assert.equal(loaded.targets.calories, 2000);
  assert.equal(loaded.entries.length, 1);
  assert.equal(loaded.entries[0].foodId, "rice");
  assert.equal(loaded.entries[0].grams, 150);
  assert.equal(context.window.loadNutritionData("2026-12-09"), null);
  assert.equal(context.window.clearNutritionData("2026-12-08"), true);
  assert.equal(context.window.loadNutritionData("2026-12-08"), null);
});

test("inline page scripts and worker scripts parse without syntax errors", () => {
  for (const file of ["index.html", "calculadoradecalorias.html", "pagina2.html", "MACROS.html", "interfazdeaplicacion.html"]) {
    const html = fs.readFileSync(file, "utf8");
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
    scripts.forEach(([tag, attrs, body], index) => {
      if (/\bsrc\s*=/.test(attrs) || !body.trim()) return;
      assert.doesNotThrow(() => new vm.Script(body, { filename: `${file} inline script ${index + 1}` }));
    });
  }
  for (const file of ["service-worker.js", "pwa.js", "assets/js/ui.js", "assets/js/nutrition-engine.js", "assets/js/nutrition-storage.js"]) {
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(process.cwd(), file), "utf8"), { filename: file }));
  }
});

test("mobile and dashboard nutrition links use the official calculator", () => {
  assert.match(fs.readFileSync("assets/js/ui.js", "utf8"), /href: 'MACROS\.html'/);
  assert.match(fs.readFileSync("index.html", "utf8"), /href="MACROS\.html"/);
});

test("service worker precache references existing local resources", () => {
  const source = fs.readFileSync("service-worker.js", "utf8");
  const list = source.match(/const APP_FILES = \[([\s\S]*?)\];/)[1];
  const files = [...list.matchAll(/"(\.\/[^\"]+)"/g)].map(([, file]) => file.replace(/^\.\//, ""));
  for (const file of files) assert.ok(fs.existsSync(file), `Missing precached resource: ${file}`);
});

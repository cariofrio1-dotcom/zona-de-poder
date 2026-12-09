const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function loadBrowserModule(file, context) {
  vm.runInNewContext(fs.readFileSync(file, "utf8"), context, { filename: file });
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; }
  };
}

function storageContext(scope = "test") {
  const context = { window: { localStorage: memoryStorage(), NUTRITION_STORAGE_SCOPE: scope }, Date, console };
  loadBrowserModule("assets/js/nutrition-storage.js", context);
  return context.window;
}

test("nutrition engine enforces every documented limit", () => {
  const context = { window: {} };
  loadBrowserModule("assets/js/nutrition-engine.js", context);
  const engine = context.window.NutritionEngine;
  const base = { weight: 70, height: 175, age: 30, sex: "female", activity: 1.375, goal: "lose" };

  assert.equal(engine.validateProfile({ ...base, age: 15 }), "");
  assert.match(engine.validateProfile({ ...base, age: 14 }), /15 y 100/);
  assert.match(engine.validateProfile({ ...base, weight: 19 }), /20 y 350/);
  assert.match(engine.validateProfile({ ...base, height: 251 }), /100 y 250/);
  assert.match(engine.validateProfile({ ...base, sex: "other" }), /sexo/);
  assert.match(engine.validateProfile({ ...base, activity: 4 }), /sexo|actividad/);
  assert.match(engine.validateProfile({ ...base, goal: "bulk" }), /sexo|actividad/);
  assert.equal(engine.validateProfile(null), engine.MESSAGES.selection);

  const lose = engine.calculateTargets(base);
  const maintain = engine.calculateTargets({ ...base, goal: "maintain" });
  const gain = engine.calculateTargets({ ...base, goal: "gain" });
  assert.ok(lose.calories < maintain.calories && maintain.calories < gain.calories);
  assert.ok(lose.protein > maintain.protein && gain.protein > maintain.protein);
  assert.equal(lose.calorieTarget, lose.calories);
  assert.equal(lose.targetCalories, lose.calories);
});

test("food portions and diary totals stay consistent with stored values", () => {
  const context = { window: {} };
  loadBrowserModule("assets/js/nutrition-engine.js", context);
  const engine = context.window.NutritionEngine;
  const rice = { protein: 2.7, carbs: 28.2, fat: 0.3, calories: 130 };
  const portion = engine.nutrientsForFood(rice, 150);
  assert.equal(portion.calories, 195);
  assert.equal(Math.round(portion.protein * 10) / 10, 4.1);

  const totals = engine.sumEntries(
    [{ foodId: "rice", grams: 150 }, { foodId: "rice", grams: 50 }],
    (entry) => (entry.foodId === "rice" ? rice : null)
  );
  assert.equal(totals.calories, 260);
  assert.equal(Math.round(totals.protein * 10) / 10, 5.4);

  const clamped = engine.sumEntries([{ foodId: "rice", grams: 999999 }], () => rice);
  assert.equal(Math.round(clamped.calories), 130 * 100);
});

test("storage isolates diaries by date and by tool scope", () => {
  const shared = memoryStorage();
  const make = (scope) => {
    const context = { window: { localStorage: shared, NUTRITION_STORAGE_SCOPE: scope }, Date, console };
    loadBrowserModule("assets/js/nutrition-storage.js", context);
    return context.window;
  };

  const macros = make("macros");
  const classic = make("classic");
  assert.equal(macros.saveNutritionData({ targets: { calories: 2000 }, entries: [] }, "2026-12-08"), true);
  assert.equal(classic.saveNutritionData({ targets: { calories: 1800 }, entries: [] }, "2026-12-08"), true);
  assert.equal(macros.loadNutritionData("2026-12-08").targets.calories, 2000);
  assert.equal(classic.loadNutritionData("2026-12-08").targets.calories, 1800);

  macros.saveNutritionData({ targets: { calories: 2100 }, entries: [] }, "2026-12-09");
  assert.equal(macros.clearNutritionData("2026-12-08"), true);
  assert.equal(macros.loadNutritionData("2026-12-08"), null);
  assert.equal(macros.loadNutritionData("2026-12-09").targets.calories, 2100);
});

test("storage rejects malformed data without throwing", () => {
  const storage = storageContext("hardening");
  assert.equal(storage.saveNutritionData(null), false);
  assert.match(storage.NutritionStorage.getLastError(), /válidos/);
  assert.equal(storage.loadNutritionData("2026-12-08"), null);
  assert.equal(storage.clearNutritionData("2026-12-08"), true);
  assert.equal(storage.isAvailable, undefined);
  assert.equal(storage.NutritionStorage.isAvailable(), true);
});

test("every nutrition surface loads the shared engine, storage and clear action", () => {
  for (const file of ["MACROS.html", "calculadoradecalorias.html", "pagina2.html"]) {
    const html = fs.readFileSync(file, "utf8");
    const engineIndex = html.indexOf("assets/js/nutrition-engine.js");
    const scopeIndex = html.indexOf("NUTRITION_STORAGE_SCOPE");
    const storageIndex = html.indexOf("assets/js/nutrition-storage.js");
    assert.ok(engineIndex > -1, `${file} must load the nutrition engine`);
    assert.ok(storageIndex > engineIndex, `${file} must load storage after the engine`);
    assert.ok(scopeIndex > engineIndex && scopeIndex < storageIndex, `${file} must set the storage scope before storage loads`);
    assert.match(html, /id="clear-diary"/, `${file} needs a clear-day action`);
    assert.match(html, /id="diary-status"[^>]*role="status"/, `${file} needs a save/restore status region`);
    assert.match(html, /loadNutritionData\(\)/, `${file} must restore the day on load`);
    assert.match(html, /saveNutritionData\(/, `${file} must persist changes`);
    assert.match(html, /clearNutritionData\(\)/, `${file} must clear the saved day`);
  }
});

test("navigation points every nutrition entry to the official calculator", () => {
  const index = fs.readFileSync("index.html", "utf8");
  const ui = fs.readFileSync("assets/js/ui.js", "utf8");
  assert.match(ui, /href: 'MACROS\.html'/);
  assert.match(index, /href="MACROS\.html"/);
  assert.doesNotMatch(index, /href="calculadoradecalorias\.html"/);
  assert.doesNotMatch(index, /href="pagina2\.html"/);
});

test("pages keep accessible landmarks and skip links", () => {
  for (const file of ["index.html", "MACROS.html", "calculadoradecalorias.html", "pagina2.html", "interfazdeaplicacion.html"]) {
    const html = fs.readFileSync(file, "utf8");
    assert.match(html, /<html lang="es">/, `${file} must declare Spanish`);
    assert.match(html, /class="skip-link"/, `${file} needs a skip link`);
    assert.match(html, /<main\b/, `${file} needs a main landmark`);
    assert.match(html, /<meta name="viewport"[^>]*width=device-width/, `${file} needs a responsive viewport`);
    assert.match(html, /<meta name="description"/, `${file} needs a meta description`);
  }
});

test("source files contain no mojibake sequences", () => {
  for (const file of fs.readdirSync(".").filter((name) => name.endsWith(".html"))) {
    const html = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(html, /Ã.|Â.|ï¼.|â€.|ðŸ.|�/, `${file} contains mojibake`);
  }
  for (const file of ["assets/js/nutrition-engine.js", "assets/js/nutrition-storage.js", "service-worker.js", "pwa.js", "offline.html"]) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /Ã.|Â.|ï¼.|â€.|ðŸ.|�/, `${file} contains mojibake`);
  }
});

test("manifest exposes installable raster icons that exist on disk", () => {
  const manifest = JSON.parse(fs.readFileSync("manifest.webmanifest", "utf8"));
  const sources = manifest.icons.map((icon) => icon.src);
  assert.ok(sources.includes("icon-192.png"));
  assert.ok(sources.includes("icon-512.png"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const source of sources) assert.ok(fs.existsSync(source), `Missing icon: ${source}`);
  assert.equal(manifest.lang, "es");
  assert.equal(manifest.display, "standalone");
});

test("service worker separates static and dynamic caching strategies", () => {
  const source = fs.readFileSync("service-worker.js", "utf8");
  assert.match(source, /cacheFirst/);
  assert.match(source, /staleWhileRevalidate/);
  assert.match(source, /request\.mode === "navigate"/);
  assert.match(source, /offline\.html/);
  assert.match(source, /ignoreSearch: true/);
  assert.doesNotMatch(source, /video\/(mp4|webm)/);
});

test("exercise catalog keeps valid media and no known poster mismatches", () => {
  const source = fs.readFileSync("assets/data/ejercicios-eresfitness.js", "utf8");
  const catalog = vm.runInNewContext(`globalThis.window = {}; ${source}; window.eresfitnessExercises`);
  assert.ok(catalog.length >= 600, "catalog should keep the full exercise library");
  const ids = new Set();
  for (const exercise of catalog) {
    assert.ok(exercise.id && !ids.has(exercise.id), `duplicate or missing id: ${exercise.id}`);
    ids.add(exercise.id);
    assert.match(exercise.name, /\S/);
    if (exercise.videoUrl) assert.match(exercise.videoUrl, /^https:\/\/videos\.eresfitness\.com\/videos\//);
    if (exercise.thumb) assert.ok(/\.(webp|jpe?g|png)$/i.test(exercise.thumb) || exercise.thumb.startsWith("assets/"));
    const video = String(exercise.videoUrl || "").split("/").pop();
    const thumb = String(exercise.thumb || "").split("/").pop();
    assert.ok(!(/^\d{8}20/.test(video) && /^\d{8}-/.test(thumb)), `poster mismatch in ${exercise.id}`);
    if (/pantorrilla/i.test(exercise.name)) {
      assert.match(video, /calf|heel/i, `calf exercise mapped to a non-calf video: ${exercise.id}`);
    }
  }
  assert.match(fs.readFileSync("assets/js/exercise-media.js", "utf8"), /assets\/images\/exercise-default\.svg/);
});

test("security headers and deployment config stay valid", () => {
  const config = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  const headers = config.headers.flatMap((entry) => entry.headers.map((header) => header.key));
  for (const key of ["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy", "Cache-Control"]) {
    assert.ok(headers.includes(key), `missing ${key}`);
  }
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /video\.protocol !== "https:"/, "assigned routines must enforce HTTPS video URLs");
  assert.match(index, /prepareSeconds: \[0, 600\]/, "timer limits must stay validated");
});


test("progress chart exposes an accessible table, summary and keyboard navigation", () => {
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /id="chart-data-table"/);
  assert.match(index, /id="chart-announcer"[^>]*aria-live="polite"/);
  assert.match(index, /id="chart-keyboard-help"/);
  assert.match(index, /chartCanvas\.addEventListener\("keydown"/);
  assert.match(index, /ArrowRight/);
  assert.match(index, /chartCanvas\.setAttribute\("aria-label"/);
});

test("tabs implement roving tabindex and arrow-key navigation", () => {
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /role="tablist" aria-label="Tipo de acceso"/);
  assert.match(index, /class="student-dashboard-tabs" role="tablist"/);
  assert.match(index, /tab\.tabIndex = active \? 0 : -1/);
  assert.match(index, /next\.focus\(\);\s*showStudentDashboardPanel/);
  assert.match(index, /next\.focus\(\);\s*setActiveForm/);
});

test("routine assignment reuses the full exercise source and refreshes selectors", () => {
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /function renderCoachExerciseCatalog/);
  assert.match(index, /const source = allExercises\(\);/);
  assert.match(index, /addEventListener\("zp:exercises-updated", renderCoachExerciseCatalog\)/);
  assert.match(index, /notifyExercisesUpdated\("catalogo-remoto"\)/);
  assert.match(index, /notifyExercisesUpdated\("populateSelects"\)/);
  assert.match(index, /zpLogExerciseInventory/);
  assert.doesNotMatch(index, /!item \|\| !item\.id \|\| !item\.name \|\| !item\.videoUrl/);
  assert.match(index, /coachExerciseCatalog\.querySelectorAll\('option\[value\]:not\(\[value=""\]\)'\)\.length/);
  assert.match(index, /function findCatalogExercise\(exercise\)/);
  assert.match(index, /mergeAssignedExercise\(exercise, findCatalogExercise\(exercise\)\)/);
  assert.match(index, /window\.addEventListener\("zp:exercises-updated", \(\) => \{[\s\S]*?renderStudentRoutine\(\)/);
});

test("shared exercise media resolver preserves aliases and applies media priority", () => {
  const index = fs.readFileSync("index.html", "utf8");
  const app = fs.readFileSync("interfazdeaplicacion.html", "utf8");
  const sandbox = { window: { location: { href: "https://zona.example/" } }, URL };
  loadBrowserModule("assets/js/exercise-media.js", sandbox);
  const media = sandbox.window.ExerciseMedia;
  const local = media.resolve({
    mp4Url: "/media/local.mp4",
    video_url: "https://cdn.example/remote.mp4",
    gifUrl: "https://cdn.example/movement.gif",
    thumbnailUrl: "https://cdn.example/thumb.webp"
  });
  assert.equal(local.video.url, "https://zona.example/media/local.mp4");
  assert.equal(local.gifUrl, "https://cdn.example/movement.gif");
  assert.equal(local.imageUrl, "https://cdn.example/thumb.webp");

  const localWebm = media.resolve({
    webmUrl: "/media/local.webm",
    gifUrl: "https://cdn.example/movement.gif",
    mp4Url: "https://cdn.example/remote.mp4"
  });
  assert.equal(localWebm.video.url, "https://zona.example/media/local.webm");
  const gifBeforeCdn = media.resolve({
    videoUrl: "https://cdn.example/remote.mp4",
    exerciseMedia: { gifUrl: "https://cdn.example/movement.gif" }
  });
  assert.equal(gifBeforeCdn.kind, "gif");
  assert.equal(gifBeforeCdn.gifUrl, "https://cdn.example/movement.gif");

  for (const [key, url] of [
    ["videoUrl", "https://cdn.example/a.mp4"],
    ["video_url", "https://cdn.example/b.mp4"],
    ["mediaUrl", "https://cdn.example/c.mp4"],
    ["media_url", "https://cdn.example/d.mp4"],
    ["mp4Url", "https://cdn.example/e.mp4"],
    ["exerciseVideo", "https://cdn.example/e2.mp4"],
    ["exercise_video", "https://cdn.example/e3.mp4"],
    ["gifUrl", "https://cdn.example/f.gif"],
    ["animationUrl", "https://cdn.example/g.gif"],
    ["thumbnailUrl", "https://cdn.example/h.webp"]
  ]) {
    const resolved = media.resolve({ [key]: url });
    assert.ok(resolved.videoUrl === url || resolved.gifUrl === url || resolved.imageUrl === url, key);
  }
  assert.equal(media.resolve({ media: { video: { url: "https://cdn.example/nested.mp4" } } }).videoUrl,
    "https://cdn.example/nested.mp4");
  assert.equal(media.resolve({ exerciseMedia: "/media/exercise.mp4" }).videoUrl,
    "https://zona.example/media/exercise.mp4");
  assert.equal(media.resolve({ exerciseMedia: ["https://cdn.example/animated.gif"] }).gifUrl,
    "https://cdn.example/animated.gif");
  assert.equal(media.resolve({ mp4Url: "https://cdn.example/signed?id=123" }).videoUrl,
    "https://cdn.example/signed?id=123");
  assert.equal(media.resolve({ exerciseMedia: { type: "video/mp4", url: "https://cdn.example/signed?id=456" } }).videoUrl,
    "https://cdn.example/signed?id=456");

  const youtube = media.resolve({ videoUrl: "https://youtube.com/shorts/abc12345678" });
  assert.equal(youtube.kind, "youtube");
  assert.match(media.render({ name: "Press", youtubeUrl: "https://youtu.be/abc12345678" }),
    /youtube-nocookie\.com\/embed\/abc12345678/);
  assert.equal(media.resolve({ videoUrl: "https://example.com/watch?v=1" }).kind, "illustration");
  const illustration = media.render({ name: "Press" });
  assert.match(illustration, /assets\/images\/exercise-default\.svg/);
  assert.doesNotMatch(illustration, /Demostración no disponible|Video no integrado|target="_blank"/);

  const markup = media.render({
    name: "Press",
    mp4Url: "/media/press.mp4",
    gifUrl: "https://cdn.example/press.gif",
    imageUrl: "https://cdn.example/press.webp"
  });
  assert.match(markup, /<video[^>]+autoplay muted loop playsinline preload="metadata"/);
  assert.match(markup, /src="https:\/\/zona\.example\/media\/press\.mp4"/);
  assert.match(markup, /data-fallback-gif="https:\/\/cdn\.example\/press\.gif"/);
  assert.doesNotMatch(index + app, /demoLink|Video no integrado|Demostración no disponible|youtube\.com\/results/);
  assert.match(app, /window\.ExerciseMedia\.render\(mediaExercise\)/);
});

test("standalone workout maps every built-in exercise to a demo video", () => {
  const app = fs.readFileSync("interfazdeaplicacion.html", "utf8");
  const sandbox = { window: { location: { href: "https://zona.example/" } }, URL };
  loadBrowserModule("assets/js/exercise-media.js", sandbox);
  loadBrowserModule("assets/data/ejercicios-eresfitness.js", sandbox);

  const exercisesStart = app.indexOf("const exercises = [");
  const exercisesEnd = app.indexOf("\n    ];", exercisesStart) + 7;
  assert.ok(exercisesStart > -1 && exercisesEnd > exercisesStart);
  vm.runInNewContext(`${app.slice(exercisesStart, exercisesEnd)}\nthis.standaloneExercises = exercises;`, sandbox);

  const mapperStart = app.indexOf("function exerciseWithMedia(exercise)");
  const mapperEnd = app.indexOf("/* Genera la tarjeta", mapperStart);
  assert.ok(mapperStart > -1 && mapperEnd > mapperStart);
  vm.runInNewContext(
    `${app.slice(mapperStart, mapperEnd)}\nthis.exerciseWithMedia = exerciseWithMedia;`,
    sandbox
  );

  for (const exercise of sandbox.standaloneExercises) {
    const mapped = sandbox.exerciseWithMedia(exercise);
    assert.ok(sandbox.window.ExerciseMedia.resolve(mapped).videoUrl, exercise.id);
  }
});

test("student routine cards render media before the prescription and keep every category", () => {
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /function mergeAssignedExercise\(assigned, catalog\)/);
  assert.match(index, /function findCatalogExercise\(exercise\)/);
  assert.match(index, /const MEDIA_KEYS = new Set\(\[/);
  assert.match(index, /const catalogProvidesMedia = Boolean\(catalog\)/);
  assert.match(index, /if \(catalogProvidesMedia && MEDIA_KEYS\.has\(key\)\) return;/);
  assert.match(index, /console\.log\("Ejercicio:", exercise\.name\)/);
  assert.match(index, /console\.log\("Video:", exercise\.videoUrl\)/);
  assert.match(index, /console\.log\("Imagen:", exercise\.imageUrl\)/);
  assert.match(index, /console\.log\("Ejercicio cargado:", viewExercise/);
  assert.match(index, /console\.log\("Media URL:", viewExercise\.mediaUrl\)/);
  assert.match(index, /console\.log\("Video URL:", viewExercise\.videoUrl\)/);
  assert.match(index, /console\.log\("Imagen URL:", viewExercise\.imageUrl\)/);
  assert.match(index, /exerciseCard\(view, studentActiveDay, false, \{ mediaFirst: true \}\)/);
  assert.match(index, /const bucket = preferredTypes\.find\(\(type\) => type\.toLowerCase\(\) === rawType\.toLowerCase\(\)\) \|\| "Otros"/);
  assert.match(index, /typeHeadings\[type\] \|\| "Ejercicios"/);
  assert.match(index, /const imageUrl = String\(values\.get\("imageUrl"\)\)\.trim\(\)/);
  assert.match(index, /name="imageUrl" type="url"/);
  assert.match(index, /const oldMacroSource = String\(item\.macro \?\? ""\)/);
  assert.match(index, /setRestSeconds: item\.setRestSeconds \?\? \(Number\.isFinite\(oldMacro\) \? oldMacro : 0\)/);
  assert.match(index, /const macro = setRestSeconds > 0/);
  assert.match(index, /assets\/js\/exercise-media\.js/);
  assert.match(fs.readFileSync("interfazdeaplicacion.html", "utf8"), /window\.ExerciseMedia\.render\(mediaExercise\)/);
  assert.match(index, /item\.insertAdjacentHTML\("beforeend", window\.ExerciseMedia\.render\(view\)\)/);
  assert.match(index, /exerciseCard\(view, studentActiveDay, false, \{ mediaFirst: true \}\)/);
  assert.match(index, /const name = String\(item\.name \?\? item\.nombre \?\? ""\)\.trim\(\)/);
  assert.doesNotMatch(index, /target="_blank"[^>]*>\s*(?:▶\s*)?Buscar video del ejercicio/);
});

test("muscle groups normalize case, accents and repeated spaces", () => {
  const index = fs.readFileSync("index.html", "utf8");
  const start = index.indexOf("const muscleAliases =");
  const end = index.indexOf("function renderExerciseCatalog");
  assert.ok(start > -1 && end > start, "muscle normalization block not found");
  const sandbox = {};
  vm.runInNewContext(`${index.slice(start, end)}\nthis.muscleGroup = muscleGroup;`, sandbox);
  assert.equal(sandbox.muscleGroup("pecho"), "Pecho");
  assert.equal(sandbox.muscleGroup("  PECHO  "), "Pecho");
  assert.equal(sandbox.muscleGroup("Pecho   superior"), "Pecho");
  assert.equal(sandbox.muscleGroup("Pectorales"), "Pecho");
  assert.equal(sandbox.muscleGroup("femorales "), "Isquiotibiales");
  assert.equal(sandbox.muscleGroup("Cuádriceps"), "Cuádriceps");
  assert.equal(sandbox.muscleGroup("Piernas"), "Piernas");
  assert.equal(sandbox.muscleGroup(""), "Otros");
});

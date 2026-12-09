/*!
 * Zona de Poder · Persistencia local del diario nutricional.
 * Guarda por fecha y por ámbito (scope) para no mezclar herramientas distintas.
 * Compatible con navegador y con tests en Node.
 */
(function (root) {
  "use strict";

  const VERSION = 2;
  const MAX_ENTRIES = 200;
  const MAX_GRAMS = 10000;
  const MAX_NAME = 120;

  let lastError = "";

  function scope() {
    return String(root.NUTRITION_STORAGE_SCOPE || "default").replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "default";
  }

  function dateKey(date = new Date()) {
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}/.test(date)) return date.slice(0, 10);
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return dateKey(new Date());
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }

  function storageKey(date) {
    return `zp_nutrition_diary_v${VERSION}_${scope()}_${dateKey(date)}`;
  }

  function finite(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function sanitizeNumber(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
    return Math.min(max, Math.max(min, finite(value, min)));
  }

  function sanitizeTargets(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const targets = {
      bmr: sanitizeNumber(value.bmr, 0, 100000),
      tdee: sanitizeNumber(value.tdee, 0, 100000),
      calories: sanitizeNumber(value.calories ?? value.calorieTarget ?? value.targetCalories, 0, 100000),
      calorieTarget: sanitizeNumber(value.calorieTarget ?? value.calories ?? value.targetCalories, 0, 100000),
      protein: sanitizeNumber(value.protein, 0, 5000),
      carbs: sanitizeNumber(value.carbs, 0, 5000),
      fat: sanitizeNumber(value.fat, 0, 5000),
      goal: ["lose", "maintain", "gain"].includes(value.goal) ? value.goal : ""
    };
    return targets.calories > 0 || targets.protein > 0 ? targets : null;
  }

  function sanitizeEntry(entry) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const grams = sanitizeNumber(entry.grams, 0.1, MAX_GRAMS);
    if (!(grams > 0)) return null;
    const foodId = String(entry.foodId ?? "").trim();
    const foodIndex = Number.isInteger(Number(entry.foodIndex)) ? Number(entry.foodIndex) : null;
    if (!foodId && foodIndex === null) return null;
    const clean = {
      id: String(entry.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).slice(0, 80),
      grams: Math.round(grams * 10) / 10
    };
    if (foodId) clean.foodId = foodId.slice(0, MAX_NAME);
    if (foodIndex !== null) clean.foodIndex = foodIndex;
    if (entry.name) clean.name = String(entry.name).slice(0, MAX_NAME);
    return clean;
  }

  function sanitizeTotals(value) {
    if (!value || typeof value !== "object") return null;
    return {
      calories: sanitizeNumber(value.calories, 0, 100000),
      protein: sanitizeNumber(value.protein, 0, 5000),
      carbs: sanitizeNumber(value.carbs, 0, 5000),
      fat: sanitizeNumber(value.fat, 0, 5000)
    };
  }

  function normalizePayload(value, date) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const entries = Array.isArray(value.entries)
      ? value.entries.map(sanitizeEntry).filter(Boolean).slice(0, MAX_ENTRIES)
      : [];
    const targets = sanitizeTargets(value.targets);
    const totals = sanitizeTotals(value.totals);
    if (!targets && entries.length === 0) return null;
    return {
      version: VERSION,
      date: dateKey(date || value.date || new Date()),
      targets,
      entries,
      totals,
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : ""
    };
  }

  function loadNutritionData(date) {
    if (!root.localStorage) return null;
    try {
      const raw = root.localStorage.getItem(storageKey(date));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return normalizePayload(parsed, date);
    } catch (error) {
      lastError = error?.message || "No se pudo leer el diario nutricional local.";
      if (root.console?.warn) root.console.warn("No se pudo leer el diario nutricional local.", error);
      return null;
    }
  }

  function saveNutritionData(data, date) {
    if (!root.localStorage) {
      lastError = "El almacenamiento local no está disponible en este navegador.";
      return false;
    }
    try {
      const payload = normalizePayload({ ...data, updatedAt: data?.updatedAt || new Date().toISOString() }, date);
      if (!payload) {
        lastError = "No hay datos válidos para guardar.";
        return false;
      }
      root.localStorage.setItem(storageKey(date), JSON.stringify(payload));
      lastError = "";
      return true;
    } catch (error) {
      lastError = error?.name === "QuotaExceededError"
        ? "El almacenamiento del navegador está lleno. Elimina registros antiguos para continuar."
        : (error?.message || "No se pudo guardar el diario nutricional local.");
      if (root.console?.warn) root.console.warn("No se pudo guardar el diario nutricional local.", error);
      return false;
    }
  }

  function clearNutritionData(date) {
    if (!root.localStorage) return false;
    try {
      root.localStorage.removeItem(storageKey(date));
      lastError = "";
      return true;
    } catch (error) {
      lastError = error?.message || "No se pudo borrar el diario nutricional local.";
      return false;
    }
  }

  function getLastError() {
    return lastError;
  }

  function isAvailable() {
    if (!root.localStorage) return false;
    try {
      const probe = `${storageKey(new Date())}__probe`;
      root.localStorage.setItem(probe, "1");
      root.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }

  function todayKey() {
    return dateKey(new Date());
  }

  const api = Object.freeze({
    VERSION,
    dateKey,
    storageKey,
    loadNutritionData,
    saveNutritionData,
    clearNutritionData,
    getLastError,
    isAvailable,
    todayKey
  });

  root.NutritionStorage = api;
  root.saveNutritionData = saveNutritionData;
  root.loadNutritionData = loadNutritionData;
  root.clearNutritionData = clearNutritionData;
})(typeof window !== "undefined" ? window : globalThis);

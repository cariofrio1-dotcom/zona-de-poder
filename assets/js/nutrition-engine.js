/*!
 * Zona de Poder · Motor nutricional compartido.
 * Fuente única de verdad para TMB, TDEE, calorías objetivo y macros.
 * Sin dependencias. Compatible con navegador (window.NutritionEngine) y tests en Node.
 */
(function (root) {
  "use strict";

  const ACTIVITY_FACTORS = Object.freeze({
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    intense: 1.725,
    veryIntense: 1.9
  });

  const GOAL_FACTORS = Object.freeze({
    lose: 0.85,
    maintain: 1,
    gain: 1.1
  });

  const PROTEIN_PER_KG = Object.freeze({
    lose: 2,
    maintain: 1.2,
    gain: 1.6
  });

  const LIMITS = Object.freeze({
    weight: Object.freeze([20, 350]),
    height: Object.freeze([100, 250]),
    age: Object.freeze([15, 100]),
    activity: Object.freeze([1, 3]),
    grams: Object.freeze([1, 10000])
  });

  const MESSAGES = Object.freeze({
    weight: "Ingresa un peso entre 20 y 350 kg.",
    height: "Ingresa una estatura entre 100 y 250 cm.",
    age: "Ingresa una edad entera entre 15 y 100 años.",
    selection: "Revisa las opciones de sexo, actividad y objetivo."
  });

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  }

  function toNumber(value) {
    if (value === "" || value === null || value === undefined) return NaN;
    return Number(value);
  }

  function inRange(value, range) {
    return Number.isFinite(value) && value >= range[0] && value <= range[1];
  }

  function clamp(value, range) {
    return Math.min(range[1], Math.max(range[0], value));
  }

  /**
   * Valida un perfil y devuelve un mensaje de error o cadena vacía.
   * Acepta números o cadenas numéricas (formularios HTML).
   */
  function validateProfile(profile) {
    if (!profile || typeof profile !== "object") return MESSAGES.selection;
    const weight = toNumber(profile.weight);
    const height = toNumber(profile.height);
    const age = toNumber(profile.age);
    const activity = toNumber(profile.activity);

    if (!inRange(weight, LIMITS.weight)) return MESSAGES.weight;
    if (!inRange(height, LIMITS.height)) return MESSAGES.height;
    if (!Number.isInteger(age) || !inRange(age, LIMITS.age)) return MESSAGES.age;
    if (!["male", "female"].includes(String(profile.sex)) || !inRange(activity, LIMITS.activity) || !Object.prototype.hasOwnProperty.call(GOAL_FACTORS, profile.goal)) {
      return MESSAGES.selection;
    }
    return "";
  }

  /**
   * Calcula TMB (Mifflin–St Jeor), TDEE, calorías objetivo y macros.
   * Lanza RangeError si el perfil no es válido.
   */
  function calculateTargets(profile) {
    const error = validateProfile(profile);
    if (error) throw new RangeError(error);

    const weight = toNumber(profile.weight);
    const height = toNumber(profile.height);
    const age = toNumber(profile.age);
    const activity = toNumber(profile.activity);
    const goal = String(profile.goal);
    const sex = String(profile.sex);

    const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === "male" ? 5 : -161);
    const tdee = bmr * activity;
    const calories = Math.round(tdee * GOAL_FACTORS[goal]);
    const protein = Math.round(Math.min(weight * PROTEIN_PER_KG[goal], calories * 0.35 / 4));
    const fatGuidance = {
      lose: { minPerKg: 0.6, maxPerKg: Infinity, maxEnergyShare: 0.35, text: "Mínimo: 20% de las calorías y 0,6 g/kg; máximo orientativo: 35% de las calorías" },
      maintain: { minPerKg: 0.8, maxPerKg: 1.1, maxEnergyShare: 0.30, text: "Referencia: 20–30% de las calorías y 0,8–1,1 g/kg" },
      gain: { minPerKg: 0.8, maxPerKg: 1.2, maxEnergyShare: 0.35, text: "Referencia: 20–35% de las calorías y 0,8–1,2 g/kg" }
    }[goal];
    const fatMin = Math.max(calories * 0.20 / 9, weight * fatGuidance.minPerKg);
    const fatMax = Math.min(calories * fatGuidance.maxEnergyShare / 9, weight * fatGuidance.maxPerKg);
    // If the energy and weight ranges do not overlap for an unusual profile, honor the energy bounds.
    const fat = Math.round(fatMax >= fatMin ? (fatMin + fatMax) / 2 : calories * 0.25 / 9);
    const carbs = Math.max(0, (calories - protein * 4 - fat * 9) / 4);

    return {
      bmr,
      tdee,
      calories,
      calorieTarget: calories,
      targetCalories: calories,
      protein,
      proteinGuidance: goal === "lose" ? "Objetivo orientativo: ≈2 g/kg, limitado al 35% de energía" : goal === "maintain" ? "Rango de referencia: 0,8–1,6 g/kg; objetivo: 1,2 g/kg" : "Rango de referencia: 0,8–1,6 g/kg; objetivo: 1,6 g/kg",
      fat,
      fatGuidance: fatGuidance.text,
      carbs,
      goal,
      sex,
      activity,
      weight,
      height,
      age
    };
  }

  /**
   * Nutrientes de una porción. `food` usa valores por 100 g:
   * { protein, carbs, fat, calories }.
   */
  function nutrientsForFood(food, grams) {
    const portion = Math.max(0, toNumber(grams) || 0) / 100;
    const safe = food && typeof food === "object" ? food : {};
    return {
      protein: Math.max(0, toNumber(safe.protein) || 0) * portion,
      carbs: Math.max(0, toNumber(safe.carbs) || 0) * portion,
      fat: Math.max(0, toNumber(safe.fat) || 0) * portion,
      calories: Math.max(0, toNumber(safe.calories) || 0) * portion
    };
  }

  /**
   * Suma entradas de diario.
   * @param {Array} entries
   * @param {(entry:any)=>any} resolveFood
   */
  function sumEntries(entries, resolveFood) {
    const totals = { protein: 0, carbs: 0, fat: 0, calories: 0 };
    if (!Array.isArray(entries) || typeof resolveFood !== "function") return totals;
    for (const entry of entries) {
      const food = resolveFood(entry);
      if (!food) continue;
      const grams = clamp(toNumber(entry && entry.grams) || 0, [0, LIMITS.grams[1]]);
      const nutrients = nutrientsForFood(food, grams);
      totals.protein += nutrients.protein;
      totals.carbs += nutrients.carbs;
      totals.fat += nutrients.fat;
      totals.calories += nutrients.calories;
    }
    return totals;
  }

  const api = Object.freeze({
    ACTIVITY_FACTORS,
    GOAL_FACTORS,
    PROTEIN_PER_KG,
    LIMITS,
    MESSAGES,
    normalize,
    toNumber,
    inRange,
    clamp,
    validateProfile,
    calculateTargets,
    nutrientsForFood,
    sumEntries
  });

  root.NutritionEngine = api;
})(typeof window !== "undefined" ? window : globalThis);

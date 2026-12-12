/*
 * Camino del Poder · sistema de gamificación de hábitos de Zona de Poder.
 *
 * - XP y 10 niveles con mapa interactivo.
 * - Logros e insignias desbloqueables.
 * - Rachas de días consecutivos.
 * - Avatar evolutivo, partículas, animaciones y sonidos opcionales (WebAudio).
 * - Persistencia en localStorage por identidad y sincronización opcional con
 *   Supabase mediante user_metadata (el mismo patrón que la nutrición).
 *
 * El módulo no depende de frameworks y se puede montar varias veces: cada
 * elemento con [data-camino-mount] recibe la misma interfaz conectada a un
 * único estado en memoria.
 */
(() => {
  "use strict";

  const VERSION = 1;
  const STORAGE_PREFIX = "zp_camino_state_v1_";
  const GUEST_ID = "invitado";
  const MAX_DAYS = 366;
  const MISSION_XP = 15;

  const HABITS = [
    { id: "sleep", name: "Dormir correctamente", icon: "🌙", xp: 20, kind: "toggle", hint: "Descanso reparador de 7–9 horas." },
    { id: "water", name: "Tomar agua", icon: "💧", xp: 5, kind: "counter", max: 8, hint: "8 vasos al día · 5 XP por vaso." },
    { id: "breakfast", name: "Cumplir desayuno", icon: "🍳", xp: 15, kind: "toggle", hint: "Desayuno completo y equilibrado." },
    { id: "midmorning", name: "Cumplir media mañana", icon: "🥜", xp: 15, kind: "toggle", hint: "Snack saludable de media mañana." },
    { id: "lunch", name: "Cumplir almuerzo", icon: "🥗", xp: 15, kind: "toggle", hint: "Almuerzo con proteína y vegetales." },
    { id: "snack", name: "Cumplir merienda", icon: "🍎", xp: 15, kind: "toggle", hint: "Merienda ligera y consciente." },
    { id: "dinner", name: "Cumplir cena", icon: "🍲", xp: 15, kind: "toggle", hint: "Cena ligera y a buena hora." },
    { id: "training", name: "Completar entrenamiento", icon: "🏋️", xp: 40, kind: "toggle", hint: "Sesión terminada con técnica y constancia." },
    { id: "weight", name: "Registrar peso", icon: "⚖️", xp: 10, kind: "value", value: "number", unit: "kg", min: 20, max: 400, hint: "Anota tu peso para ver la tendencia." },
    { id: "recovery", name: "Registrar recuperación", icon: "🛌", xp: 10, kind: "value", value: "scale", options: ["Muy baja", "Baja", "Media", "Alta", "Óptima"], hint: "¿Cómo sientes tu recuperación?" },
    { id: "mood", name: "Registrar estado de ánimo", icon: "😊", xp: 10, kind: "value", value: "mood", options: ["😞", "😕", "😐", "🙂", "😄"], labels: ["Bajo", "Distraído", "Neutro", "Bien", "Imparable"], hint: "¿Cómo te sientes hoy?" }
  ];

  const LEVELS = [
    { level: 1, name: "Principiante", min: 0, color: "#38bdf8", glow: "#0ea5e9", icon: "🌱", motto: "Todo campeón fue una vez principiante. Da el primer paso." },
    { level: 2, name: "Disciplina", min: 150, color: "#22d3ee", glow: "#06b6d4", icon: "⏱️", motto: "La disciplina vence al talento cuando el talento no se esfuerza." },
    { level: 3, name: "Constancia", min: 400, color: "#34d399", glow: "#10b981", icon: "🔁", motto: "Repetir lo correcto, incluso los días difíciles." },
    { level: 4, name: "Fortaleza", min: 800, color: "#a3e635", glow: "#84cc16", icon: "🛡️", motto: "Tu cuerpo y tu mente se vuelven un escudo." },
    { level: 5, name: "Resistencia", min: 1400, color: "#facc15", glow: "#eab308", icon: "🔥", motto: "Aguantas más de lo que creías posible." },
    { level: 6, name: "Rendimiento", min: 2200, color: "#fb923c", glow: "#f97316", icon: "⚡", motto: "Cada repetición cuenta. Cada hábito suma." },
    { level: 7, name: "Alto Rendimiento", min: 3200, color: "#f87171", glow: "#ef4444", icon: "🚀", motto: "El estándar eres tú, mejorando cada día." },
    { level: 8, name: "Elite", min: 4500, color: "#f472b6", glow: "#ec4899", icon: "💎", motto: "Pocos llegan. Tú ya estás aquí." },
    { level: 9, name: "Campeón", min: 6000, color: "#a78bfa", glow: "#8b5cf6", icon: "👑", motto: "El trono se gana con constancia, no con suerte." },
    { level: 10, name: "Zona de Poder", min: 8000, color: "#fbbf24", glow: "#f59e0b", icon: "🌟", motto: "Tu máximo poder: hábitos que se vuelven identidad." }
  ];

  const ACHIEVEMENTS = [
    { id: "first-step", name: "Primer paso", icon: "⚡", description: "Completa tu primer hábito.", test: (c) => c.totalHabits >= 1 },
    { id: "streak-3", name: "En llamas", icon: "🔥", description: "Mantén 3 días consecutivos.", test: (c) => c.streak >= 3 },
    { id: "streak-7", name: "Semana perfecta", icon: "🗓️", description: "Mantén 7 días consecutivos.", test: (c) => c.streak >= 7 },
    { id: "streak-14", name: "Imparable", icon: "🚀", description: "Mantén 14 días consecutivos.", test: (c) => c.streak >= 14 },
    { id: "streak-30", name: "Leyenda", icon: "👑", description: "Mantén 30 días consecutivos.", test: (c) => c.streak >= 30 },
    { id: "perfect-day", name: "Día perfecto", icon: "💯", description: "Completa los 11 hábitos en un día.", test: (c) => c.perfectDays >= 1 },
    { id: "hydrated", name: "Hidratación total", icon: "🌊", description: "Bebe 8 vasos de agua en un día.", test: (c) => c.waterFullDays >= 1 },
    { id: "meals-5", name: "Nutrición al día", icon: "🥗", description: "Cumple las 5 comidas en un día.", test: (c) => c.mealFullDays >= 1 },
    { id: "training-5", name: "En forma", icon: "🏋️", description: "Completa 5 entrenamientos.", test: (c) => c.trainingDays >= 5 },
    { id: "weigh-7", name: "Báscula constante", icon: "⚖️", description: "Registra tu peso 7 días.", test: (c) => c.weightDays >= 7 },
    { id: "recovery-7", name: "Recuperación pro", icon: "🛌", description: "Registra recuperación 7 días.", test: (c) => c.recoveryDays >= 7 },
    { id: "mood-7", name: "Mentalidad fuerte", icon: "🧠", description: "Registra tu ánimo 7 días.", test: (c) => c.moodDays >= 7 },
    { id: "xp-1000", name: "Mil de poder", icon: "💎", description: "Acumula 1.000 XP.", test: (c) => c.xp >= 1000 },
    { id: "xp-5000", name: "Coloso", icon: "🏆", description: "Acumula 5.000 XP.", test: (c) => c.xp >= 5000 },
    { id: "level-5", name: "Resistencia", icon: "🛡️", description: "Alcanza el nivel 5.", test: (c) => c.level >= 5 },
    { id: "level-10", name: "Zona de Poder", icon: "🌟", description: "Alcanza el nivel máximo.", test: (c) => c.level >= 10 }
  ];

  const BADGES = [
    { id: "spark", name: "Chispa", icon: "✦", rarity: "común", description: "Gana tus primeros XP.", test: (c) => c.xp > 0 },
    { id: "bronze", name: "Bronce", icon: "🥉", rarity: "común", description: "Alcanza el nivel 3.", test: (c) => c.level >= 3 },
    { id: "silver", name: "Plata", icon: "🥈", rarity: "raro", description: "Alcanza el nivel 5.", test: (c) => c.level >= 5 },
    { id: "gold", name: "Oro", icon: "🥇", rarity: "raro", description: "Alcanza el nivel 7.", test: (c) => c.level >= 7 },
    { id: "diamond", name: "Diamante", icon: "💎", rarity: "épico", description: "Alcanza el nivel 9.", test: (c) => c.level >= 9 },
    { id: "power", name: "Poder Supremo", icon: "👑", rarity: "legendario", description: "Llega a Zona de Poder.", test: (c) => c.level >= 10 },
    { id: "flame", name: "Llama eterna", icon: "🔥", rarity: "épico", description: "Racha de 7 días.", test: (c) => c.streak >= 7 },
    { id: "warrior", name: "Guerrero", icon: "⚔️", rarity: "común", description: "100 hábitos completados.", test: (c) => c.totalHabits >= 100 },
    { id: "titan", name: "Titán", icon: "🛡️", rarity: "épico", description: "500 hábitos completados.", test: (c) => c.totalHabits >= 500 },
    { id: "perfect", name: "Perfección", icon: "💯", rarity: "legendario", description: "Completa un día perfecto.", test: (c) => c.perfectDays >= 1 }
  ];

  const HABIT_BY_ID_INITIAL = new Map(HABITS.map((habit) => [habit.id, habit]));
  const HABIT_COLORS = {
    sleep: "#818cf8", water: "#38bdf8", breakfast: "#fbbf24", midmorning: "#f59e0b",
    lunch: "#34d399", snack: "#a3e635", dinner: "#fb7185", training: "#ff2a85",
    weight: "#22d3ee", recovery: "#a78bfa", mood: "#facc15"
  };

  /* Lista de hábitos activa: por defecto la base, o la configurada por el entrenador. */
  let activeHabits = HABITS;
  let HABIT_BY_ID = new Map(HABIT_BY_ID_INITIAL);

  function isActiveHabit(habit) {
    return habit.active !== false;
  }

  function visibleHabits() {
    return activeHabits.filter(isActiveHabit);
  }

  function normalizeHabit(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = String(raw.id || "").trim();
    if (!id) return null;
    const kind = ["toggle", "counter", "value"].includes(raw.kind) ? raw.kind : "toggle";
    return {
      id,
      name: String(raw.name || "Hábito").slice(0, 60),
      icon: String(raw.icon || "⚡").slice(0, 8),
      xp: clamp(Math.round(Number(raw.xp) || 10), 1, 500),
      kind,
      active: raw.active !== false,
      hint: String(raw.hint || "Hábito personalizado de tu entrenador.").slice(0, 160),
      max: Number.isFinite(Number(raw.max)) ? Number(raw.max) : 1,
      value: raw.value,
      min: raw.min,
      options: Array.isArray(raw.options) ? raw.options.slice(0, 10) : undefined,
      labels: Array.isArray(raw.labels) ? raw.labels.slice(0, 10) : undefined,
      unit: raw.unit
    };
  }

  function setHabits(list) {
    if (!Array.isArray(list)) {
      activeHabits = HABITS;
    } else if (!list.length) {
      activeHabits = [];
    } else {
      activeHabits = list.map(normalizeHabit).filter(Boolean);
      if (!activeHabits.length) activeHabits = HABITS;
    }
    HABIT_BY_ID = new Map(activeHabits.map((habit) => [habit.id, habit]));
  }

  function getHabits() {
    return activeHabits.slice();
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades puras (exportadas para pruebas)                          */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateKey(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function shiftDay(key, delta) {
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day + delta);
    return dateKey(date);
  }

  function habitXp(habit, value) {
    if (!habit) return 0;
    if (habit.kind === "counter") {
      return clamp(Math.floor(Number(value) || 0), 0, habit.max) * habit.xp;
    }
    if (habit.kind === "value") {
      return value === undefined || value === null || value === "" ? 0 : habit.xp;
    }
    return value ? habit.xp : 0;
  }

  function xpForDay(record) {
    if (!record || typeof record !== "object") return 0;
    return activeHabits.reduce((sum, habit) => sum + habitXp(habit, record[habit.id]), 0);
  }

  function daysXp(days) {
    return Object.values(days || {}).reduce((sum, record) => sum + xpForDay(record), 0);
  }

  function totalXp(current) {
    const state = current || {};
    return daysXp(state.days) + Object.keys(state.missions || {}).length * MISSION_XP;
  }

  function levelFor(xp) {
    const value = Math.max(0, Number(xp) || 0);
    let found = LEVELS[0];
    for (const level of LEVELS) {
      if (value >= level.min) found = level;
    }
    return found;
  }

  function computeStreak(days, today = dateKey()) {
    const active = new Set(
      Object.entries(days || {})
        .filter(([, record]) => xpForDay(record) > 0)
        .map(([key]) => key)
    );
    let current = 0;
    let cursor = active.has(today) ? today : shiftDay(today, -1);
    while (active.has(cursor)) {
      current += 1;
      cursor = shiftDay(cursor, -1);
    }
    let best = 0;
    let run = 0;
    let previous = null;
    for (const key of [...active].sort()) {
      run = previous && shiftDay(previous, 1) === key ? run + 1 : 1;
      best = Math.max(best, run);
      previous = key;
    }
    return { current, best: Math.max(best, current) };
  }

  function summarize(current) {
    const state = current || {};
    const days = state.days || {};
    const xp = totalXp(state);
    const level = levelFor(xp);
    const streak = computeStreak(days);
    let totalHabits = 0;
    let perfectDays = 0;
    let waterFullDays = 0;
    let mealFullDays = 0;
    let trainingDays = 0;
    let weightDays = 0;
    let recoveryDays = 0;
    let moodDays = 0;
    const mealHabits = ["breakfast", "midmorning", "lunch", "snack", "dinner"];
    for (const record of Object.values(days)) {
      totalHabits += activeHabits.filter((habit) => habitXp(habit, record[habit.id]) > 0).length;
      const visible = visibleHabits();
      if (visible.length && visible.every((habit) => habitXp(habit, record[habit.id]) > 0)) perfectDays += 1;
      if (clamp(Number(record.water) || 0, 0, 8) >= 8) waterFullDays += 1;
      if (mealHabits.every((id) => Boolean(record[id]))) mealFullDays += 1;
      if (record.training) trainingDays += 1;
      if (record.weight !== undefined) weightDays += 1;
      if (record.recovery !== undefined) recoveryDays += 1;
      if (record.mood !== undefined) moodDays += 1;
    }
    return {
      xp,
      level,
      streak: streak.current,
      bestStreak: streak.best,
      totalHabits,
      perfectDays,
      waterFullDays,
      mealFullDays,
      trainingDays,
      weightDays,
      recoveryDays,
      moodDays,
      achievements: Object.keys(state.achievements || {}).length,
      badges: Object.keys(state.badges || {}).length
    };
  }

  /* ------------------------------------------------------------------ */
  /* Estado                                                            */
  /* ------------------------------------------------------------------ */

  function defaultState() {
    return { version: VERSION, days: {}, missions: {}, sound: true, achievements: {}, badges: {}, updatedAt: "" };
  }

  function unlockMap(value) {
    const result = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return result;
    for (const [key, stamp] of Object.entries(value)) {
      if (/^[a-z0-9-]{1,40}$/.test(key) && typeof stamp === "string") result[key] = stamp;
    }
    return result;
  }

  function sanitizeHabitValue(habit, value) {
    if (habit.kind === "counter") {
      const count = clamp(Math.floor(Number(value) || 0), 0, habit.max);
      return count || undefined;
    }
    if (habit.kind === "value") {
      if (habit.value === "number") {
        const number = Number(value);
        return Number.isFinite(number) && number >= habit.min && number <= habit.max
          ? Math.round(number * 10) / 10
          : undefined;
      }
      if (habit.value === "scale") {
        const number = Math.floor(Number(value));
        return number >= 1 && number <= 5 ? number : undefined;
      }
      if (habit.value === "mood") return habit.options.includes(value) ? value : undefined;
    }
    return value ? 1 : undefined;
  }

  function sanitizeDay(record) {
    const clean = {};
    activeHabits.forEach((habit) => {
      const value = sanitizeHabitValue(habit, record?.[habit.id]);
      if (value !== undefined) clean[habit.id] = value;
    });
    return clean;
  }

  function sanitizeState(raw) {
    const state = defaultState();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return state;
    const days = raw.days && typeof raw.days === "object" ? raw.days : {};
    Object.keys(days).sort().slice(-MAX_DAYS).forEach((key) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
      const record = sanitizeDay(days[key]);
      if (Object.keys(record).length) state.days[key] = record;
    });
    const missions = raw.missions && typeof raw.missions === "object" ? raw.missions : {};
    Object.entries(missions).forEach(([key, stamp]) => {
      if (/^[1-5]$/.test(key) && typeof stamp === "string") state.missions[key] = stamp;
    });
    state.sound = raw.sound !== false;
    state.achievements = unlockMap(raw.achievements);
    state.badges = unlockMap(raw.badges);
    state.updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : "";
    return state;
  }

  function mergeDay(primary, secondary) {
    const merged = { ...secondary, ...primary };
    merged.water = Math.max(Number(primary.water) || 0, Number(secondary.water) || 0) || undefined;
    return sanitizeDay(merged);
  }

  function mergeStates(local, remote) {
    if (!remote) return sanitizeState(local);
    if (!local || !local.updatedAt) return sanitizeState(remote);
    const localTime = Date.parse(local.updatedAt) || 0;
    const remoteTime = Date.parse(remote.updatedAt) || 0;
    const newer = remoteTime > localTime ? remote : local;
    const older = newer === remote ? local : remote;
    const merged = sanitizeState(newer);
    Object.entries(older.days || {}).forEach(([key, record]) => {
      merged.days[key] = merged.days[key] ? mergeDay(merged.days[key], record) : sanitizeDay(record);
    });
    merged.missions = { ...(older.missions || {}), ...(merged.missions || {}) };
    merged.achievements = { ...(older.achievements || {}), ...(merged.achievements || {}) };
    merged.badges = { ...(older.badges || {}), ...(merged.badges || {}) };
    return sanitizeState(merged);
  }

  function evaluateUnlocks(summary, current, silent) {
    const unlocked = [];
    const now = new Date().toISOString();
    ACHIEVEMENTS.forEach((achievement) => {
      if (current.achievements[achievement.id] || !achievement.test(summary)) return;
      current.achievements[achievement.id] = now;
      unlocked.push({ kind: "Logro desbloqueado", icon: achievement.icon, title: achievement.name, text: achievement.description, tone: "achievement" });
    });
    BADGES.forEach((badge) => {
      if (current.badges[badge.id] || !badge.test(summary)) return;
      current.badges[badge.id] = now;
      unlocked.push({ kind: "Nueva insignia", icon: badge.icon, title: badge.name, text: badge.description, tone: "badge" });
    });
    return silent ? [] : unlocked;
  }

  /* ------------------------------------------------------------------ */
  /* Instancia                                                         */
  /* ------------------------------------------------------------------ */

  let identity = GUEST_ID;
  let displayName = "Atleta";
  let ranking = [];
  let state = defaultState();
  let saveRemote = null;
  let saveTimer = 0;
  let lastSummary = summarize(state);
  let mountSeq = 0;
  const ui = { openHabit: null, selectedLevel: null };
  const mounts = [];

  function storage() {
    try { return window.localStorage || null; } catch { return null; }
  }

  function storageKey() {
    return `${STORAGE_PREFIX}${encodeURIComponent(identity)}`;
  }

  function readLocal() {
    const store = storage();
    if (!store) return defaultState();
    try { return sanitizeState(JSON.parse(store.getItem(storageKey()) || "null")); }
    catch { return defaultState(); }
  }

  function writeLocal() {
    const store = storage();
    if (!store) return;
    try { store.setItem(storageKey(), JSON.stringify(sanitizeState(state))); }
    catch { /* El estado en memoria sigue funcionando si el almacenamiento está lleno. */ }
  }

  function dispatchUpdate() {
    try { window.dispatchEvent(new window.CustomEvent("zp:camino-updated")); }
    catch { /* Entornos sin DOM (pruebas). */ }
  }

  function queueRemoteSave(delay = 700) {
    if (!saveRemote || typeof window === "undefined") return;
    if (saveTimer) window.clearTimeout(saveTimer);
    const saver = saveRemote;
    const snapshot = sanitizeState(state);
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      Promise.resolve().then(() => saver(snapshot)).catch(() => { /* Se reintenta en el próximo cambio. */ });
    }, delay);
  }

  /* ------------------------------------------------------------------ */
  /* Sonido (opcional)                                                  */
  /* ------------------------------------------------------------------ */

  let audioContext = null;

  function audio() {
    if (!state.sound || typeof window === "undefined") return null;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioContext) audioContext = new AudioCtor();
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      return audioContext;
    } catch { return null; }
  }

  function tone(frequency, start, duration, type, volume) {
    const context = audio();
    if (!context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = context.currentTime + start;
      oscillator.type = type || "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume || 0.07, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.03);
    } catch { /* Audio bloqueado por el navegador. */ }
  }

  const sfx = {
    habit() { tone(660, 0, 0.16, "sine", 0.06); tone(990, 0.07, 0.22, "sine", 0.05); },
    water() { tone(520, 0, 0.12, "triangle", 0.05); },
    achievement() { tone(880, 0, 0.14, "sine", 0.06); tone(1320, 0.1, 0.3, "sine", 0.05); },
    levelUp() { [523, 659, 784, 1047].forEach((frequency, index) => tone(frequency, index * 0.11, 0.32, "triangle", 0.08)); }
  };

  /* ------------------------------------------------------------------ */
  /* Efectos visuales globales                                          */
  /* ------------------------------------------------------------------ */

  function reducedMotion() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
    catch { return false; }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[character]));
  }

  function formatXp(value) {
    return Math.round(Number(value) || 0).toLocaleString("es-EC");
  }

  function fxLayer() {
    if (typeof document === "undefined" || !document.body) return null;
    let layer = document.getElementById("cdp-fx");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.id = "cdp-fx";
    layer.innerHTML = `
      <div class="cdp-toasts" role="status" aria-live="polite" aria-atomic="false"></div>
      <div class="cdp-levelup" role="dialog" aria-modal="true" aria-labelledby="cdp-levelup-title" hidden>
        <div class="cdp-levelup-card">
          <div class="cdp-levelup-emblem" data-levelup-emblem aria-hidden="true"></div>
          <span class="cdp-levelup-kicker">NIVEL ALCANZADO</span>
          <span class="cdp-levelup-number" data-levelup-number>2</span>
          <h2 id="cdp-levelup-title" data-levelup-name>Disciplina</h2>
          <p>Tu constancia desbloqueó una nueva cumbre del Camino del Poder.</p>
          <div class="cdp-levelup-stars" aria-hidden="true">${"★".repeat(10)}</div>
          <button type="button" class="cdp-levelup-close" data-levelup-close>Continuar el camino</button>
        </div>
      </div>`;
    document.body.append(layer);
    layer.addEventListener("click", (event) => {
      if (event.target.closest("[data-levelup-close]")) closeLevelUp();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeLevelUp();
    });
    return layer;
  }

  function burstAt(x, y, color) {
    if (reducedMotion()) return;
    const layer = fxLayer();
    if (!layer) return;
    const burst = document.createElement("span");
    burst.className = "cdp-burst";
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    burst.style.setProperty("--burst-color", color || "#a855f7");
    for (let index = 0; index < 12; index += 1) {
      const particle = document.createElement("i");
      const angle = (Math.PI * 2 * index) / 12 + Math.random() * 0.4;
      const distance = 44 + Math.random() * 48;
      particle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
      particle.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
      particle.style.setProperty("--delay", `${Math.random() * 60}ms`);
      burst.append(particle);
    }
    layer.append(burst);
    window.setTimeout(() => burst.remove(), 900);
  }

  function floatXp(x, y, amount) {
    if (reducedMotion()) return;
    const layer = fxLayer();
    if (!layer || !amount) return;
    const label = document.createElement("span");
    label.className = "cdp-xp-float";
    label.textContent = `+${amount} XP`;
    label.style.left = `${x}px`;
    label.style.top = `${y}px`;
    layer.append(label);
    window.setTimeout(() => label.remove(), 1100);
  }

  function toast(item) {
    if (reducedMotion()) {
      /* Aun sin animación el aviso se muestra brevemente. */
    }
    const layer = fxLayer();
    if (!layer) return;
    const stack = layer.querySelector(".cdp-toasts");
    const element = document.createElement("div");
    element.className = `cdp-toast is-${item.tone || "achievement"}`;
    element.innerHTML = `<span class="cdp-toast-icon" aria-hidden="true">${escapeHtml(item.icon)}</span><div><small>${escapeHtml(item.kind)}</small><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.text)}</span></div>`;
    stack.append(element);
    void element.offsetWidth;
    element.classList.add("is-in");
    window.setTimeout(() => {
      element.classList.remove("is-in");
      window.setTimeout(() => element.remove(), 420);
    }, 4200);
  }

  function showLevelUp(levelInfo) {
    const layer = fxLayer();
    if (!layer) return;
    const modal = layer.querySelector(".cdp-levelup");
    modal.style.setProperty("--level-color", levelInfo.color);
    modal.querySelector("[data-levelup-number]").textContent = String(levelInfo.level);
    modal.querySelector("[data-levelup-name]").textContent = levelInfo.name;
    const emblem = modal.querySelector("[data-levelup-emblem]");
    if (emblem) emblem.innerHTML = avatarSvg(levelInfo, "levelup");
    modal.hidden = false;
    void modal.offsetWidth;
    modal.classList.add("is-open");
    sfx.levelUp();
    modal.querySelector("[data-levelup-close]")?.focus({ preventScroll: true });
  }

  function closeLevelUp() {
    if (typeof document === "undefined") return;
    const modal = document.querySelector("#cdp-fx .cdp-levelup");
    if (!modal || modal.hidden) return;
    modal.classList.remove("is-open");
    window.setTimeout(() => { modal.hidden = true; }, reducedMotion() ? 0 : 260);
  }

  /* ------------------------------------------------------------------ */
  /* Cambios de estado                                                 */
  /* ------------------------------------------------------------------ */

  function commit(options = {}) {
    const before = lastSummary;
    state.updatedAt = new Date().toISOString();
    const after = summarize(state);
    const unlocked = evaluateUnlocks(after, state, Boolean(options.silent));
    lastSummary = after;
    writeLocal();
    renderAll();
    dispatchUpdate();
    queueRemoteSave();
    if (options.silent || typeof document === "undefined") return;
    if (options.amount > 0) {
      const x = options.x || 0;
      const y = options.y || 0;
      floatXp(x, y, options.amount);
      burstAt(x, y, after.level.color);
      if (options.tone === "water") sfx.water();
      else sfx.habit();
    }
    unlocked.slice(0, 3).forEach((item, index) => {
      window.setTimeout(() => { toast(item); sfx.achievement(); }, 260 + index * 380);
    });
    if (after.level.level > before.level.level) {
      window.setTimeout(() => showLevelUp(after.level), 420);
    }
  }

  function eventPoint(event) {
    if (event && (event.clientX || event.clientY)) return { x: event.clientX, y: event.clientY };
    const target = event?.target?.closest?.(".cdp-habit, .cdp-node, .cdp-habit-action") || event?.target;
    const rect = target?.getBoundingClientRect?.();
    if (!rect) return { x: 0, y: 0 };
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function setHabit(id, value, event) {
    const habit = HABIT_BY_ID.get(id);
    if (!habit) return;
    const today = dateKey();
    const record = { ...(state.days[today] || {}) };
    const before = habitXp(habit, record[id]);
    if (value === undefined || value === null) delete record[id];
    else record[id] = value;
    const after = habitXp(habit, record[id]);
    if (Object.keys(record).length) state.days[today] = record;
    else delete state.days[today];
    const point = eventPoint(event);
    commit({ amount: Math.max(0, after - before), x: point.x, y: point.y, tone: id });
  }

  function toggleSound() {
    state.sound = !state.sound;
    state.updatedAt = new Date().toISOString();
    writeLocal();
    renderAll();
    queueRemoteSave();
    if (state.sound) sfx.habit();
    dispatchUpdate();
  }

  function setRoutineMission(day, checked, source) {
    const key = String(day);
    if (!/^[1-5]$/.test(key)) return;
    if (checked) state.missions[key] = new Date().toISOString();
    else delete state.missions[key];
    const point = eventPoint({ target: source || document.querySelector(".habit-day-check")?.closest?.(".habit-day") });
    commit({ amount: checked ? MISSION_XP : 0, x: point.x, y: point.y, tone: "mission" });
  }

  function getRoutineMission(day) {
    return Boolean(state.missions[String(day)]);
  }

  /* ------------------------------------------------------------------ */
  /* Plantillas                                                        */
  /* ------------------------------------------------------------------ */

  function habitLabel(habit, value) {
    if (value === undefined || value === null || value === "") return "";
    if (habit.kind === "counter") return `${clamp(Number(value) || 0, 0, habit.max)}/${habit.max} vasos`;
    if (habit.value === "number") return `${Number(value).toLocaleString("es-EC", { maximumFractionDigits: 1 })} ${habit.unit}`;
    if (habit.value === "scale") return habit.options[clamp(Number(value), 1, 5) - 1] || "";
    if (habit.value === "mood") {
      const index = habit.options.indexOf(value);
      return `${value} ${index >= 0 ? habit.labels[index] : ""}`.trim();
    }
    return String(value);
  }

  function avatarSvg(level, uid) {
    const rings = Math.min(3, Math.ceil(level.level / 3));
    const stars = Math.min(10, level.level);
    const wings = level.level >= 5;
    const crown = level.level >= 9;
    const starMarkup = Array.from({ length: stars }, (_, index) => {
      const ratio = stars === 1 ? 0.5 : index / (stars - 1);
      const angle = ((200 + 140 * ratio) * Math.PI) / 180;
      const x = 70 + 60 * Math.cos(angle);
      const y = 70 + 60 * Math.sin(angle);
      return `<circle class="cdp-avatar-star" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.1" style="--star-i:${index}"/>`;
    }).join("");
    return `
      <svg class="cdp-avatar-svg" viewBox="0 0 140 140" role="img" aria-label="Avatar de poder, nivel ${level.level}: ${escapeHtml(level.name)}">
        <defs>
          <linearGradient id="cdp-shield-${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="${level.color}"/>
            <stop offset=".55" stop-color="${level.glow}"/>
            <stop offset="1" stop-color="#0b1020"/>
          </linearGradient>
          <radialGradient id="cdp-aura-${uid}">
            <stop offset="0" stop-color="${level.glow}" stop-opacity=".55"/>
            <stop offset="1" stop-color="${level.glow}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="70" cy="70" r="68" fill="url(#cdp-aura-${uid})" class="cdp-avatar-aura"/>
        ${Array.from({ length: rings }, (_, index) => `<circle class="cdp-avatar-ring" cx="70" cy="70" r="${52 + index * 7}" style="--ring-i:${index}"/>`).join("")}
        ${wings ? `<path class="cdp-avatar-wing" d="M24 80 C8 64 5 45 13 30 C28 43 36 57 36 73 Z"/><path class="cdp-avatar-wing" d="M116 80 C132 64 135 45 127 30 C112 43 104 57 104 73 Z"/>` : ""}
        <path class="cdp-avatar-shield" d="M70 16 L108 32 V64 C108 90 92 108 70 120 C48 108 32 90 32 64 V32 Z" fill="url(#cdp-shield-${uid})"/>
        <path class="cdp-avatar-bolt" d="M76 38 L54 72 H67 L62 100 L90 62 H75 Z"/>
        ${starMarkup}
        ${crown ? `<path class="cdp-avatar-crown" d="M48 30 L56 16 L64 26 L70 12 L76 26 L84 16 L92 30 Z"/>` : ""}
      </svg>`;
  }

  /*
   * Personaje evolutivo: gana masa muscular, accesorios y aura con cada nivel.
   * Se dibuja como silueta de energía para mantener un look de videojuego.
   */
  function powerCharacterSvg(level, uid) {
    const rank = level.level;
    const mass = (rank - 1) / 9;
    const x = 80;
    const shoulder = 23 + mass * 19;
    const waist = 11 + mass * 5;
    const armW = 6.5 + mass * 5.5;
    const legW = 10 + mass * 5;
    const headR = 11 + mass * 2;
    const fistR = armW * 0.62;
    const shoulderY = 64;
    const hipY = 118;
    const footY = 186;
    const fistY = 126;
    const leftS = x - shoulder;
    const rightS = x + shoulder;
    const leftF = leftS - 4;
    const rightF = rightS + 4;
    const hasBand = rank >= 2;
    const hasWraps = rank >= 3;
    const hasBelt = rank >= 4;
    const hasPauldron = rank >= 5;
    const doublePauldron = rank >= 6;
    const hasCape = rank >= 7;
    const glowingEyes = rank >= 8;
    const hasCrown = rank >= 9;
    const maxAura = rank >= 10;
    const flameBase = fistY - 2;
    const flameTop = flameBase - (20 + rank * 2.4);
    const sparks = Array.from({ length: Math.min(8, rank) }, (_, index) => {
      const sx = 16 + ((index * 41 + rank * 13) % 128);
      const sy = 48 + ((index * 31 + rank * 7) % 128);
      return `<circle cx="${sx}" cy="${sy}" r="${(1 + (index % 3) * 0.5).toFixed(1)}" fill="${level.color}" opacity=".5"/>`;
    }).join("");
    return `<svg class="cdp-character-svg" viewBox="0 0 160 200" role="img" aria-label="Personaje nivel ${rank}: ${escapeHtml(level.name)}. Fuerza ${rank} de 10.">
      <defs>
        <linearGradient id="cdp-char-body-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2b4f9e"/><stop offset=".55" stop-color="#0d2258"/><stop offset="1" stop-color="#030a20"/>
        </linearGradient>
        <linearGradient id="cdp-char-armor-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${level.color}"/><stop offset="1" stop-color="${level.glow}" stop-opacity=".55"/>
        </linearGradient>
        <radialGradient id="cdp-char-aura-${uid}">
          <stop offset="0" stop-color="${level.color}" stop-opacity=".55"/><stop offset="1" stop-color="${level.color}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="cdp-char-cape-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${level.color}" stop-opacity=".9"/><stop offset="1" stop-color="#0b1a44" stop-opacity=".95"/>
        </linearGradient>
        <radialGradient id="cdp-char-flame-${uid}">
          <stop offset="0" stop-color="#fff7c2"/><stop offset=".45" stop-color="#fbbf24"/><stop offset="1" stop-color="#f97316" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <ellipse cx="${x}" cy="${footY + 6}" rx="${46 + mass * 14}" ry="7" fill="#020716" opacity=".85"/>
      <ellipse cx="${x}" cy="118" rx="${62 + rank * 1.6}" ry="${78 + rank}" fill="url(#cdp-char-aura-${uid})" opacity="${(0.16 + rank * 0.05).toFixed(2)}"/>
      ${rank >= 5 ? `<ellipse cx="${x}" cy="120" rx="60" ry="74" fill="none" stroke="${level.color}" stroke-opacity=".22" stroke-dasharray="3 6"/>` : ""}
      ${maxAura ? `<ellipse cx="${x}" cy="120" rx="72" ry="88" fill="none" stroke="#fbbf24" stroke-opacity=".4" stroke-dasharray="2 5"/>` : ""}
      ${sparks}

      ${hasCape ? `<path d="M ${leftS + 4} ${shoulderY} C ${leftS - 16} ${shoulderY + 48}, ${leftS - 10} ${hipY + 34}, ${x - 6} ${footY - 10} L ${x} ${footY - 20} L ${x + 6} ${footY - 10} C ${rightS + 10} ${hipY + 34}, ${rightS + 16} ${shoulderY + 48}, ${rightS - 4} ${shoulderY} Z" fill="url(#cdp-char-cape-${uid})" opacity=".85"/>` : ""}

      <path d="M ${x - waist + 1} ${hipY - 4} Q ${x - waist - 3} ${footY - 40}, ${x - waist - 6} ${footY - 10}" fill="none" stroke="url(#cdp-char-body-${uid})" stroke-width="${legW}" stroke-linecap="round"/>
      <path d="M ${x + waist - 1} ${hipY - 4} Q ${x + waist + 3} ${footY - 40}, ${x + waist + 6} ${footY - 10}" fill="none" stroke="url(#cdp-char-body-${uid})" stroke-width="${legW}" stroke-linecap="round"/>
      <ellipse cx="${x - waist - 6}" cy="${footY - 6}" rx="${legW * 0.72}" ry="5.5" fill="#0b2258" stroke="${level.color}" stroke-opacity=".35"/>
      <ellipse cx="${x + waist + 6}" cy="${footY - 6}" rx="${legW * 0.72}" ry="5.5" fill="#0b2258" stroke="${level.color}" stroke-opacity=".35"/>

      <path d="M ${leftS + 2} ${shoulderY + 4} Q ${leftS - 10} ${shoulderY + 24} ${leftF} ${fistY}" fill="none" stroke="url(#cdp-char-body-${uid})" stroke-width="${armW}" stroke-linecap="round"/>
      <path d="M ${rightS - 2} ${shoulderY + 4} Q ${rightS + 10} ${shoulderY + 24} ${rightF} ${fistY}" fill="none" stroke="url(#cdp-char-body-${uid})" stroke-width="${armW}" stroke-linecap="round"/>
      <circle cx="${leftS - 7}" cy="${shoulderY + 20}" r="${armW * 0.62}" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".25"/>
      <circle cx="${rightS + 7}" cy="${shoulderY + 20}" r="${armW * 0.62}" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".25"/>
      <circle cx="${leftF}" cy="${fistY}" r="${fistR}" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".45"/>
      <circle cx="${rightF}" cy="${fistY}" r="${fistR}" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".45"/>
      ${hasWraps ? `<rect x="${leftF - fistR}" y="${fistY - 2}" width="${fistR * 2}" height="4" rx="2" fill="${level.color}" opacity=".8"/><rect x="${rightF - fistR}" y="${fistY - 2}" width="${fistR * 2}" height="4" rx="2" fill="${level.color}" opacity=".8"/>` : ""}

      <path d="M ${leftS} ${shoulderY} C ${leftS - 2} ${shoulderY + 20}, ${x - waist - 4} ${hipY - 14}, ${x - waist} ${hipY} L ${x + waist} ${hipY} C ${x + waist + 4} ${hipY - 14}, ${rightS + 2} ${shoulderY + 20}, ${rightS} ${shoulderY} C ${x + shoulder * 0.55} ${shoulderY - 6}, ${x - shoulder * 0.55} ${shoulderY - 6}, ${leftS} ${shoulderY} Z" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".3" stroke-width="1.2"/>

      <path d="M ${x - waist - 3} ${hipY - 10} L ${x + waist + 3} ${hipY - 10} L ${x + waist - 2} ${hipY + 12} L ${x + 2} ${hipY + 12} L ${x} ${hipY - 2} L ${x - 2} ${hipY + 12} L ${x - waist + 2} ${hipY + 12} Z" fill="#071733" stroke="${level.color}" stroke-opacity=".3"/>
      ${hasBelt ? `<rect x="${x - waist - 3}" y="${hipY - 12}" width="${waist * 2 + 6}" height="6" rx="3" fill="url(#cdp-char-armor-${uid})"/><path d="M ${x} ${hipY - 15} L ${x + 5} ${hipY - 9} L ${x} ${hipY - 3} L ${x - 5} ${hipY - 9} Z" fill="#fbbf24"/>` : ""}

      <path d="M ${x + 2} 78 L ${x - 7} 94 H ${x - 1} L ${x - 4} 106 L ${x + 7} 89 H ${x + 1} Z" fill="url(#cdp-char-armor-${uid})"/>

      <circle cx="${x}" cy="44" r="${headR}" fill="url(#cdp-char-body-${uid})" stroke="${level.color}" stroke-opacity=".55"/>
      ${hasBand ? `<rect x="${x - headR}" y="40" width="${headR * 2}" height="4.5" fill="${level.color}" opacity=".85"/><path d="M ${x - headR} 44 L ${x - headR - 8} 50 L ${x - headR - 3} 51 Z" fill="${level.color}" opacity=".65"/>` : ""}
      ${glowingEyes ? `<rect x="${x - 6}" y="43" width="4.5" height="3" rx="1.5" fill="#fef08a"/><rect x="${x + 2}" y="43" width="4.5" height="3" rx="1.5" fill="#fef08a"/>` : `<path d="M ${x - 5} 45 H ${x + 5}" stroke="${level.color}" stroke-width="2" stroke-linecap="round" opacity=".45"/>`}
      ${hasCrown ? `<path d="M ${x - 9} 33 L ${x - 5} 24 L ${x} 31 L ${x + 5} 24 L ${x + 9} 33 Z" fill="#fbbf24"/>` : ""}

      ${hasPauldron ? `<circle cx="${leftS}" cy="${shoulderY - 1}" r="${7 + mass * 4}" fill="url(#cdp-char-armor-${uid})" stroke="#fbbf24" stroke-opacity=".35"/>` : ""}
      ${doublePauldron ? `<circle cx="${rightS}" cy="${shoulderY - 1}" r="${7 + mass * 4}" fill="url(#cdp-char-armor-${uid})" stroke="#fbbf24" stroke-opacity=".35"/>` : ""}

      <path d="M ${rightF} ${flameBase} C ${rightF - 10} ${flameBase - 12}, ${rightF + 3} ${flameTop - 8}, ${rightF - 2} ${flameTop} C ${rightF + 13} ${flameTop + 8}, ${rightF + 13} ${flameBase - 12}, ${rightF} ${flameBase} Z" fill="url(#cdp-char-flame-${uid})" class="cdp-char-flame"/>
      <path d="M ${rightF + 1} ${flameBase - 2} C ${rightF - 3} ${flameBase - 8}, ${rightF + 4} ${flameTop + 6}, ${rightF + 2} ${flameTop + 4} C ${rightF + 7} ${flameTop + 9}, ${rightF + 7} ${flameBase - 8}, ${rightF + 1} ${flameBase - 2} Z" fill="#fff7c2" opacity=".85"/>
    </svg>`;
  }

  function valueForm(habit, value) {
    if (habit.value === "number") {
      const current = value === undefined || value === null ? "" : Number(value);
      return `<form class="cdp-habit-form" data-weight-form>
        <label class="cdp-habit-form-label" for="cdp-weight-${habit.id}">Peso de hoy (kg)</label>
        <input id="cdp-weight-${habit.id}" data-focus-key="form-${habit.id}" data-weight-input type="number" inputmode="decimal" min="${habit.min}" max="${habit.max}" step="0.1" placeholder="Ej. 78.5" value="${current}">
        <button type="submit">Guardar</button>
        ${value !== undefined ? `<button type="button" class="cdp-habit-clear" data-habit-clear="${habit.id}">Quitar</button>` : ""}
      </form>`;
    }
    return `<div class="cdp-habit-form cdp-chips" role="group" aria-label="${escapeHtml(habit.name)}">
      ${habit.options.map((option, index) => {
        const optionValue = habit.value === "scale" ? index + 1 : option;
        const picked = habit.value === "scale" ? Number(value) === index + 1 : value === option;
        return `<button type="button" class="${picked ? "is-picked" : ""}" data-focus-key="pick-${habit.id}-${index}" data-habit-pick="${habit.id}" data-habit-value="${escapeHtml(optionValue)}" aria-pressed="${picked}">
          ${habit.value === "mood" ? `<span aria-hidden="true">${option}</span><small>${escapeHtml(habit.labels[index])}</small>` : escapeHtml(option)}
        </button>`;
      }).join("")}
    </div>`;
  }

  function habitCard(habit, record) {
    const value = record[habit.id];
    const done = habitXp(habit, value) > 0;
    const open = ui.openHabit === habit.id;
    const color = HABIT_COLORS[habit.id] || "#38bdf8";
    if (habit.kind === "counter") {
      const count = clamp(Number(value) || 0, 0, habit.max);
      return `<article class="cdp-habit ${count >= habit.max ? "is-done" : count > 0 ? "is-partial" : ""}" style="--habit-color:${color}" data-habit-card="${habit.id}">
        <span class="cdp-habit-icon" aria-hidden="true">${habit.icon}</span>
        <div class="cdp-habit-body">
          <strong>${escapeHtml(habit.name)}</strong>
          <small>${escapeHtml(habit.hint)}</small>
          <div class="cdp-water" role="img" aria-label="${count} de ${habit.max} vasos">${Array.from({ length: habit.max }, (_, index) => `<i class="${index < count ? "is-on" : ""}"></i>`).join("")}</div>
        </div>
        <div class="cdp-water-controls">
          <button type="button" data-focus-key="water-minus" data-water-step="-1" aria-label="Quitar un vaso" ${count <= 0 ? "disabled" : ""}>−</button>
          <span aria-hidden="true">${count}/${habit.max}</span>
          <button type="button" data-focus-key="water-plus" data-water-step="1" aria-label="Añadir un vaso" ${count >= habit.max ? "disabled" : ""}>+</button>
        </div>
      </article>`;
    }
    if (habit.kind === "value") {
      return `<article class="cdp-habit ${done ? "is-done" : ""} ${open ? "is-open" : ""}" style="--habit-color:${color}" data-habit-card="${habit.id}">
        <span class="cdp-habit-icon" aria-hidden="true">${habit.icon}</span>
        <div class="cdp-habit-body">
          <strong>${escapeHtml(habit.name)}</strong>
          <small>${done ? `${escapeHtml(habitLabel(habit, value))} · ${escapeHtml(habit.hint)}` : escapeHtml(habit.hint)}</small>
        </div>
        <button class="cdp-habit-action" type="button" data-focus-key="action-${habit.id}" data-habit-toggle="${habit.id}" aria-expanded="${open}">
          ${done ? escapeHtml(habitLabel(habit, value)) : `+${habit.xp} XP`}
        </button>
        ${open ? valueForm(habit, value) : ""}
      </article>`;
    }
    return `<article class="cdp-habit ${done ? "is-done" : ""}" style="--habit-color:${color}" data-habit-card="${habit.id}">
      <span class="cdp-habit-icon" aria-hidden="true">${habit.icon}</span>
      <div class="cdp-habit-body">
        <strong>${escapeHtml(habit.name)}</strong>
        <small>${escapeHtml(habit.hint)}</small>
      </div>
      <button class="cdp-habit-action" type="button" data-focus-key="action-${habit.id}" data-habit-toggle="${habit.id}" aria-pressed="${done}">
        ${done ? "✓ Hecho" : `+${habit.xp} XP`}
      </button>
    </article>`;
  }

  function smoothPath(points) {
    if (points.length < 2) return "";
    const commands = [`M ${points[0][0]} ${points[0][1]}`];
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      const midX = (previous[0] + current[0]) / 2;
      const midY = (previous[1] + current[1]) / 2;
      if (index === 1) commands.push(`L ${midX} ${midY}`);
      else commands.push(`Q ${previous[0]} ${previous[1]} ${midX} ${midY}`);
    }
    const last = points[points.length - 1];
    commands.push(`L ${last[0]} ${last[1]}`);
    return commands.join(" ");
  }

  /* Escenario del héroe: montañas, luna, lago y cristales flotantes. */
  function heroSceneSvg(uid) {
    const stars = Array.from({ length: 30 }, (_, index) => {
      const x = (index * 137 + 43) % 600;
      const y = (index * 61 + 17) % 170;
      const radius = index % 4 === 0 ? 1.7 : index % 3 === 0 ? 1.2 : 0.8;
      return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#dbeafe" opacity="${(0.2 + (index % 5) * 0.12).toFixed(2)}"/>`;
    }).join("");
    const crystals = [[82, 92, 11], [148, 150, 7], [520, 118, 9], [556, 176, 6], [440, 84, 6]]
      .map(([x, y, size], index) => `<path d="M${x} ${y - size} L${x + size * 0.62} ${y} L${x} ${y + size * 1.25} L${x - size * 0.62} ${y} Z" fill="#7dd3fc" opacity="${(0.28 + index * 0.08).toFixed(2)}"/>`)
      .join("");
    return `<svg class="cdp-scene-svg" viewBox="0 0 600 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="cdp-sky-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020824"/><stop offset=".55" stop-color="#06205a"/><stop offset="1" stop-color="#0a3a79"/></linearGradient>
        <linearGradient id="cdp-mtn-back-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b2a63"/><stop offset="1" stop-color="#030c2c"/></linearGradient>
        <linearGradient id="cdp-mtn-front-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#123a7a"/><stop offset="1" stop-color="#04102f"/></linearGradient>
        <radialGradient id="cdp-moon-${uid}"><stop offset="0" stop-color="#e0f2fe"/><stop offset=".55" stop-color="#93c5fd" stop-opacity=".7"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0"/></radialGradient>
        <radialGradient id="cdp-lake-${uid}"><stop offset="0" stop-color="#38bdf8" stop-opacity=".55"/><stop offset="1" stop-color="#0ea5e9" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="260" fill="url(#cdp-sky-${uid})"/>
      ${stars}
      <circle cx="468" cy="58" r="52" fill="url(#cdp-moon-${uid})" opacity=".55"/>
      <circle cx="468" cy="58" r="20" fill="#dbeafe" opacity=".9"/>
      <path d="M0 192 L74 116 L138 164 L216 82 L298 172 L378 102 L456 166 L536 122 L600 176 V260 H0 Z" fill="url(#cdp-mtn-back-${uid})" opacity=".85"/>
      <path d="M0 216 L66 162 L150 206 L238 142 L330 212 L418 152 L500 206 L568 166 L600 196 V260 H0 Z" fill="url(#cdp-mtn-front-${uid})"/>
      <ellipse cx="300" cy="240" rx="238" ry="28" fill="url(#cdp-lake-${uid})"/>
      <path d="M0 242 H600 V260 H0 Z" fill="#020818"/>
      ${crystals}
    </svg>`;
  }

  /* Cueva luminosa de cada nivel, con cristales que aumentan con el rango. */
  function caveSvg(level, uid) {
    const crystals = Math.min(5, 1 + Math.floor(level.level / 2));
    const crystalMarkup = Array.from({ length: crystals }, (_, index) => {
      const x = 30 + index * 17;
      const height = 10 + (index % 3) * 5;
      return `<path d="M${x} 93 L${x + 4} ${93 - height} L${x + 8} 93 Z" fill="${level.color}" opacity=".9"/>`;
    }).join("");
    return `<svg class="cdp-cave" viewBox="0 0 140 100" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="cdp-cave-glow-${uid}-${level.level}">
          <stop offset="0" stop-color="${level.color}" stop-opacity=".95"/>
          <stop offset=".5" stop-color="${level.glow}" stop-opacity=".45"/>
          <stop offset="1" stop-color="${level.glow}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="cdp-cave-rock-${uid}-${level.level}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#24427d"/><stop offset=".6" stop-color="#0d1d44"/><stop offset="1" stop-color="#050b22"/>
        </linearGradient>
      </defs>
      <ellipse cx="70" cy="64" rx="58" ry="34" fill="url(#cdp-cave-glow-${uid}-${level.level})" class="cdp-cave-glow"/>
      <path d="M4 94 C6 56 30 26 70 26 C110 26 134 56 136 94 Z" fill="url(#cdp-cave-rock-${uid}-${level.level})" stroke="#3b5c9e" stroke-opacity=".55" stroke-width="1.4"/>
      <path d="M32 94 C34 66 48 50 70 50 C92 50 106 66 108 94 Z" fill="url(#cdp-cave-glow-${uid}-${level.level})"/>
      <path d="M38 94 C40 72 52 58 70 58 C88 58 100 72 102 94 Z" fill="#03081c" opacity=".45"/>
      ${crystalMarkup}
      <ellipse cx="70" cy="95" rx="56" ry="4" fill="#020716" opacity=".9"/>
    </svg>`;
  }

  /* Parada del sendero: cueva + cartel de nivel + información. */
  function levelStop(item, index, current, xp, uid) {
    const status = item.level < current.level ? "done" : item.level === current.level ? "current" : "locked";
    const side = index % 2 === 0 ? "left" : "right";
    const unlocked = item.level <= current.level;
    const missing = Math.max(0, item.min - xp);
    const selected = ui.selectedLevel === item.level;
    const statusLabel = status === "done" ? "Superado" : status === "current" ? "En curso" : "Bloqueado";
    return `<article class="cdp-stop is-${status} is-${side}" style="--node-color:${item.color}">
      <div class="cdp-stop-art">
        <button class="cdp-cave-btn" type="button" data-map-node="${item.level}" data-focus-key="node-${item.level}" aria-expanded="${selected}" aria-label="Nivel ${item.level}: ${escapeHtml(item.name)}. ${statusLabel}">
          ${caveSvg(item, uid)}
          <span class="cdp-sign">NIVEL ${String(item.level).padStart(2, "0")}</span>
          ${status === "done" ? '<span class="cdp-stop-check" aria-hidden="true">★</span>' : ""}
        </button>
        ${status === "current" ? '<span class="cdp-here" aria-hidden="true"><i></i>TÚ ESTÁS AQUÍ</span>' : ""}
      </div>
      <div class="cdp-stop-info">
        <span class="cdp-stop-status">${statusLabel}</span>
        <strong>${escapeHtml(item.name)}</strong>
        <p>${escapeHtml(item.motto)}</p>
        <div class="cdp-stop-meta"><span>${formatXp(item.min)} XP</span>${unlocked ? "" : `<span>Faltan ${formatXp(missing)} XP</span>`}</div>
        ${selected ? `<div class="cdp-stop-detail">${unlocked ? "✓ Nivel desbloqueado" : "🔒 Sigue sumando XP para abrir esta cumbre"}${item.level === LEVELS.length ? " · Insignia legendaria: Poder Supremo" : ""}</div>` : ""}
      </div>
    </article>`;
  }

  function renderMount(root) {
    if (!root) return;
    const uid = root.dataset.caminoUid || (root.dataset.caminoUid = `m${++mountSeq}`);
    const focused = root.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    const summary = summarize(state);
    const level = summary.level;
    const next = LEVELS[level.level] || null;
    const inLevel = summary.xp - level.min;
    const span = next ? next.min - level.min : 1;
    const percent = next ? clamp((inLevel / span) * 100, 0, 100) : 100;
    const today = dateKey();
    const record = state.days[today] || {};
    const habits = visibleHabits();
    const doneToday = habits.filter((habit) => habitXp(habit, record[habit.id]) > 0).length;
    const dailyPercent = habits.length ? Math.round((doneToday / habits.length) * 100) : 0;
    const dateLabel = new Intl.DateTimeFormat("es-EC", { weekday: "long", day: "numeric", month: "long" })
      .format(new Date()).replace(/^./, (character) => character.toUpperCase());
    const trailPoints = [[50, 0], ...LEVELS.map((item, index) => [index % 2 === 0 ? 22 : 78, ((index + 0.5) / LEVELS.length) * 100]), [50, 100]];
    const trail = smoothPath(trailPoints);
    const donePercent = clamp(((level.level - 1) / (LEVELS.length - 1)) * 100, 0, 100);

    root.innerHTML = `
      <div class="cdp" style="--cdp-level:${level.color};--cdp-glow:${level.glow}">
        <header class="cdp-hero">
          <div class="cdp-hero-scene" aria-hidden="true">${heroSceneSvg(uid)}</div>
          <div class="cdp-hero-copy">
            <p class="cdp-kicker">UNA AVENTURA DE HÁBITOS</p>
            <h3 class="cdp-world-title">Camino del Poder</h3>
            <p class="cdp-world-sub">Forja tu mejor versión, un hábito a la vez.</p>
            <p class="cdp-player">${escapeHtml(displayName)}</p>
            <div class="cdp-hero-chips">
              <span class="cdp-chip cdp-chip-level">NIVEL ${level.level}</span>
              <span class="cdp-chip">${formatXp(summary.xp)} XP</span>
              <span class="cdp-chip">🔥 ${summary.streak} días</span>
              <span class="cdp-chip">🎯 ${dailyPercent}% hoy</span>
            </div>
            <div class="cdp-xp-meta">
              <strong>${formatXp(summary.xp)} XP</strong>
              <span>${next ? `${formatXp(next.min - summary.xp)} XP para ${escapeHtml(next.name)}` : "Nivel máximo alcanzado"}</span>
            </div>
            <div class="cdp-xpbar" role="progressbar" aria-label="Progreso al siguiente nivel" aria-valuemin="0" aria-valuemax="${next ? span : 1}" aria-valuenow="${Math.round(inLevel)}">
              <span class="cdp-xpbar-fill" style="width:${percent.toFixed(1)}%"></span>
            </div>
          </div>
          <div class="cdp-hero-avatar">
            <div class="cdp-character" data-tier="${level.level}">${powerCharacterSvg(level, uid)}</div>
            <div class="cdp-character-pips" role="img" aria-label="Fuerza ${level.level} de 10">
              ${Array.from({ length: 10 }, (_, index) => `<i class="${index < level.level ? "is-on" : ""}"></i>`).join("")}
            </div>
            <span class="cdp-level-chip">NIVEL ${level.level} · ${escapeHtml(level.name)}</span>
          </div>
        </header>

        <div class="cdp-stats">
          <div class="cdp-stat"><strong>${doneToday}/${habits.length}</strong><span>hábitos hoy</span></div>
          <div class="cdp-stat"><strong>${dailyPercent}%</strong><span>progreso diario</span></div>
          <div class="cdp-stat"><strong>${summary.totalHabits}</strong><span>hábitos totales</span></div>
          <div class="cdp-stat"><strong>${summary.achievements}/${ACHIEVEMENTS.length}</strong><span>logros</span></div>
          <div class="cdp-stat"><strong>${summary.badges}/${BADGES.length}</strong><span>insignias</span></div>
          <button class="cdp-sound" type="button" data-sound-toggle aria-pressed="${state.sound}" data-focus-key="sound">
            <span aria-hidden="true">${state.sound ? "🔊" : "🔇"}</span> Sonidos ${state.sound ? "activos" : "apagados"}
          </button>
        </div>

        <div class="cdp-layout">
          <section class="cdp-card cdp-habits-card" aria-labelledby="cdp-habits-${uid}">
            <div class="cdp-card-head">
              <div><span class="cdp-eyebrow">MISIÓN DIARIA</span><h4 id="cdp-habits-${uid}">Hábitos de hoy</h4></div>
              <span class="cdp-pill">${doneToday}/${habits.length} completados</span>
            </div>
            <p class="cdp-date">${escapeHtml(dateLabel)} · Los hábitos se reinician cada día.</p>
            <div class="cdp-habit-grid">
              ${habits.length
                ? habits.map((habit) => habitCard(habit, record)).join("")
                : `<p class="cdp-empty">Tu entrenador todavía no configuró hábitos para ti. Mientras tanto puedes disfrutar del mapa y tus logros.</p>`}
            </div>
            <p class="cdp-bonus"><span aria-hidden="true">🎁</span> Bonus: cada día de la rutina de bienestar completado suma <strong>${MISSION_XP} XP</strong> extra.</p>
          </section>

          <section class="cdp-card cdp-map-card" aria-labelledby="cdp-map-${uid}">
            <div class="cdp-card-head">
              <div><span class="cdp-eyebrow">MAPA DE LA AVENTURA</span><h4 id="cdp-map-${uid}">Las 10 cumbres del poder</h4></div>
              <span class="cdp-pill">Nivel ${level.level}/10</span>
            </div>
            <p class="cdp-date">Avanza por el sendero: cada hábito ilumina la siguiente cueva.</p>
            <div class="cdp-trail">
              <svg class="cdp-trail-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="cdp-trail-grad-${uid}" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0" stop-color="${LEVELS[0].color}"/>
                    <stop offset=".5" stop-color="${LEVELS[4].color}"/>
                    <stop offset="1" stop-color="${LEVELS[9].color}"/>
                  </linearGradient>
                </defs>
                <path class="cdp-trail-base" d="${trail}" pathLength="100"/>
                <path class="cdp-trail-done" d="${trail}" pathLength="100" style="stroke:url(#cdp-trail-grad-${uid});stroke-dasharray:${donePercent.toFixed(2)} 100"/>
              </svg>
              ${LEVELS.map((item, index) => levelStop(item, index, level, summary.xp, uid)).join("")}
            </div>
            <div class="cdp-adventure">
              <span class="cdp-adventure-title">Tu aventura</span>
              <div class="cdp-adventure-stops">
                <div><i aria-hidden="true">⚡</i><strong>Hábitos</strong><small>${doneToday}/${habits.length} hoy</small></div>
                <div><i aria-hidden="true">🏆</i><strong>Logros</strong><small>${summary.achievements}/${ACHIEVEMENTS.length}</small></div>
                <div><i aria-hidden="true">🛡️</i><strong>Insignias</strong><small>${summary.badges}/${BADGES.length}</small></div>
                <div><i aria-hidden="true">🔥</i><strong>Racha</strong><small>${summary.streak} días</small></div>
              </div>
            </div>
          </section>
        </div>

        <div class="cdp-layout cdp-layout-secondary">
          <section class="cdp-card cdp-achievements-card" aria-labelledby="cdp-achievements-${uid}">
            <div class="cdp-card-head">
              <div><span class="cdp-eyebrow">COLECCIÓN</span><h4 id="cdp-achievements-${uid}">Logros</h4></div>
              <span class="cdp-pill">${summary.achievements}/${ACHIEVEMENTS.length}</span>
            </div>
            <ul class="cdp-achievement-list">
              ${ACHIEVEMENTS.map((achievement) => {
                const stamp = state.achievements[achievement.id];
                return `<li class="cdp-achievement ${stamp ? "is-unlocked" : "is-locked"}">
                  <span class="cdp-achievement-icon" aria-hidden="true">${stamp ? achievement.icon : "🔒"}</span>
                  <div><strong>${escapeHtml(achievement.name)}</strong><small>${escapeHtml(achievement.description)}</small></div>
                  ${stamp ? `<span class="cdp-achievement-date">${new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short" }).format(new Date(stamp))}</span>` : ""}
                </li>`;
              }).join("")}
            </ul>
          </section>

          <section class="cdp-card cdp-badges-card" aria-labelledby="cdp-badges-${uid}">
            <div class="cdp-card-head">
              <div><span class="cdp-eyebrow">HONORES</span><h4 id="cdp-badges-${uid}">Insignias</h4></div>
              <span class="cdp-pill">${summary.badges}/${BADGES.length}</span>
            </div>
            <div class="cdp-badge-grid">
              ${BADGES.map((badge) => {
                const stamp = state.badges[badge.id];
                return `<div class="cdp-badge is-${badge.rarity.replace("í", "i")} ${stamp ? "is-unlocked" : "is-locked"}" title="${escapeHtml(badge.description)}">
                  <span class="cdp-badge-icon" aria-hidden="true">${stamp ? badge.icon : "🔒"}</span>
                  <strong>${escapeHtml(badge.name)}</strong>
                  <small>${escapeHtml(badge.rarity)}</small>
                </div>`;
              }).join("")}
            </div>
          </section>

          <section class="cdp-card cdp-ranking-card" aria-labelledby="cdp-ranking-${uid}">
            <div class="cdp-card-head">
              <div><span class="cdp-eyebrow">COMPETENCIA</span><h4 id="cdp-ranking-${uid}">Ranking de atletas</h4></div>
              <span class="cdp-pill">${ranking.length && ranking.findIndex((row) => row.isMe) >= 0 ? `#${ranking.findIndex((row) => row.isMe) + 1}` : "Sin datos"}</span>
            </div>
            ${ranking.length
              ? `<ol class="cdp-ranking">${ranking.map((row, index) => `<li class="${row.isMe ? "is-me" : ""}">
                  <span class="cdp-rank-pos">${index + 1}</span>
                  <strong>${escapeHtml(row.name)}${row.isMe ? " · tú" : ""}</strong>
                  <span class="cdp-rank-xp">${formatXp(row.xp)} XP</span>
                </li>`).join("")}</ol>`
              : `<p class="cdp-empty">Inicia sesión con tu correo para ver tu posición entre los deportistas de Zona de Poder.</p>`}
          </section>
        </div>
        <p class="cdp-footnote">Tu progreso se guarda en este dispositivo y, al iniciar sesión con tu correo, se sincroniza con tu cuenta de Zona de Poder.</p>
      </div>`;

    if (focused) {
      const target = root.querySelector(`[data-focus-key="${focused}"]`);
      if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    }
  }

  function renderAll() {
    mounts.forEach(renderMount);
  }

  function refreshMounts() {
    if (typeof document === "undefined") return;
    document.querySelectorAll("[data-camino-mount]").forEach((root) => {
      if (!mounts.includes(root)) {
        mounts.push(root);
        root.addEventListener("click", (event) => handleClick(event, root));
        root.addEventListener("submit", (event) => handleSubmit(event, root));
      }
    });
  }

  function handleClick(event, root) {
    const target = event.target.closest("button");
    if (!target || !root.contains(target)) return;
    if (target.matches("[data-sound-toggle]")) {
      event.preventDefault();
      toggleSound();
      return;
    }
    if (target.matches("[data-habit-toggle]")) {
      event.preventDefault();
      const habit = HABIT_BY_ID.get(target.dataset.habitToggle);
      if (!habit) return;
      if (habit.kind === "value") {
        ui.openHabit = ui.openHabit === habit.id ? null : habit.id;
        renderAll();
        if (ui.openHabit) {
          const form = visibleMount()?.querySelector(`[data-focus-key="form-${habit.id}"]`) || visibleMount()?.querySelector(`[data-habit-pick="${habit.id}"]`);
          form?.focus?.({ preventScroll: true });
        }
        return;
      }
      const record = state.days[dateKey()] || {};
      const done = habitXp(habit, record[habit.id]) > 0;
      setHabit(habit.id, done ? undefined : 1, event);
      return;
    }
    if (target.matches("[data-water-step]")) {
      event.preventDefault();
      const record = state.days[dateKey()] || {};
      const count = clamp((Number(record.water) || 0) + Number(target.dataset.waterStep), 0, 8);
      setHabit("water", count || undefined, event);
      return;
    }
    if (target.matches("[data-habit-pick]")) {
      event.preventDefault();
      const habit = HABIT_BY_ID.get(target.dataset.habitPick);
      if (!habit) return;
      const raw = target.dataset.habitValue;
      setHabit(habit.id, habit.value === "scale" ? Number(raw) : raw, event);
      ui.openHabit = null;
      renderAll();
      return;
    }
    if (target.matches("[data-habit-clear]")) {
      event.preventDefault();
      setHabit(target.dataset.habitClear, undefined, event);
      ui.openHabit = null;
      renderAll();
      return;
    }
    if (target.matches("[data-map-node]")) {
      event.preventDefault();
      ui.selectedLevel = Number(target.dataset.mapNode);
      renderAll();
      return;
    }
    if (target.matches("[data-levelup-close]")) closeLevelUp();
  }

  function handleSubmit(event, root) {
    const form = event.target.closest("[data-weight-form]");
    if (!form || !root.contains(form)) return;
    event.preventDefault();
    const habit = HABIT_BY_ID.get("weight");
    const input = form.querySelector("[data-weight-input]");
    const value = Number(input?.value);
    if (!Number.isFinite(value) || value < habit.min || value > habit.max) {
      if (input) {
        input.setCustomValidity(`Ingresa un peso entre ${habit.min} y ${habit.max} kg.`);
        input.reportValidity();
        input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
      }
      return;
    }
    setHabit("weight", Math.round(value * 10) / 10, { target: form });
    ui.openHabit = null;
    renderAll();
  }

  function visibleMount() {
    return mounts.find((root) => root.offsetParent !== null) || mounts[0] || null;
  }

  /* ------------------------------------------------------------------ */
  /* Identidad y arranque                                              */
  /* ------------------------------------------------------------------ */

  function sanitizeRanking(rows) {
    return Array.isArray(rows)
      ? rows.slice(0, 50).map((row) => ({
          name: String(row?.name || "Atleta").slice(0, 80),
          xp: Math.max(0, Math.round(Number(row?.xp) || 0)),
          isMe: Boolean(row?.isMe)
        })).filter((row) => row.xp > 0 || row.isMe)
      : [];
  }

  function setRanking(rows) {
    ranking = sanitizeRanking(rows);
    renderAll();
  }

  function enter(options = {}) {
    setHabits(Array.isArray(options.habits) ? options.habits : null);
    identity = String(options.id || options.email || GUEST_ID);
    displayName = String(options.name || options.email || "Atleta");
    saveRemote = typeof options.save === "function" ? options.save : null;
    if (Array.isArray(options.ranking)) ranking = sanitizeRanking(options.ranking);
    const local = options.fresh ? defaultState() : readLocal();
    const remote = options.remote ? sanitizeState(options.remote) : null;
    state = mergeStates(local, remote);
    evaluateUnlocks(summarize(state), state, true);
    writeLocal();
    lastSummary = summarize(state);
    if (typeof document !== "undefined") {
      refreshMounts();
      renderAll();
    }
    dispatchUpdate();
    if (saveRemote) {
      const merged = JSON.stringify(sanitizeState(state));
      const remoteJson = JSON.stringify(remote || defaultState());
      if (merged !== remoteJson) {
        state.updatedAt = new Date().toISOString();
        queueRemoteSave(0);
      }
    }
  }

  function leave() {
    enter({ id: GUEST_ID, name: "Atleta" });
  }

  const api = {
    VERSION,
    HABITS,
    LEVELS,
    ACHIEVEMENTS,
    BADGES,
    MISSION_XP,
    dateKey,
    shiftDay,
    habitXp,
    xpForDay,
    totalXp,
    levelFor,
    computeStreak,
    summarize,
    sanitizeState,
    mergeStates,
    enter,
    leave,
    setRoutineMission,
    getRoutineMission,
    setRanking,
    setHabits,
    getHabits,
    getRanking: () => ranking.slice(),
    getIdentity: () => identity,
    getState: () => sanitizeState(state),
    getSummary: () => summarize(state),
    refresh: renderAll
  };

  if (typeof window !== "undefined") window.CaminoDelPoder = api;

  /* Arranca con el perfil invitado; al iniciar sesión, enter() cambia la identidad. */
  if (typeof document !== "undefined" && document.body) {
    refreshMounts();
    enter({ id: GUEST_ID, name: "Atleta" });
  } else if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      refreshMounts();
      enter({ id: GUEST_ID, name: "Atleta" });
    }, { once: true });
  }
})();

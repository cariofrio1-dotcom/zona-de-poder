#!/usr/bin/env node
/**
 * Auditoría del catálogo de ejercicios.
 * Uso: npm run audit:exercises
 *
 * Comprueba integridad básica del catálogo y avisa de posibles desajustes
 * entre el nombre del ejercicio y el archivo de vídeo/miniatura asignado.
 * No modifica datos ni bloquea el despliegue: los avisos requieren revisión manual.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const catalogPath = path.join(__dirname, "..", "assets", "data", "ejercicios-eresfitness.js");
const source = fs.readFileSync(catalogPath, "utf8");
const start = source.indexOf("[");
const end = source.lastIndexOf("]");
if (start === -1 || end === -1) {
  console.error("No se encontró el array del catálogo.");
  process.exit(1);
}
const catalog = eval(source.slice(start, end + 1));

const errors = [];
const warnings = [];
const seenIds = new Set();
const videoMap = new Map();

const hardRules = [
  [/(pantorrilla|gemelo)/i, /(calf|calves|heel)/i, "pantorrilla"],
  [/(peso muerto)/i, /deadlift/i, "peso muerto"],
  [/(dominada)/i, /(pull-?up|chin-?up)/i, "dominada"],
  [/(jal[oó]n)/i, /(pulldown|pull-down)/i, "jalón"],
  [/(remo)/i, /row/i, "remo"],
  [/(curl)/i, /curl/i, "curl"],
  [/(flexi[oó]n(es)? de brazo)/i, /push-?up/i, "flexión"]
];

for (const exercise of catalog) {
  if (!exercise || typeof exercise !== "object") {
    errors.push("Entrada de catálogo inválida.");
    continue;
  }
  if (!exercise.id || seenIds.has(exercise.id)) {
    errors.push(`ID ausente o duplicado: ${exercise.id}`);
  }
  seenIds.add(exercise.id);
  if (!exercise.name || !String(exercise.name).trim()) {
    errors.push(`Nombre ausente en ${exercise.id}`);
  }
  if (!exercise.videoUrl || !exercise.thumb) {
    errors.push(`Media incompleta en ${exercise.id}`);
  }
  if (exercise.thumb === "assets/images/hero-poster.webp") {
    warnings.push(`${exercise.id}: usa el póster neutro (miniatura original no fiable).`);
  }
  if (exercise.videoUrl) {
    videoMap.set(exercise.videoUrl, (videoMap.get(exercise.videoUrl) || []).concat(exercise.name));
  }
  const file = String(exercise.videoUrl || "").split("/").pop();
  const thumbFile = String(exercise.thumb || "").split("/").pop();
  if (/^\d{8}20/.test(file) && /^\d{8}-/.test(thumbFile)) {
    errors.push(`${exercise.id}: miniatura no corresponde al vídeo.`);
  }
  for (const [nameRe, fileRe, label] of hardRules) {
    if (nameRe.test(exercise.name) && !fileRe.test(file)) {
      warnings.push(`${exercise.id}: el nombre menciona "${label}" pero el vídeo es ${file}`);
    }
  }
}

const duplicates = [...videoMap.entries()].filter(([, names]) => names.length > 1);

console.log(`Catálogo: ${catalog.length} ejercicios · ${seenIds.size} IDs únicos`);
console.log(`Vídeos compartidos: ${duplicates.length} grupos (${duplicates.reduce((n, [, v]) => n + v.length, 0)} entradas)`);
console.log(`Errores: ${errors.length} · Avisos: ${warnings.length}`);

for (const warning of warnings.slice(0, 30)) console.log(`  aviso  ${warning}`);
if (warnings.length > 30) console.log(`  … ${warnings.length - 30} avisos más`);
for (const error of errors) console.log(`  error  ${error}`);

if (errors.length) process.exit(1);

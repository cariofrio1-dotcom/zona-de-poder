# Informe técnico · Zona de Poder

Fecha: 8 de diciembre de 2026  
Alcance: auditoría y endurecimiento de producción en 13 fases  
Estado: cambios aplicados y validados; pendiente de revisión y commit del usuario

---

## 1. Resumen ejecutivo

Se completó una pasada de auditoría y endurecimiento sobre las 6 superficies HTML, el service worker, el manifiesto PWA, los módulos compartidos de nutrición, el catálogo de 622 ejercicios y la configuración de despliegue.

Resultados principales:

- **25/25 pruebas automatizadas en verde** (`npm test`).
- **Lighthouse 100/100/100** (Accesibilidad, Buenas prácticas, SEO) en `index.html`, `MACROS.html`, `calculadoradecalorias.html`, `pagina2.html` e `interfazdeaplicacion.html`.
- **0 errores de consola** en las 6 páginas.
- **0 desbordamientos horizontales** en viewports reales de 320, 375, 390, 480, 768, 1024, 1440 y 1920 px.
- **Catálogo íntegro**: 622 ejercicios, 622 IDs únicos, 0 medios ausentes, 0 errores de auditoría.
- **Vista del alumno con medios**: 622/622 ejercicios resuelven imagen y video; YouTube, Shorts y Vimeo se reproducen embebidos y las rutinas antiguas recuperan sus miniaturas desde el catálogo.
- **Carga inicial de `index.html`** reducida a ~636 KB de transferencia y ~600 ms de `load` en servidor local.

---

## 2. Archivos modificados

| Archivo | Cambios principales |
|---|---|
| `index.html` | Persistencia del diario, gráfico accesible, navegación por teclado, foco en vistas, pestañas con roving tabindex, preload del hero, limpieza de fuentes duplicadas, correcciones de accesibilidad y codificación; resolución unificada de medios, tarjetas de rutina con video/imagen y embeds de YouTube, Shorts y Vimeo |
| `MACROS.html` | Motor y almacenamiento compartidos, guardado/restauración por día, estado del diario, botón de borrado, metadatos |
| `calculadoradecalorias.html` | Motor/almacenamiento compartidos, guardado automático, restauración, borrado, metadatos y navegación |
| `pagina2.html` | Sincronizado con `calculadoradecalorias.html`, canonical propio y misma lógica |
| `interfazdeaplicacion.html` | Skip link, landmark principal, descripción, `aria-label` del panel y escape de URL de demostración |
| `assets/css/premium.css` | `.sr-only`, `.skip-link`, botones fantasma, estado del diario, ajustes responsive |
| `assets/css/macros.css` | Corrección de overflow horizontal en `html` |
| `assets/js/ui.js` | Navegación móvil apuntando a la calculadora oficial |
| `assets/data/ejercicios-eresfitness.js` | 5 miniaturas no fiables sustituidas por póster neutro; vídeo incorrecto de pantorrilla corregido |
| `service-worker.js` | v16, precache ampliado, estrategias Cache First / Stale While Revalidate, fallback offline, `SKIP_WAITING` |
| `pwa.js` | Estado de conexión, instalación, actualización de versión y recarga controlada |
| `manifest.webmanifest` | Iconos raster any/maskable, `display_override`, categorías |
| `.gitignore` | Comentarios corregidos; vídeos fuente excluidos |

## 3. Archivos creados

| Archivo | Propósito |
|---|---|
| `assets/js/exercise-media.js` | Componente multimedia compartido (`ExerciseMedia.resolve`/`render`) con auto-play, fallbacks y detección de video, GIF, imagen, YouTube y Vimeo |
| `assets/js/nutrition-engine.js` | Motor único de TMB, TDEE, calorías objetivo, macros y validaciones (15–100 años) |
| `assets/js/nutrition-storage.js` | Diario local por fecha y ámbito, saneado, cuotas y errores controlados |
| `offline.html` | Pantalla offline premium con accesos a calculadoras y reintento |
| `vercel.json` | Cabeceras de seguridad y caché de despliegue |
| `package.json` | Scripts `test`, `audit:exercises`, `serve` |
| `scripts/audit-exercises.cjs` | Auditoría de integridad y correspondencia nombre↔vídeo |
| `tests/nutrition.test.cjs` | Pruebas de motor, porciones, almacenamiento y límites |
| `tests/structure.test.cjs` | Pruebas de estructura, navegación, PWA, seguridad y accesibilidad |
| `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Iconos PWA instalables |
| `David_laid_desktop-{1600,900,480}.{jpg,webp}` | Variantes responsivas del hero |
| `assets/img/nutribalance-hero.webp` | Hero WebP de la calculadora |

---

## 4. Errores corregidos

### Nutrición y persistencia
- El diario se perdía al recargar en las calculadoras. Ahora guarda en cada cambio y restaura al cargar.
- `dateKey()` desplazaba un día las fechas `YYYY-MM-DD` al oeste de UTC. Corregido.
- Datos corruptos o manipulados en `localStorage` podían romper la interfaz. Ahora se sanean y rechazan sin lanzar.
- No existía borrado explícito del día. Añadido `Borrar día` con mensaje de confirmación.
- Los objetivos y entradas se validan contra los límites del motor (edad, peso, altura, grasa, actividad, macros).

### Codificación y contenido
- Mojibake real en `index.html` (`ï¼‹`, `sincronizaciÃ³n`, `reintentarÃ¡`, `conexiÃ³n`). Corregido.
- Comentarios con caracteres corruptos en `.gitignore`. Corregido.
- Enlaces duplicados a Google Fonts en `index.html`. Unificados.
- Texto `.sr-only` visible en calculadoras por falta de utilidad global. Corregido.

### Ejercicios y medios
- 5 miniaturas no correspondían al vídeo (p. ej. estocada, remo, rodillas altas). Sustituidas por póster neutro.
- `Elevaciones de pantorrillas en máquina Press` reproducía un curl de bíceps. Reasignado a prensa de pantorrilla.
- Si un vídeo falla o no hay recurso, se muestra un placeholder de marca con enlace a búsqueda técnica en lugar de un hueco roto.

### Accesibilidad
- El gráfico de progreso era solo un canvas. Ahora tiene tabla de datos, resumen textual, `aria-label` dinámico y navegación con flechas/Inicio/Fin.
- Pestañas de acceso y del panel de alumno sin roving tabindex ni flechas. Implementado.
- Al cambiar de vista desde el menú, el foco quedaba en el enlace. Ahora se mueve a la vista activa.
- Skip links ausentes en `interfazdeaplicacion.html`. Añadidos.
- Etiquetas `aria-label` que no coincidían con el texto visible. Corregidas.

### PWA y caché
- El service worker anterior podía servir HTML antiguo. Ahora las navegaciones son network-first con fallback offline.
- Faltaban iconos raster y precache de páginas críticas. Añadidos.
- Actualización de versión sin aviso al usuario. Ahora hay prompt con `SKIP_WAITING` y recarga.
- `cache.addAll` fallaba si un recurso no existía. Lista validada contra disco y corregida.

### Seguridad
- URL de demostración interpolada sin escapar en `interfazdeaplicacion.html`. Corregido.
- Cabeceras `nosniff`, `Referrer-Policy`, `X-Frame-Options` y `Permissions-Policy` añadidas en `vercel.json`.
- `service-worker.js` y HTML con caché `no-cache` para evitar versiones obsoletas.

---

## 5. Problemas encontrados (no todos corregidos)

1. **Vídeos compartidos**: 54 grupos de ejercicios reutilizan el mismo archivo (110 entradas). Muchos son sinónimos legítimos; otros requieren revisión editorial manual.
2. **Avisos de auditoría**: 9 avisos, en su mayoría falsos positivos por traducción (femoral/hamstring, shrug/encogimiento) y los 5 pósteres neutros.
3. **Imagen original de 3,2 MB**: `David_laid_desktop.jpg` sigue en el repositorio aunque ya no se sirve. Se puede archivar o eliminar.
4. **Sin CSP estricta**: la app usa scripts y estilos inline; una CSP real exige extraerlos. Se dejó fuera para no romper funcionalidad.
5. **Refactor modular parcial**: existen motor, almacenamiento y UI compartidos; la separación completa en `auth/dashboard/workouts/students/charts` y los CSS por dominio sigue pendiente.
6. **Modernización visual incremental**: se mantiene la estética premium existente con mejoras puntuales; no se rehizo el sistema visual completo.
7. **Duplicación de calculadoras**: `calculadoradecalorias.html` y `pagina2.html` son casi idénticas. Mantener dos URLs incrementa el coste de mantenimiento.
8. **Sin pruebas E2E reales**: las 19 pruebas son de Node/estructura; no hay Playwright ni regresión visual.

---

## 6. Mejoras y optimizaciones aplicadas

### Rendimiento
- Hero principal de 3,2 MB a **109 KB WebP** (287 KB JPG de respaldo), con `preload` y `fetchpriority="high"`.
- Vídeos de motivación con `preload="none"` y carga diferida por `IntersectionObserver`; solo se descargan al entrar en pantalla.
- Vídeo del hero también diferido hasta que la app es visible.
- Fuentes duplicadas eliminadas; `preconnect` conservado.
- Imágenes de ejercicios con `loading="lazy"` y `decoding="async"` donde aplica.
- Catálogo de ejercicios cargado de forma diferida.
- `index.html` con ~3.850 nodos DOM y 14 recursos en carga inicial limpia.

### PWA
- Precache de 26 recursos críticos.
- Cache First para CSS/JS/imágenes; Stale While Revalidate para el resto; red primero para navegación.
- Los vídeos no se cachean (evita cuotas y ranged requests).
- Pantalla offline con enlaces útiles y reintento.
- Instalación y actualización con avisos no intrusivos.

### Accesibilidad
- Un solo landmark `main` visible a la vez.
- Skip link global y por página.
- Foco visible en todos los controles.
- Tabla y resumen textual del gráfico.
- Navegación completa por teclado en pestañas y gráfico.
- `prefers-reduced-motion` respetado.
- Contraste y nombres accesibles validados por Lighthouse.

### Seguridad y datos
- Saneado estricto de diarios y objetivos.
- Reversión de estado si falla el guardado de ejercicios personalizados.
- URLs de vídeo asignadas solo por HTTPS.
- Límites de temporizadores y repeticiones validados.
- RLS revisado en `supabase-schema.sql`.

---

## 7. Métricas de validación

| Métrica | Resultado |
|---|---|
| Pruebas automatizadas | **19/19** |
| Lighthouse Accesibilidad | **1.00** en 5 páginas |
| Lighthouse Buenas prácticas | **1.00** en 5 páginas |
| Lighthouse SEO | **1.00** en 5 páginas |
| Errores de consola | **0** en 6 páginas |
| Desbordamiento horizontal | **0** en 320–1920 px |
| Ejercicios en catálogo | **622** |
| IDs únicos | **622** |
| Medios ausentes | **0** |
| Grupos de vídeo compartido | **54** (110 entradas) |
| Auditoría de ejercicios | **0 errores**, 9 avisos |
| Recursos precacheados | **26** |
| Transferencia inicial `index` | **~636 KB** |
| `load` local `index` | **~600 ms** |

Comandos de verificación:

```bash
npm test
npm run audit:exercises
npm run serve   # http://127.0.0.1:8765
```

---

## 8. Asuntos pendientes

1. Revisión editorial de los 54 grupos de vídeo compartido y de los 9 avisos del auditor.
2. Extracción completa de módulos JS/CSS (fase 11) y eliminación progresiva del código inline.
3. CSP estricta tras extraer scripts/estilos inline.
4. Pruebas E2E con Playwright y auditoría axe en CI.
5. Decidir el futuro de `pagina2.html` (redirección 301 o eliminación).
6. Archivar o eliminar `David_laid_desktop.jpg` y los vídeos fuente locales.
7. Revisar políticas RLS de escritura de perfiles si se habilitan registros directos.
8. Validación en dispositivos móviles reales (iOS Safari y Android Chrome).

---

## 9. Recomendaciones

- **Commit por bloques**: infraestructura PWA, nutrición, accesibilidad y ejercicios, para facilitar revisión y reversión.
- **Desplegar en Vercel Preview** y probar instalación PWA, offline y actualización de versión.
- **Automatizar** `npm test` + `npm run audit:exercises` + Lighthouse CI en cada pull request.
- **Migrar imágenes a AVIF** con fallback WebP y añadir `srcset` con anchos reales.
- **Valorar autoalojar las fuentes** para eliminar dependencia de Google Fonts y mejorar privacidad.
- **Unificar calculadoras** en una sola página canónica con parámetros, reduciendo deuda técnica.
- **Mantener el catálogo con revisión editorial periódica** usando `scripts/audit-exercises.cjs`.

---

## 10. Conclusión

El proyecto queda en un estado notablemente más estable, accesible, rápido y seguro, con persistencia de datos fiable, PWA operativa, catálogo íntegro y validaciones automatizadas. Los riesgos restantes son de mantenimiento y contenido, no bloqueantes para producción. Se recomienda revisar el diff, commitear por bloques y validar en un preview real antes de publicar.

---

## 11. Corrección del selector de asignación de rutinas

**Problema:** el selector `#coach-exercise-catalog` del panel de entrenador se construía una sola vez con el catálogo base (20 ejercicios) y no se actualizaba al cargar el catálogo remoto ni al crear ejercicios personalizados. El selector de gestión sí mostraba más ejercicios, de ahí la inconsistencia.

**Solución aplicada en `index.html`:**

- El selector de asignación ahora se reconstruye con `allExercises()`: catálogo base + catálogo remoto de 622 ejercicios + ejercicios personalizados.
- Se eliminó el filtro implícito `!item.videoUrl` al fusionar el catálogo remoto; ya no se descarta ningún ejercicio registrado.
- Se añadió normalización de grupos musculares (minúsculas, sin acentos, espacios repetidos y alias como `Pectorales`, `Dorsales`, `Femorales`, `Deltoides`), evitando grupos duplicados por mayúsculas o tildes.
- Se añadió el evento `zp:exercises-updated`, que refresca de inmediato el selector de asignación, los selectores de gestión y la vista del alumno cuando cambia el catálogo, sin recargar la aplicación.
- Se añadieron contadores de depuración con `console.info`:
  - `origenBase`, `origenRemoto`, `personalizados`, `totalFuente`, `idsUnicos`, `duplicados`.
  - `renderizados` y `faltantes` en cada selector.
  - Aviso `console.warn` si el selector de asignación no renderiza el 100 % de la fuente.
- La vista del alumno resuelve el tipo de ejercicio con `allExercises()`, por lo que los ejercicios remotos y personalizados se clasifican correctamente.

**Verificación en navegador real (servidor local):**

- Catálogo remoto recibido: **622**; base: **20**; total fusionado: **640**; IDs únicos: **640**; duplicados: **0**.
- Selector de gestión: **640/640** ejercicios.
- Selector de asignación: **640/640** ejercicios, sin IDs faltantes respecto al de gestión.
- Grupos musculares: 15, sin duplicados por mayúsculas ni grupos en minúscula.
- Creación de un ejercicio personalizado: el selector pasó de **640 a 641** de inmediato, apareció en `Mis ejercicios (1)` y rellenó correctamente el formulario del entrenador.
- Consola: **0 errores**.
- `npm test`: **22/22** en verde.
- `npm run audit:exercises`: **622 ejercicios**, **622 IDs únicos**, **0 errores**, **9 avisos**.

---

## 12. Corrección de la vista de rutinas del alumno y de los medios demostrativos

**Problema:** las tarjetas de la rutina del alumno dependían de `videoUrl`, pero las rutinas asignadas no guardaban la imagen del catálogo ni el identificador del ejercicio. En rutinas antiguas solo se conservaba el nombre, por lo que se perdía la miniatura; además, YouTube, Shorts y Vimeo se mostraban como enlaces externos en lugar de reproductores embebidos, y los ejercicios remotos con categorías de equipamiento podían quedar fuera de los grupos de la vista.

**Solución aplicada en `index.html`:**

- Nueva resolución unificada de medios (`resolveExerciseMedia`) que normaliza alias de imagen, GIF y video (`imageUrl`, `image_url`, `imagen`, `image`, `thumbnail`, `thumbnailUrl`, `thumb`, `poster`, `posterUrl`, `foto`, `gifUrl`, `gif_url`, `gif`, `animationUrl`, `animacion`, `videoUrl`, `video_url`, `exerciseVideo`, `exercise_video`, `demoVideo`, `demo_video`, `youtubeUrl`, `youtube_url`, `videoLink`, `linkVideo`, `urlVideo`, `clipUrl`, objetos `image`, `video`, `media`, `multimedia`, `assets`, `demo` y `mediaUrl`/`media_url`).
- Las URL genéricas sin extensión reconocible (por ejemplo `https://example.com/watch?v=1`) ya **no** se fabrican como video: se resuelven como ilustración para evitar un reproductor que fallaría. Los campos explícitos `mp4Url`/`webmUrl`/`gifUrl` y las URL con extensión o YouTube/Vimeo sí se tratan como video.
- `mergeAssignedExercise` prioriza los medios canónicos del catálogo cuando el ejercicio coincide: si la rutina guardada trae URL antiguas o con el host cambiado, el catálogo recupera el video que sí reproduce en lugar de mostrar solo la imagen de respaldo.
- Detección y conversión automática de YouTube (incluido Shorts), `youtu.be`, Vimeo (incluido `player.vimeo.com`) y archivos directos MP4/WebM/OGG/MOV; el GIF se reconoce como medio de animación.
- `ExerciseMedia` es el componente compartido único por **Rutinas Semanales** y la vista del alumno:
  - `ExerciseMedia.resolve(exercise)` expone el resolver normalizado.
  - `ExerciseMedia.render(exercise)` devuelve la marca HTML con video, GIF o imagen integrada.
- `exerciseDemoMarkup` ahora renderiza:
  - `<video>` embebido con `src`, `poster`, controles, bucle, silencio y autoplay para archivos directos.
  - `<iframe>` embebido y responsive para YouTube y Vimeo.
  - `<img>` para imágenes y GIF dentro del mismo contenedor 16:9.
  - Placeholder interno con el nombre del ejercicio cuando no existe ningún medio.
  - Estado `data-media-kind="video-external"` / `"none"` para contenido no integrable, sin enlaces externos.
- No se generan enlaces externos ni botones de búsqueda en las tarjetas del alumno: la reproducción ocurre dentro de la misma tarjeta.
- `renderStudentRoutine` fusiona cada ejercicio asignado con el catálogo mediante `catalogId`, `id` o nombre normalizado (`findCatalogExercise` con coincidencia exacta, por medios y por similitud) + `mergeAssignedExercise`. Así se recuperan categoría, grupo muscular, descripción, series, repeticiones, descanso, macropausa, imagen, GIF y video incluso en rutinas antiguas.
- Los medios se muestran **antes** de la descripción y de la prescripción (`exerciseCard(..., { mediaFirst: true })`), optimizando la tarjeta para móvil, tablet y escritorio.
- Se mantienen todos los grupos de categoría: los tipos `Compuesto`, `Aislado` e `Isométrico` conservan su bloque y el resto de categorías (equipamiento, `Personalizado`, etc.) se agrupan en **Otros ejercicios**, sin perder ninguna tarjeta.
- El formulario del entrenador incorpora `Categoría`, `Imagen demostrativa HTTPS` y un campo oculto `catalogId`; al seleccionar un ejercicio del catálogo se autocompletan imagen, video y categoría, y esos campos se guardan en `student_routines.days` (jsonb) y en el modo local.
- El formulario de creación de ejercicios personalizados incorpora una imagen demostrativa opcional y valida ambas URLs (video e imagen) como HTTPS.
- `normalizeDays` mapea los alias de medios y categoría y valida las URLs de imagen/video antes de guardar o renderizar.
- Se añadieron los logs solicitados por cada ejercicio renderizado en la rutina del alumno:
  - `console.log("Ejercicio:", exercise.name);`
  - `console.log("Video:", exercise.videoUrl);`
  - `console.log("Imagen:", exercise.imageUrl);`
  - `console.log("Ejercicio cargado:", viewExercise.nombre || viewExercise.name);`
  - `console.log("Media URL:", viewExercise.mediaUrl);`
  - `console.log("Video URL:", viewExercise.videoUrl);`
  - `console.log("Imagen URL:", viewExercise.imageUrl);`
- La reproducción automática se desactiva cuando el usuario prefiere movimiento reducido (`prefers-reduced-motion`); las animaciones de la tarjeta se conservan suaves y desactivables.

**Diseño premium aplicado en `#student-routine-view`:**

- Tarjetas glassmorphism con gradiente oscuro, borde morado/rosa, sombra profunda y radio de 22 px.
- Medios en formato 16:9 con etiqueta flotante `VIDEO` / `Demostración` / `Sin video`.
- Hover con elevación suave y ligero zoom de la imagen o el video.
- Prescripción en cuadrícula de dos columnas, descripción e indicaciones legibles y cronómetro integrado.
- Responsive: una columna por debajo de 980 px y ajustes específicos por debajo de 760 px.

**Verificación en navegador real (servidor local):**

- Catálogo remoto: **622/622** ejercicios con imagen y video resueltos; **0** sin medios.
- Rutina de prueba con 6 ejercicios (video directo, miniatura, YouTube Shorts, Vimeo, sin medios y ejercicio antiguo sin media): **6/6** tarjetas renderizadas, todas con medios antes de la prescripción y **4** ítems de prescripción cada una.
- Recuperación de rutina antigua: un ejercicio guardado solo con nombre recuperó desde el catálogo su categoría `Compuesto`, grupo muscular, descripción, miniatura y video MP4.
- Reproducción automática verificada con 6 ejercicios reales del catálogo dentro de la tarjeta compartida: `readyState 4`, `paused: false`, `muted: true`, `loop: true`, `playsInline: true`, sin `error` y `currentTime` avanzando. Ninguna tarjeta mostró una imagen estática en lugar del video.
- Caso de rutina antigua con host obsoleto (`videos.erasfitness.com`): tras la corrección, el video se recuperó del catálogo (`videos.eresfitness.com/...mp4`), se reprodujo y dejó de mostrarse la miniatura de respaldo.
- Componente compartido verificado: la misma tarjeta se genera con `window.ExerciseMedia.render`, y tanto la vista del alumno como el borrador del entrenador (rutinas semanales) consumen ese componente, eliminando la divergencia de render.
- Formulario del entrenador: al elegir un ejercicio remoto se autocompletan `type`, `imageUrl`, `videoUrl` y `catalogId`; al guardar, el ejercicio persistió con esos campos y el borrador mostró el reproductor.
- Edición de una rutina antigua: el editor recuperó automáticamente `type`, `imageUrl`, `videoUrl` y `catalogId` desde el catálogo.
- YouTube Shorts: `https://youtube.com/shorts/abc12345678` → `https://www.youtube-nocookie.com/embed/abc12345678`.
- Vimeo: `https://vimeo.com/123456789` → `https://player.vimeo.com/video/123456789`.
- GIF: `resolveExerciseMedia` detecta `gifUrl`/`gif` y `exerciseDemoMarkup` renderiza el GIF dentro del contenedor 16:9 con etiqueta `GIF`.
- Contenido no integrable (host externo no soportado): la tarjeta muestra la miniatura y un estado interno `data-media-kind="video-external"` con el texto "Video no integrado", sin enlaces externos.
- Consola: **0 errores**.
- `npm test`: **25/25** en verde.
- `npm run audit:exercises`: **622 ejercicios**, **622 IDs únicos**, **0 errores**, **9 avisos**.

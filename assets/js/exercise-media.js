(() => {
  "use strict";

  const DEFAULT_IMAGE = "assets/images/exercise-default.svg";
  const imageKeys = [
    "imageUrl", "image_url", "image", "imagen", "thumbnailUrl", "thumbnail_url",
    "thumbnail", "thumb", "posterUrl", "poster_url", "poster", "foto"
  ];
  const gifKeys = ["gifUrl", "gif_url", "gif", "animationUrl", "animation_url", "animacion"];
  const mp4Keys = ["mp4Url", "mp4_url", "mp4", "mp4Src", "mp4_src"];
  const webmKeys = ["webmUrl", "webm_url", "webm", "webmSrc", "webm_src"];
  const videoKeys = [
    "videoUrl", "video_url", "video", "youtubeUrl", "youtube_url", "videoLink",
    "linkVideo", "urlVideo", "clipUrl", "clip", "mediaUrl", "media_url",
    "streamUrl", "stream_url", "fileUrl", "file_url", "url", "src"
  ];
  const nestedKeys = ["exerciseMedia", "media", "multimedia", "assets", "demo", "video", "image", "sources"];

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function normalizeUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    const source = value.trim();
    if (/^data:image\/(?:gif|png|jpe?g|webp|avif|svg\+xml);/i.test(source)) return source;
    try {
      const url = new URL(source, window.location.href);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
      return url.href;
    } catch {
      return "";
    }
  }

  function mediaType(value) {
    if (/^data:image\/gif/i.test(value)) return "gif";
    if (/^data:image\//i.test(value)) return "image";
    try {
      const pathname = new URL(value, window.location.href).pathname.toLowerCase();
      if (/\.mp4$/.test(pathname) || /\.m4v$/.test(pathname)) return "mp4";
      if (/\.webm$/.test(pathname)) return "webm";
      if (/\.gif$/.test(pathname)) return "gif";
      if (/\.(png|jpe?g|webp|avif|svg)$/.test(pathname)) return "image";
    } catch {}
    return "";
  }

  function isLocal(value) {
    try {
      return new URL(value, window.location.href).origin === new URL(window.location.href).origin;
    } catch {
      return false;
    }
  }

  function youtubeEmbed(value) {
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./i, "").toLowerCase();
      let id = "";
      if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
      if (host === "youtube.com" || host.endsWith(".youtube.com") ||
          host === "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")) {
        const parts = url.pathname.split("/").filter(Boolean);
        if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
        else if (["shorts", "embed", "live", "v"].includes(parts[0])) id = parts[1] || "";
      }
      return /^[A-Za-z0-9_-]{11}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&autoplay=1&mute=1`
        : "";
    } catch {
      return "";
    }
  }

  function collectObjects(exercise, looseValues) {
    const objects = [];
    const visited = new Set();
    const visit = (value, depth, collectString = false) => {
      if (typeof value === "string") {
        if (collectString && value.trim()) looseValues.push(value);
        return;
      }
      if (!value || typeof value !== "object" || depth > 4 || visited.has(value)) return;
      visited.add(value);
      if (Array.isArray(value)) {
        value.forEach((entry) => visit(entry, depth + 1, collectString));
        return;
      }
      objects.push(value);
      nestedKeys.forEach((key) => visit(value[key], depth + 1, key === "exerciseMedia" || key === "sources" || key === "media"));
    };
    visit(exercise, 0, false);
    return objects;
  }

  function resolve(exercise) {
    const looseValues = [];
    const objects = collectObjects(exercise || {}, looseValues);
    const candidates = new Map();
    const youtube = [];
    const images = [];

    const add = (value, hint = "") => {
      const url = normalizeUrl(value);
      if (!url) return;
      const embedUrl = youtubeEmbed(url);
      if (embedUrl) {
        youtube.push({ url, embedUrl });
        return;
      }
      const type = mediaType(url) || hint;
      if (type === "image") images.push(url);
      else if (type) candidates.set(url, type);
    };

    objects.forEach((object) => {
      [...mp4Keys, ...webmKeys, ...gifKeys, ...imageKeys, ...videoKeys].forEach((key) => {
        const value = object[key];
        if (typeof value !== "string") return;
        const type = String(object.type || object.mimeType || object.mime_type || "").toLowerCase();
        const nestedHint = key === "url" || key === "src"
          ? (type.includes("mp4") ? "mp4" : type.includes("webm") ? "webm" : type.startsWith("video/") ? "video" : "")
          : "";
        const keyHint = mp4Keys.includes(key) ? "mp4"
          : webmKeys.includes(key) ? "webm"
            : gifKeys.includes(key) ? "gif"
              : imageKeys.includes(key) ? "image"
            : videoKeys.includes(key)
                  ? "video"
                  : "";
        add(value, nestedHint || keyHint);
      });
    });
    looseValues.forEach((value) => add(value, "video"));

    const entries = Array.from(candidates, ([url, type]) => ({ url, type, local: isLocal(url) }));
    const localMp4 = entries.find((entry) => entry.local && entry.type === "mp4");
    const localWebm = entries.find((entry) => entry.local && entry.type === "webm");
    const localDirectVideo = entries.find((entry) => entry.local && entry.type === "video");
    const gif = entries.find((entry) => entry.type === "gif");
    const cdnMp4 = entries.find((entry) => !entry.local && entry.type === "mp4");
    const cdnWebm = entries.find((entry) => !entry.local && entry.type === "webm");
    const cdnDirectVideo = entries.find((entry) => !entry.local && entry.type === "video");
    const localVideo = localMp4 || localWebm || localDirectVideo;
    const cdnVideo = cdnMp4 || cdnWebm || cdnDirectVideo;
    const imageUrl = images.find(Boolean) || DEFAULT_IMAGE;
    const explicitImageUrl = images.find(Boolean) || "";
    const gifUrl = gif ? gif.url : "";

    if (localVideo) {
      return {
        kind: "video",
        video: { kind: "file", url: localVideo.url },
        videoUrl: localVideo.url,
        mediaUrl: localVideo.url,
        gifUrl,
        imageUrl,
        explicitImageUrl,
        sourceImageUrl: explicitImageUrl,
        hasVideo: true,
        hasGif: Boolean(gif),
        hasImage: images.length > 0
      };
    }
    if (gif) {
      return {
        kind: "gif", video: null, videoUrl: "", mediaUrl: gifUrl, gifUrl, imageUrl,
        explicitImageUrl, sourceImageUrl: explicitImageUrl, hasVideo: false, hasGif: true,
        hasImage: images.length > 0
      };
    }
    if (cdnVideo) {
      return {
        kind: "video",
        video: { kind: "file", url: cdnVideo.url },
        videoUrl: cdnVideo.url,
        mediaUrl: cdnVideo.url,
        gifUrl: "",
        imageUrl,
        explicitImageUrl,
        sourceImageUrl: explicitImageUrl,
        hasVideo: true,
        hasGif: false,
        hasImage: images.length > 0
      };
    }
    if (youtube.length) {
      return {
        kind: "youtube",
        video: { kind: "youtube", url: youtube[0].url, embedUrl: youtube[0].embedUrl },
        videoUrl: youtube[0].url,
        mediaUrl: youtube[0].url,
        gifUrl: "",
        imageUrl,
        explicitImageUrl,
        sourceImageUrl: explicitImageUrl,
        hasVideo: true,
        hasGif: false,
        hasImage: images.length > 0
      };
    }
    return {
      kind: images.length ? "image" : "illustration",
      video: null,
      videoUrl: "",
      mediaUrl: explicitImageUrl,
      gifUrl: "",
      imageUrl,
      explicitImageUrl,
      sourceImageUrl: explicitImageUrl,
      hasVideo: false,
      hasGif: false,
      hasImage: images.length > 0
    };
  }

  function imageMarkup(url, alt, fallback, isGif) {
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" data-fallback-image="${escapeHtml(fallback)}"${isGif ? ' data-fallback-gif="true"' : ""}>`;
  }

  function render(exercise) {
    const media = resolve(exercise);
    const name = String(exercise && (exercise.name || exercise.nombre) || "Ejercicio").trim() || "Ejercicio";
    const alt = `Demostración de ${name}`;
    if (media.kind === "video") {
      return `<div class="exercise-media" data-media-kind="video"><div class="exercise-demo exercise-demo-video"><video src="${escapeHtml(media.video.url)}" poster="${escapeHtml(media.imageUrl)}" autoplay muted loop playsinline preload="metadata" aria-label="${escapeHtml(alt)}" data-fallback-gif="${escapeHtml(media.gifUrl)}" data-fallback-image="${escapeHtml(media.imageUrl)}"></video></div></div>`;
    }
    if (media.kind === "youtube") {
      return `<div class="exercise-media" data-media-kind="youtube"><div class="exercise-demo exercise-demo-video"><iframe src="${escapeHtml(media.video.embedUrl)}" title="${escapeHtml(alt)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe></div></div>`;
    }
    const image = media.kind === "gif" ? media.gifUrl : media.imageUrl;
    const fallback = media.hasImage ? media.imageUrl : DEFAULT_IMAGE;
    return `<div class="exercise-media" data-media-kind="${media.kind}"><div class="exercise-demo exercise-demo-image">${imageMarkup(image, alt, fallback, media.kind === "gif")}</div></div>`;
  }

  function installFallbacks() {
    if (typeof document === "undefined" || !("MutationObserver" in window)) return;
    const advanceImage = (image) => {
      const next = image.dataset.fallbackImage;
      if (!next || image.src === new URL(next, window.location.href).href) return;
      image.dataset.fallbackImage = DEFAULT_IMAGE;
      image.src = next;
    };
    const showVideoFallback = (video) => {
      const gif = video.dataset.fallbackGif;
      const image = video.dataset.fallbackImage || DEFAULT_IMAGE;
      const next = gif || image;
      const wrapper = video.closest(".exercise-demo");
      if (!wrapper) return;
      const fallbackImage = document.createElement("img");
      fallbackImage.src = next;
      fallbackImage.alt = video.getAttribute("aria-label") || "Demostración del ejercicio";
      fallbackImage.loading = "lazy";
      fallbackImage.decoding = "async";
      fallbackImage.dataset.fallbackImage = gif ? image : DEFAULT_IMAGE;
      fallbackImage.dataset.fallbackWatched = "true";
      fallbackImage.addEventListener("error", () => advanceImage(fallbackImage));
      wrapper.replaceChildren(fallbackImage);
    };
    const attach = () => {
      document.querySelectorAll(".exercise-demo video").forEach((video) => {
        if (video.dataset.fallbackWatched) return;
        video.dataset.fallbackWatched = "true";
        video.addEventListener("error", () => showVideoFallback(video), { once: true });
      });
      document.querySelectorAll(".exercise-demo img").forEach((image) => {
        if (image.dataset.fallbackWatched) return;
        image.dataset.fallbackWatched = "true";
        image.addEventListener("error", () => advanceImage(image));
      });
    };
    const observer = new MutationObserver(attach);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    attach();
  }

  const api = { resolve, render, defaultImage: DEFAULT_IMAGE };
  window.ExerciseMedia = api;
  window.resolveExerciseMedia = resolve;
  window.exerciseDemoMarkup = render;
  window.exercisePoster = (exercise) => resolve(exercise).imageUrl;
  window.isDirectVideoUrl = (value) => ["mp4", "webm"].includes(mediaType(normalizeUrl(value)));
  window.parseExerciseVideo = (value) => {
    const url = normalizeUrl(value);
    const type = mediaType(url);
    if (["mp4", "webm"].includes(type)) return { kind: "file", url };
    const embedUrl = youtubeEmbed(url);
    return embedUrl ? { kind: "youtube", url, embedUrl } : null;
  };
  installFallbacks();
})();

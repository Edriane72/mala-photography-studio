import { readParams, type Category, type Occasion } from "../lib/params";
import { setBooking, toggleAddon, getBooking, ADDONS } from "../lib/booking";
import { site } from "../lib/site";

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const base = document.body.dataset.base!.replace(/\/$/, "");
const params = readParams(location.search);
type Motion = Awaited<ReturnType<typeof import("./motion")["initMotion"]>>;
let motion: Motion | null = null;

/* ---------------------------------------------------------------- contacts */
const email = `${site.emailUser}@${site.emailDomain}`;
for (const a of $$<HTMLAnchorElement>("[data-contact]")) {
  const isMail = a.dataset.contact === "email";
  a.href = isMail ? `mailto:${email}` : `tel:+${site.phoneIntl}`;
  a.textContent = (a.dataset.label ?? "") + (isMail ? email : site.phoneDisplay);
}
for (const button of $$<HTMLButtonElement>("[data-copy]")) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy === "email" ? email : site.phoneDisplay);
      button.textContent = "Copied ✓";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => (button.textContent = "Copy"), 2000);
  });
}

/* ---------------------------------------------------------------- header + nav state */
const header = $(".site-header");
const onScroll = () => header.classList.toggle("is-solid", scrollY > 48);
addEventListener("scroll", onScroll, { passive: true });
onScroll();
const navLinks = $$<HTMLAnchorElement>("[data-nav]");
const spy = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const id = e.target.id;
      navLinks.forEach((a) => (a.dataset.nav === id ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
    }
  },
  { rootMargin: "-45% 0px -50% 0px" },
);
$$("main > section").forEach((s) => spy.observe(s));

/* ---------------------------------------------------------------- hero reels (two buffers) */
const [first, second] = $$<HTMLVideoElement>(".hero-video");
let front = first, back = second;
const tabs = $$<HTMLButtonElement>("[data-reel-tab]");
let wantsPlay = !reduced.matches; // visitors who ask for reduced motion see the still poster
let heroVisible = true;
let blocked = false; // a modal is open

// Upright phones get the narrow crop of each loop.
const phone = matchMedia("(max-width: 700px) and (orientation: portrait)");

function load(video: HTMLVideoElement, tab: HTMLButtonElement) {
  if (video.dataset.reel === tab.dataset.reelTab && video.firstElementChild) return;
  video.dataset.reel = tab.dataset.reelTab;
  video.poster = tab.dataset.poster!;
  video.replaceChildren(...(["webm", "mp4"] as const).map((ext) => {
    const s = document.createElement("source");
    s.src = `${tab.dataset.src}${phone.matches ? "-phone" : ""}.${ext}?v=${tab.dataset.v}`;
    s.type = `video/${ext}`;
    return s;
  }));
  video.load();
}
function syncPlayback() {
  if (wantsPlay && heroVisible && !blocked && !document.hidden) {
    if (!front.firstElementChild) load(front, tabs.find((t) => t.getAttribute("aria-pressed") === "true")!);
    front.play().catch(() => {});
  } else front.pause();
}
let switching = 0;
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    if (tab.getAttribute("aria-pressed") === "true") return;
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
    const ticket = ++switching;
    const incoming = back;
    load(incoming, tab);
    const swap = () => {
      if (ticket !== switching) return;
      incoming.classList.add("is-active");
      front.classList.remove("is-active");
      const old = front;
      [front, back] = [incoming, front];
      setTimeout(() => old !== front && old.pause(), 600);
      syncPlayback();
    };
    // Cross-fade only once the incoming reel has a frame, so there is never a black flash.
    if (!wantsPlay) swap();
    else {
      if (incoming.readyState >= 2) swap();
      else incoming.addEventListener("loadeddata", swap, { once: true });
      incoming.play().catch(() => swap());
    }
  });
}
new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; syncPlayback(); }, { threshold: 0.1 }).observe($(".hero-stage"));
document.addEventListener("visibilitychange", syncPlayback);
reduced.addEventListener("change", () => { wantsPlay = !reduced.matches; syncPlayback(); });

/* ---------------------------------------------------------------- lazy videos: about + reel previews */
const about = $<HTMLVideoElement>("[data-autoplay]");
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting || reduced.matches) return about.pause();
  if (!about.src) about.src = about.dataset.autoplay!;
  about.play().catch(() => {});
}).observe(about);
for (const card of $$(".reel-card")) {
  const video = $<HTMLVideoElement>("video", card);
  const start = (e?: Event) => {
    if (reduced.matches) return;
    if (e instanceof PointerEvent && e.pointerType !== "mouse") return;
    if (!video.src) video.src = video.dataset.preview!;
    video.play().then(() => card.classList.add("is-previewing")).catch(() => {});
  };
  const stop = () => { video.pause(); card.classList.remove("is-previewing"); };
  card.addEventListener("pointerenter", start);
  card.addEventListener("focus", start);
  card.addEventListener("pointerleave", stop);
  card.addEventListener("blur", stop);
}

/* ---------------------------------------------------------------- reel ribbon glide + drag */
const ribbon = $(".ribbon");
let hold = false, ribbonSeen = false, dragged = false, startX = 0, startLeft = 0, pos = 0, last = 0;
const track = $(".ribbon-track", ribbon);
const finePointer = matchMedia("(pointer: fine)");
if (!reduced.matches && finePointer.matches && track.offsetWidth > ribbon.clientWidth) {
  const clone = track.cloneNode(true) as HTMLElement;
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");
  // inert blocks focus; clicks on a clone are forwarded to the real card.
  $$("video", clone).forEach((v) => v.remove());
  ribbon.append(clone);
  let span = clone.offsetLeft - track.offsetLeft;
  let pageScrolling = false;
  let scrollIdleTimer = 0;
  addEventListener("scroll", () => {
    pageScrolling = true;
    clearTimeout(scrollIdleTimer);
    scrollIdleTimer = window.setTimeout(() => (pageScrolling = false), 140);
  }, { passive: true });
  const measureSpan = () => { span = clone.offsetLeft - track.offsetLeft; };
  new ResizeObserver(measureSpan).observe(ribbon);
  const glide = (now: number) => {
    const dt = Math.min(now - (last || now), 64);
    last = now;
    if (ribbonSeen && !hold && !blocked && !pageScrolling && !reduced.matches && span > 0) {
      pos = (pos + (span / 45000) * dt) % span;
      ribbon.scrollLeft = pos;
    }
    if (ribbonSeen) requestAnimationFrame(glide);
    else last = 0;
  };
  ribbon.addEventListener("scroll", () => {
    if (hold) pos = ribbon.scrollLeft;
  }, { passive: true });
  new IntersectionObserver(([e]) => {
    const was = ribbonSeen;
    ribbonSeen = e.isIntersecting;
    if (ribbonSeen && !was) {
      measureSpan();
      pos = ribbon.scrollLeft;
      requestAnimationFrame(glide);
    }
  }).observe(ribbon);
}
for (const type of ["pointerenter", "focusin", "touchstart"]) ribbon.addEventListener(type, () => (hold = true), { passive: true });
for (const type of ["pointerleave", "focusout", "touchend"]) ribbon.addEventListener(type, () => (hold = false), { passive: true });
ribbon.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse") return;
  startX = e.clientX; startLeft = ribbon.scrollLeft; dragged = false;
  const move = (m: PointerEvent) => {
    if (Math.abs(m.clientX - startX) > 6) dragged = true;
    ribbon.scrollLeft = startLeft - (m.clientX - startX);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", () => removeEventListener("pointermove", move), { once: true });
});
ribbon.addEventListener("dragstart", (e) => e.preventDefault());

/* ---------------------------------------------------------------- modals */
interface Film { title: string; kind: string; summary: string; category: string; src: string; poster: string; ratio: number }
const films: Record<string, Film> = JSON.parse($("#film-data").textContent!);
const filmDialog = $<HTMLDialogElement>("#film-dialog");
const storyDialog = $<HTMLDialogElement>("#story-dialog");
const player = $<HTMLVideoElement>("#film-player");
const occasionFor = (category: string): Occasion =>
  ["weddings", "sde", "drone", "editorial"].includes(category) ? "wedding" : ["debuts", "christenings"].includes(category) ? "debut" : "brand";
let opener: HTMLElement | null = null;

let preferredVolume = 1;
let fadeRaf = 0;
let programmaticVolume = false;
let closingFilm = false;

function cancelVolumeFade() {
  if (fadeRaf) { cancelAnimationFrame(fadeRaf); fadeRaf = 0; }
}
function setPlayerVolume(v: number) {
  programmaticVolume = true;
  player.volume = Math.max(0, Math.min(1, v));
  programmaticVolume = false;
}
function fadeVolume(to: number, duration: number, onDone?: () => void) {
  cancelVolumeFade();
  if (player.muted) { onDone?.(); return; }
  const from = player.volume;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = to > from ? 1 - (1 - t) ** 3 : t * t;
    setPlayerVolume(from + (to - from) * eased);
    if (t < 1) fadeRaf = requestAnimationFrame(step);
    else { fadeRaf = 0; onDone?.(); }
  };
  fadeRaf = requestAnimationFrame(step);
}
player.addEventListener("volumechange", () => {
  if (programmaticVolume || closingFilm) return;
  cancelVolumeFade();
  if (!player.muted) preferredVolume = player.volume;
});

function closeFilm() {
  if (!filmDialog.open || closingFilm) return;
  if (player.paused || player.ended || player.muted || player.volume <= 0.01) {
    filmDialog.close();
    return;
  }
  closingFilm = true;
  filmDialog.classList.add("is-closing");
  fadeVolume(0, 360, () => {
    closingFilm = false;
    filmDialog.classList.remove("is-closing");
    if (filmDialog.open) filmDialog.close();
  });
}

function show(dialog: HTMLDialogElement, from: HTMLElement | null) {
  opener = from;
  blocked = true;
  syncPlayback();
  dialog.showModal();
  document.documentElement.classList.add("modal-open");
  motion?.lenis?.stop();
}
for (const dialog of [filmDialog, storyDialog]) {
  dialog.addEventListener("close", () => {
    blocked = false;
    document.documentElement.classList.remove("modal-open");
    motion?.lenis?.start();
    if (dialog === filmDialog) {
      cancelVolumeFade();
      closingFilm = false;
      filmDialog.classList.remove("is-closing");
      player.pause();
      player.removeAttribute("src");
      player.load();
      setPlayerVolume(preferredVolume);
    } else if (new URLSearchParams(location.search).has("story")) history.replaceState(null, "", location.pathname + location.hash);
    syncPlayback();
    opener?.focus({ preventScroll: true });
  });
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    if (dialog === filmDialog) closeFilm();
    else dialog.close();
  });
}
filmDialog.addEventListener("cancel", (e) => {
  if (!player.paused && !player.ended && !player.muted && player.volume > 0.01) {
    e.preventDefault();
    closeFilm();
  }
});
$(".player-close", filmDialog).addEventListener("submit", (e) => {
  e.preventDefault();
  closeFilm();
});
function openFilm(id: string, from: HTMLElement) {
  const film = Object.hasOwn(films, id) ? films[id] : null;
  if (!film) return;
  cancelVolumeFade();
  closingFilm = false;
  filmDialog.classList.remove("is-closing");
  $("#film-heading").textContent = film.title;
  $("#film-meta").textContent = film.kind;
  $("#film-summary").textContent = film.summary;
  $("#film-cta").dataset.occasion = occasionFor(film.category);
  $("#film-dialog").style.setProperty("--ratio", String(film.ratio));
  player.poster = film.poster;
  player.src = film.src;
  setPlayerVolume(0);
  show(filmDialog, from);
  player.play().then(() => {
    if (filmDialog.open && !closingFilm) fadeVolume(preferredVolume, 950);
  }).catch(() => {
    setPlayerVolume(preferredVolume);
  });
}
interface Story { title: string; category: string; location: string; spec: string; images: { src: string; thumb: string; width: number; height: number; alt: string }[] }

/* story viewer: minimal photocard deck over transparent blurred backdrop */
const viewerStage = $("#story-stage");
const viewerDeckCards = $("#story-deck-cards");
const viewerZoomLayer = $("#story-zoom-layer");
const viewerZoomImg = $<HTMLImageElement>("#story-zoom-img");
const viewerPrevBtn = $<HTMLButtonElement>("#story-prev");
const viewerNextBtn = $<HTMLButtonElement>("#story-next");

let shots: Story["images"] = [];
let deckCards: HTMLElement[] = [];
let shot = -1;
let zoomed = false;
let currentP = 0;
let targetP = 0;
let deckRaf = 0;
let deckLastTime = 0;
let settleTimer = 0;
let lastScrollDir = 0;
let touchStartY: number | null = null;
let touchStartP = 0;
let touchMoved = false;

function formatIndex(n: number) {
  return String(n).padStart(2, "0");
}
function setZoom(on: boolean, e?: PointerEvent | MouseEvent) {
  zoomed = on && shots.length > 0;
  viewerStage.classList.toggle("is-zoomed", zoomed);
  viewerZoomLayer.hidden = !zoomed;
  if (zoomed) {
    const active = shots[Math.max(0, shot)];
    viewerZoomImg.src = active.src;
    viewerZoomImg.alt = active.alt;
    if (e) panZoom(e);
    else {
      viewerZoomImg.style.setProperty("--zx", "50%");
      viewerZoomImg.style.setProperty("--zy", "50%");
    }
  }
}
function panZoom(e: PointerEvent | MouseEvent) {
  if (!zoomed) return;
  const r = viewerZoomLayer.getBoundingClientRect();
  const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
  const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
  viewerZoomImg.style.setProperty("--zx", `${x.toFixed(1)}%`);
  viewerZoomImg.style.setProperty("--zy", `${y.toFixed(1)}%`);
}
function syncActiveIndex(idx: number) {
  if (idx === shot || idx < 0 || idx >= shots.length) return;
  shot = idx;
  viewerPrevBtn.disabled = shot <= 0;
  viewerNextBtn.disabled = shot >= shots.length - 1;
  for (const i of [shot + 1, shot + 2, shot - 1]) {
    if (i >= 0 && i < shots.length) new Image().src = shots[i].src;
  }
}
function renderDeckAt(p: number) {
  if (!deckCards.length) return;
  const stageH = viewerStage.clientHeight || innerHeight;
  const nearest = Math.round(p);

  for (let i = 0; i < deckCards.length; i++) {
    const card = deckCards[i];
    const d = i - p;
    if (reduced.matches) {
      const active = i === nearest;
      card.style.visibility = active ? "visible" : "hidden";
      card.style.opacity = active ? "1" : "0";
      card.style.transform = "none";
      card.style.filter = "none";
      card.style.pointerEvents = active ? "auto" : "none";
      continue;
    }
    if (d > 3.4 || d < -1.25) {
      card.style.visibility = "hidden";
      card.style.opacity = "0";
      card.style.pointerEvents = "none";
      continue;
    }
    const sign = i % 2 === 0 ? -1 : 1;
    if (d >= 0) {
      const depth = Math.min(d, 3.2);
      const scale = 1 - depth * 0.055;
      const tx = sign * depth * 18;
      const ty = depth * 16;
      const rot = sign * depth * 2.8;
      const opacity = d > 2.4 ? Math.max(0, 1 - (d - 2.4) / 0.9) : Math.max(0.45, 1 - depth * 0.18);
      card.style.visibility = "visible";
      card.style.opacity = opacity.toFixed(3);
      card.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
      card.style.pointerEvents = d < 0.28 ? "auto" : "none";
    } else {
      const u = -d;
      const peel = u * (0.88 + 0.32 * u);
      const tx = sign * u * 36;
      const ty = -peel * (stageH * 0.96);
      const rot = sign * u * 8.5;
      const scale = 1 - u * 0.03;
      const opacity = Math.max(0, 1 - Math.max(0, u - 0.35) * 1.55);
      card.style.visibility = "visible";
      card.style.opacity = opacity.toFixed(3);
      card.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
      card.style.pointerEvents = u < 0.2 ? "auto" : "none";
    }
  }
  syncActiveIndex(nearest);
}
function tickDeck(now: number) {
  deckRaf = 0;
  const dt = deckLastTime ? Math.min(0.05, (now - deckLastTime) / 1000) : 1 / 60;
  deckLastTime = now;
  const diff = targetP - currentP;
  if (reduced.matches || Math.abs(diff) < 0.001) {
    currentP = targetP;
    deckLastTime = 0;
    renderDeckAt(currentP);
    return;
  }
  const alpha = 1 - Math.exp(-12 * dt);
  currentP += diff * alpha;
  renderDeckAt(currentP);
  deckRaf = requestAnimationFrame(tickDeck);
}
function setTargetP(next: number, instant = false) {
  const maxIdx = Math.max(0, shots.length - 1);
  targetP = Math.max(0, Math.min(maxIdx, next));
  if (instant || reduced.matches) {
    currentP = targetP;
    deckLastTime = 0;
    if (deckRaf) { cancelAnimationFrame(deckRaf); deckRaf = 0; }
    renderDeckAt(currentP);
  } else if (!deckRaf) {
    deckLastTime = 0;
    deckRaf = requestAnimationFrame(tickDeck);
  }
}
function scheduleSettle() {
  clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    if (touchStartY !== null) return;
    const settled = lastScrollDir > 0
      ? Math.ceil(targetP - 0.16)
      : lastScrollDir < 0
        ? Math.floor(targetP + 0.16)
        : Math.round(targetP);
    lastScrollDir = 0;
    setTargetP(settled);
  }, 150);
}
function goToCard(index: number) {
  if (!shots.length) return;
  clearTimeout(settleTimer);
  lastScrollDir = 0;
  setZoom(false);
  setTargetP(Math.max(0, Math.min(shots.length - 1, index)));
}

viewerPrevBtn.addEventListener("click", () => goToCard(Math.round(targetP) - 1));
viewerNextBtn.addEventListener("click", () => goToCard(Math.round(targetP) + 1));
viewerZoomLayer.addEventListener("click", () => setZoom(false));
viewerZoomLayer.addEventListener("pointermove", (e) => {
  if (zoomed && e.pointerType === "mouse") panZoom(e);
});

// Wheel scrolling drives the card deck smoothly (with stopPropagation so Lenis never intercepts it).
storyDialog.addEventListener("wheel", (e) => {
  if (!storyDialog.open) return;
  e.preventDefault();
  e.stopPropagation();
  if (zoomed || shots.length <= 1) return;
  const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * 360 : e.deltaY;
  if (Math.abs(dy) < 1) return;
  lastScrollDir = dy > 0 ? 1 : -1;
  setTargetP(targetP + dy / 300);
  scheduleSettle();
}, { passive: false });

// Touch drag vertically to peel cards on mobile / touchscreens.
viewerStage.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch" || zoomed || shots.length <= 1) return;
  if ((e.target as HTMLElement).closest("button")) return;
  touchStartY = e.clientY;
  touchStartP = targetP;
  touchMoved = false;
  lastScrollDir = 0;
  clearTimeout(settleTimer);
});
viewerStage.addEventListener("pointermove", (e) => {
  if (touchStartY === null || e.pointerType !== "touch") return;
  const dy = touchStartY - e.clientY;
  if (Math.abs(dy) > 8) touchMoved = true;
  if (Math.abs(dy) > 12) lastScrollDir = dy > 0 ? 1 : -1;
  setTargetP(touchStartP + dy / Math.max(220, viewerStage.clientHeight * 0.48));
});
const endTouch = () => {
  if (touchStartY === null) return;
  touchStartY = null;
  const settled = lastScrollDir > 0
    ? Math.ceil(targetP - 0.16)
    : lastScrollDir < 0
      ? Math.floor(targetP + 0.16)
      : Math.round(targetP);
  lastScrollDir = 0;
  setTargetP(settled);
};
viewerStage.addEventListener("pointerup", endTouch);
viewerStage.addEventListener("pointercancel", endTouch);
addEventListener("resize", () => {
  if (storyDialog.open) renderDeckAt(currentP);
}, { passive: true });

// Clicking the blurred transparent background outside the photocard closes the viewer.
viewerStage.addEventListener("click", (e) => {
  if (zoomed || touchMoved) { touchMoved = false; return; }
  if (!(e.target as HTMLElement).closest(".photocard, .deck-nav, .viewer-zoom-layer")) {
    storyDialog.close();
  }
});

storyDialog.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); goToCard(Math.round(targetP) + 1); }
  else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); goToCard(Math.round(targetP) - 1); }
  else if (e.key === "z" || e.key === "Z") setZoom(!zoomed);
});
storyDialog.addEventListener("cancel", (e) => {
  if (zoomed) { e.preventDefault(); setZoom(false); }
});
storyDialog.addEventListener("close", () => {
  clearTimeout(settleTimer);
  if (deckRaf) { cancelAnimationFrame(deckRaf); deckRaf = 0; }
  setZoom(false);
});

async function openStory(slug: string, from: HTMLElement | null) {
  const res = await fetch(`${base}/data/stories/${slug}.json`);
  if (!res.ok) return;
  const story: Story = await res.json();
  $("#story-heading").textContent = story.title;
  shots = story.images;
  shot = -1;
  $("#story-nav").hidden = shots.length <= 1;

  deckCards = shots.map((s, i) => {
    const figure = document.createElement("figure");
    figure.className = "photocard";
    figure.style.zIndex = String(shots.length - i);
    const frame = document.createElement("div");
    frame.className = "photocard-frame";
    const img = document.createElement("img");
    Object.assign(img, {
      src: s.src,
      alt: s.alt,
      width: s.width,
      height: s.height,
      loading: i < 3 ? "eager" : "lazy",
      decoding: "async",
      draggable: false,
    });
    frame.append(img);
    const caption = document.createElement("figcaption");
    caption.className = "photocard-caption";
    const title = document.createElement("span");
    title.className = "photocard-title";
    title.textContent = story.title;
    const meta = document.createElement("span");
    meta.className = "photocard-meta mono";
    meta.textContent = `MÁLA · ${formatIndex(i + 1)} / ${formatIndex(shots.length)}`;
    caption.append(title, meta);
    figure.append(frame, caption);
    figure.addEventListener("click", (e) => {
      if (touchMoved) { touchMoved = false; return; }
      if (i === shot) setZoom(true, e);
      else goToCard(i);
    });
    return figure;
  });
  viewerDeckCards.replaceChildren(...deckCards);

  setZoom(false);
  history.replaceState(null, "", `?story=${slug}${location.hash}`);
  show(storyDialog, from);
  setTargetP(0, true);
}

document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  if (dragged && target.closest(".ribbon")) { dragged = false; return; }
  const filmButton = target.closest<HTMLElement>("[data-film]");
  if (filmButton) {
    // A clone in the glide track is inert, so resolve focus back to the original card.
    return openFilm(filmButton.dataset.film!, filmButton);
  }
  const storyButton = target.closest<HTMLElement>("[data-story]");
  if (storyButton) return void openStory(storyButton.dataset.story!, storyButton);
  const occasion = target.closest<HTMLElement>("[data-occasion]")?.dataset.occasion as Occasion | undefined;
  if (occasion) setBooking({ occasion });
  if (target.closest("#story-cta, #film-cta")) {
    opener = null;
    const dlg = target.closest("dialog") as HTMLDialogElement;
    if (dlg === filmDialog) closeFilm();
    else dlg.close();
  }
});

$("#add-roving").addEventListener("click", () => {
  const b = getBooking();
  const occasion: Occasion = b.occasion === "debut" ? "debut" : "wedding";
  const addon = ADDONS[occasion].find((a) => a.startsWith("Roving"))!;
  setBooking({ occasion });
  if (!getBooking().addons.includes(addon)) toggleAddon(addon);
  $("#inquire").scrollIntoView();
});

/* ---------------------------------------------------------------- portfolio filter + density */
const gallery = $(".gallery");
const stories = $$(".story", gallery);
const filters = $$<HTMLButtonElement>("[data-filter]");
function rearrange(change: () => void) {
  if (motion) motion.flip(stories, change);
  else change();
}
function applyFilter(category: Category) {
  if (!filters.some((f) => f.dataset.filter === category)) category = "all";
  filters.forEach((f) => f.setAttribute("aria-pressed", String(f.dataset.filter === category)));
  rearrange(() => stories.forEach((s) => (s.hidden = category !== "all" && s.dataset.category !== category)));
}
filters.forEach((f) => f.addEventListener("click", () => applyFilter(f.dataset.filter as Category)));
$$<HTMLElement>("[data-category-link]").forEach((a) => a.addEventListener("click", () => applyFilter(a.dataset.categoryLink as Category)));

/* ---------------------------------------------------------------- film tabs */
const filmTabs = $$<HTMLButtonElement>('[role="tab"]');
function selectTab(tab: HTMLButtonElement) {
  filmTabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")!)!.hidden = !on;
  });
  motion?.refresh();
}
filmTabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = filmTabs[(i + step + filmTabs.length) % filmTabs.length];
    selectTab(next);
    next.focus();
  });
});

/* ---------------------------------------------------------------- colour lab + process + concierge */
const compare = $(".compare");
$<HTMLInputElement>("input", compare).addEventListener("input", (e) => compare.style.setProperty("--split", `${(e.target as HTMLInputElement).value}%`));

const stageImages = $$(".process-stage img");
const stepObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const n = Number((e.target as HTMLElement).dataset.step);
    stageImages.forEach((img, i) => img.classList.toggle("is-active", i === n));
    $$("[data-step]").forEach((li, i) => li.classList.toggle("is-current", i === n));
  }),
  { rootMargin: "-45% 0px -45% 0px" },
);
$$("[data-step]").forEach((s) => stepObserver.observe(s));

const talk = $<HTMLButtonElement>("#talk");
const talkMenu = $("#talk-menu");
function setTalk(open: boolean) {
  talkMenu.hidden = !open;
  talk.setAttribute("aria-expanded", String(open));
}
talk.addEventListener("click", () => setTalk(talkMenu.hidden));
document.addEventListener("click", (e) => !(e.target as HTMLElement).closest(".concierge") && setTalk(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !talkMenu.hidden) { setTalk(false); talk.focus(); }
});
const covering = new Set<Element>();
const awayObserver = new IntersectionObserver((entries) => {
  for (const e of entries) e.isIntersecting ? covering.add(e.target) : covering.delete(e.target);
  $(".concierge").classList.toggle("is-away", covering.size > 0);
  if (covering.size) setTalk(false);
}, { rootMargin: "-35% 0px -30% 0px" });
awayObserver.observe($("#top"));
awayObserver.observe($("#inquire"));

/* ---------------------------------------------------------------- deep links + motion */
if (params.category) applyFilter(params.category);
if (params.story) void openStory(params.story, document.querySelector<HTMLElement>(`[data-story="${params.story}"]`));
syncPlayback();

// Land deep links (#films, #inquire) directly; a native smooth scroll would be cut off when motion boots.
const jumpToHash = () => {
  const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  target?.scrollIntoView({ behavior: "instant" });
};
jumpToHash();
addEventListener("load", jumpToHash, { once: true });

const boot = () => import("./motion").then(async (m) => (motion = await m.initMotion()));
if (!reduced.matches) queueMicrotask(boot);

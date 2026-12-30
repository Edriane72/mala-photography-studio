import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";

gsap.registerPlugin(ScrollTrigger, Flip);
ScrollTrigger.config({ ignoreMobileResize: true });

export async function initMotion() {
  const api = {
    lenis: null as { stop(): void; start(): void } | null,
    refresh() {
      ScrollTrigger.refresh();
    },
    flip(items: HTMLElement[], change: () => void) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
      const state = Flip.getState(items);
      change();
      Flip.from(state, {
        duration: 0.55, ease: "power3.inOut", absolute: false, scale: true,
        onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.45 }),
        onComplete: () => ScrollTrigger.refresh(),
      });
    },
  };

  const mm = gsap.matchMedia();

  // Desktop with a fine pointer: full bidirectional reveals, hero aperture, parallax, and scrubbed depth effects.
  mm.add("(min-width: 960px) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    const reveal = (trigger: gsap.DOMTarget, start = "top 94%") => ({
      trigger,
      start,
      toggleActions: "play none none reverse",
      fastScrollEnd: true,
    });

    gsap.fromTo(
      ".hero-stage",
      { scale: 1, borderRadius: "0px" },
      { scale: 0.96, borderRadius: "24px", ease: "none", force3D: true, scrollTrigger: { trigger: ".hero", start: "top top", end: "+=55%", scrub: 0.15 } },
    );
    gsap.to(".hero-content", {
      y: -48, opacity: 0.55, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".hero-stage", start: "top top", end: "bottom top", scrub: 0.15 },
    });
    gsap.from(".pillar", {
      y: 72, opacity: 0, stagger: 0.08, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".pillars", start: "top 96%", end: "top 64%", scrub: 0.15 },
    });

    // Subtle viewfinder parallax inside each portfolio frame as you scroll up and down.
    for (const img of gsap.utils.toArray<HTMLElement>(".story-frame img")) {
      gsap.fromTo(
        img,
        { yPercent: -5 },
        { yPercent: 5, ease: "none", force3D: true, scrollTrigger: { trigger: img.closest(".story-frame")!, start: "top bottom", end: "bottom top", scrub: 0.15 } },
      );
    }

    // Gentle vertical depth parallax on the founder portrait column.
    gsap.fromTo(
      ".about .portrait",
      { y: 20 },
      { y: -20, ease: "none", force3D: true, scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: 0.15 } },
    );

    // Flagship film theater (active tab): cinematic scrubbed aperture scale-in.
    for (const theater of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .theater")) {
      gsap.fromTo(
        theater,
        { scale: 0.95, opacity: 0.8 },
        { scale: 1, opacity: 1, ease: "none", force3D: true, scrollTrigger: { trigger: theater.parentElement!, start: "top 94%", end: "top 48%", scrub: 0.15 } },
      );
    }

    // Core Memories polaroid print stack: scrubbed fan-out on scroll down, tuck-in on scroll up.
    const prints = gsap.utils.toArray<HTMLElement>(".print-stack img");
    if (prints.length === 3) {
      const fanTrigger = { trigger: ".core", start: "top 90%", end: "center 50%", scrub: 0.15 };
      gsap.fromTo(prints[0], { xPercent: -8, y: 24, rotation: -3, opacity: 0.78 }, { xPercent: -36, y: -4, rotation: -10, opacity: 1, ease: "none", force3D: true, scrollTrigger: fanTrigger });
      gsap.fromTo(prints[1], { xPercent: 8, y: 24, rotation: 3, opacity: 0.78 }, { xPercent: 36, y: -4, rotation: 9, opacity: 1, ease: "none", force3D: true, scrollTrigger: fanTrigger });
      gsap.fromTo(prints[2], { y: 32, scale: 0.94, rotation: 0 }, { y: -12, scale: 1.03, rotation: -1.5, ease: "none", force3D: true, scrollTrigger: fanTrigger });
    }

    // Bidirectional section & card reveals on desktop.
    for (const section of gsap.utils.toArray<HTMLElement>(".section")) {
      const heading = section.querySelectorAll(":scope > .wrap > .eyebrow, :scope > .wrap > h2, :scope > .wrap > div > .eyebrow, :scope > .wrap > div > .badge, :scope > .wrap > div > h2");
      if (!heading.length) continue;
      gsap.from(heading, { y: 24, opacity: 0, stagger: 0.07, duration: 0.65, ease: "power3.out", force3D: true, scrollTrigger: reveal(section, "top 92%") });
    }
    for (const story of gsap.utils.toArray<HTMLElement>(".story")) {
      gsap.from(story.querySelector("button"), { scale: 0.96, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, scrollTrigger: reveal(story, "top 95%") });
    }
    for (const strip of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .strip")) {
      gsap.from(strip.children, { y: 20, opacity: 0, stagger: 0.08, duration: 0.6, ease: "power3.out", force3D: true, scrollTrigger: reveal(strip, "top 93%") });
    }
    gsap.from(".ribbon", { y: 28, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, scrollTrigger: reveal(".ribbon", "top 94%") });
    gsap.from(".service-grid details", { y: 22, opacity: 0, stagger: { amount: 0.3, from: "start" }, duration: 0.55, ease: "power3.out", force3D: true, scrollTrigger: reveal(".service-grid", "top 93%") });
    gsap.from(".compare", { y: 24, opacity: 0, scale: 0.97, duration: 0.65, ease: "power3.out", force3D: true, scrollTrigger: reveal(".compare", "top 93%") });
    if (document.querySelector(".review")) {
      gsap.from(".review", { y: 24, opacity: 0, stagger: 0.08, duration: 0.6, ease: "power3.out", force3D: true, scrollTrigger: reveal(".review-grid", "top 93%") });
    }
    gsap.from(".faq details", { y: 18, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out", force3D: true, scrollTrigger: reveal(".faq-grid", "top 92%") });
    gsap.from(".contact-list li", { y: 16, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out", force3D: true, scrollTrigger: reveal(".contact-list", "top 93%") });
    gsap.from(".inquiry", { y: 28, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, scrollTrigger: reveal(".inquiry", "top 93%") });
  });

  // Phones & touch devices: lightweight single-pass reveals (no reverse-flicker or heavy scrubbed parallax).
  mm.add("((max-width: 959.98px) or (pointer: coarse)) and (prefers-reduced-motion: no-preference)", () => {
    for (const section of gsap.utils.toArray<HTMLElement>(".section")) {
      const heading = section.querySelectorAll(":scope > .wrap > .eyebrow, :scope > .wrap > h2, :scope > .wrap > div > .eyebrow, :scope > .wrap > div > .badge, :scope > .wrap > div > h2");
      if (!heading.length) continue;
      gsap.from(heading, { y: 18, opacity: 0, stagger: 0.06, duration: 0.5, ease: "power2.out", clearProps: "transform,opacity", scrollTrigger: { trigger: section, start: "top 92%", once: true } });
    }
    for (const el of gsap.utils.toArray<HTMLElement>(".story button, .compare, .inquiry")) {
      gsap.from(el, { y: 20, opacity: 0, duration: 0.5, ease: "power2.out", clearProps: "transform,opacity", scrollTrigger: { trigger: el, start: "top 94%", once: true } });
    }
  });

  // All viewports with motion enabled: lightweight progress bars & accordion refresh.
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.to(".scroll-progress i", {
      scaleX: 1, ease: "none", force3D: true,
      scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: true },
    });
    gsap.to(".rail i", {
      scaleY: 1, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".timeline", start: "top 60%", end: "bottom 60%", scrub: true },
    });

    // Keep ScrollTrigger aligned when accordions open/close or lazy assets finish loading.
    let refreshTimer = 0;
    const onToggle = () => {
      clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 380);
    };
    document.addEventListener("toggle", onToggle, true);
    const onLoad = () => ScrollTrigger.refresh();
    addEventListener("load", onLoad, { once: true });

    return () => {
      clearTimeout(refreshTimer);
      document.removeEventListener("toggle", onToggle, true);
      removeEventListener("load", onLoad);
    };
  });
  return api;
}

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

  // Desktop with a fine pointer: GPU-composited hero depth & parallax driven by native compositor scroll.
  mm.add("(min-width: 960px) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    // Pure transform-only scale on the hero stage (no clip-path or border-radius repaints over playing video).
    gsap.fromTo(
      ".hero-stage",
      { scale: 1 },
      { scale: 0.965, ease: "none", force3D: true, scrollTrigger: { trigger: ".hero", start: "top top", end: "+=55%", scrub: 0.15 } },
    );
    gsap.to(".hero-content", {
      y: -48, opacity: 0.55, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".hero-stage", start: "top top", end: "bottom top", scrub: 0.15 },
    });
    gsap.from(".pillar", {
      y: 56, opacity: 0, stagger: 0.08, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".pillars", start: "top 96%", end: "top 64%", scrub: 0.15 },
    });

    // Gentle vertical depth parallax on the founder portrait column.
    gsap.fromTo(
      ".about .portrait",
      { y: 18 },
      { y: -18, ease: "none", force3D: true, scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: 0.15 } },
    );
  });

  // All viewports with motion enabled: crisp one-shot reveals and GPU-scrubbed progress/fan effects.
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const reveal = (trigger: gsap.DOMTarget, start = "top 92%") => ({
      trigger,
      start,
      once: true,
    });

    // Top-of-page scroll progress bar.
    gsap.to(".scroll-progress i", {
      scaleX: 1, ease: "none", force3D: true,
      scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: 0.1 },
    });

    // Process timeline progress rail.
    gsap.to(".rail i", {
      scaleY: 1, ease: "none", force3D: true,
      scrollTrigger: { trigger: ".timeline", start: "top 60%", end: "bottom 60%", scrub: 0.1 },
    });

    // Section headlines & eyebrows.
    for (const section of gsap.utils.toArray<HTMLElement>(".section")) {
      const heading = section.querySelectorAll(":scope > .wrap > .eyebrow, :scope > .wrap > h2, :scope > .wrap > div > .eyebrow, :scope > .wrap > div > .badge, :scope > .wrap > div > h2");
      if (!heading.length) continue;
      gsap.from(heading, {
        y: 22, opacity: 0, stagger: 0.07, duration: 0.65, ease: "power3.out", force3D: true, clearProps: "transform",
        scrollTrigger: reveal(section, "top 92%"),
      });
    }

    // Portfolio story cards.
    for (const story of gsap.utils.toArray<HTMLElement>(".story")) {
      gsap.from(story.querySelector("button"), {
        y: 24, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, clearProps: "transform",
        scrollTrigger: reveal(story, "top 94%"),
      });
    }

    // Flagship film theater (active tab): scrubbed aperture scale-in.
    for (const theater of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .theater")) {
      gsap.fromTo(
        theater,
        { scale: 0.96, opacity: 0.85 },
        { scale: 1, opacity: 1, ease: "none", force3D: true, scrollTrigger: { trigger: theater.parentElement!, start: "top 94%", end: "top 48%", scrub: 0.15 } },
      );
    }

    // Film story strip (active tab) & reel ribbon.
    for (const strip of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .strip")) {
      gsap.from(strip.children, {
        y: 20, opacity: 0, stagger: 0.08, duration: 0.6, ease: "power3.out", force3D: true, clearProps: "transform",
        scrollTrigger: reveal(strip, "top 93%"),
      });
    }
    gsap.from(".ribbon", {
      y: 24, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".ribbon", "top 94%"),
    });

    // Services accordion cards.
    gsap.from(".service-grid details", {
      y: 20, opacity: 0, stagger: { amount: 0.28, from: "start" }, duration: 0.55, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".service-grid", "top 93%"),
    });

    // Core Memories polaroid print stack: scrubbed fan-out on scroll down, tuck-in on scroll up.
    const prints = gsap.utils.toArray<HTMLElement>(".print-stack img");
    if (prints.length === 3) {
      const fanTrigger = { trigger: ".core", start: "top 90%", end: "center 50%", scrub: 0.15 };
      gsap.fromTo(prints[0], { xPercent: -8, y: 24, rotation: -3, opacity: 0.78 }, { xPercent: -36, y: -4, rotation: -10, opacity: 1, ease: "none", force3D: true, scrollTrigger: fanTrigger });
      gsap.fromTo(prints[1], { xPercent: 8, y: 24, rotation: 3, opacity: 0.78 }, { xPercent: 36, y: -4, rotation: 9, opacity: 1, ease: "none", force3D: true, scrollTrigger: fanTrigger });
      gsap.fromTo(prints[2], { y: 32, scale: 0.94, rotation: 0 }, { y: -12, scale: 1.03, rotation: -1.5, ease: "none", force3D: true, scrollTrigger: fanTrigger });
    }

    // About colour lab compare widget.
    gsap.from(".compare", {
      y: 22, opacity: 0, scale: 0.97, duration: 0.65, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".compare", "top 93%"),
    });

    // Reviews cards (when present).
    if (document.querySelector(".review")) {
      gsap.from(".review", {
        y: 22, opacity: 0, stagger: 0.08, duration: 0.6, ease: "power3.out", force3D: true, clearProps: "transform",
        scrollTrigger: reveal(".review-grid", "top 93%"),
      });
    }

    // FAQ items.
    gsap.from(".faq details", {
      y: 16, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".faq-grid", "top 92%"),
    });

    // Inquiry contact list & form card.
    gsap.from(".contact-list li", {
      y: 16, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".contact-list", "top 93%"),
    });
    gsap.from(".inquiry", {
      y: 24, opacity: 0, duration: 0.65, ease: "power3.out", force3D: true, clearProps: "transform",
      scrollTrigger: reveal(".inquiry", "top 93%"),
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

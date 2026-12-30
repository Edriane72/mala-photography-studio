import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, Flip);

export async function initMotion() {
  const api = {
    lenis: null as Lenis | null,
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

  // Desktop with a real pointer: momentum scroll, hero parallax, and scrubbed depth effects.
  mm.add("(min-width: 960px) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true, anchors: true });
    api.lenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Clip the whole stage instead of scaling it: video and overlay are cut as one and cannot drift apart.
    gsap.fromTo(
      ".hero-stage",
      { clipPath: "inset(0% 0% 0% 0% round 0px)" },
      { clipPath: "inset(2.5% 2.5% 2.5% 2.5% round 24px)", ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "+=55%", scrub: true } },
    );
    gsap.to(".hero-content", {
      y: -48, opacity: 0.55, ease: "none",
      scrollTrigger: { trigger: ".hero-stage", start: "top top", end: "bottom top", scrub: true },
    });
    gsap.from(".pillar", {
      y: 90, opacity: 0, stagger: 0.1, ease: "none",
      scrollTrigger: { trigger: ".pillars", start: "top 98%", end: "top 62%", scrub: 0.45 },
    });

    // Subtle viewfinder parallax inside each portfolio frame as you scroll up and down.
    for (const img of gsap.utils.toArray<HTMLElement>(".story-frame img")) {
      gsap.fromTo(
        img,
        { yPercent: -6 },
        { yPercent: 6, ease: "none", scrollTrigger: { trigger: img.closest(".story-frame")!, start: "top bottom", end: "bottom top", scrub: true } },
      );
    }

    // Gentle vertical depth parallax on the founder portrait column.
    gsap.fromTo(
      ".about .portrait",
      { y: 24 },
      { y: -24, ease: "none", scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: true } },
    );

    return () => { gsap.ticker.remove(tick); lenis.destroy(); api.lenis = null; };
  });

  // All viewports with motion enabled: bidirectional scroll reveals and scrubbed progress/fan effects.
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    // Top-of-page scroll progress bar (tracks both down and up).
    gsap.to(".scroll-progress i", {
      scaleX: 1, ease: "none",
      scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: 0.15 },
    });

    // Process timeline progress rail.
    gsap.to(".rail i", {
      scaleY: 1, ease: "none",
      scrollTrigger: { trigger: ".timeline", start: "top 60%", end: "bottom 60%", scrub: true },
    });

    // Section headlines & eyebrows: smooth bidirectional rise on scroll down and reverse on scroll up.
    for (const section of gsap.utils.toArray<HTMLElement>(".section")) {
      const heading = section.querySelectorAll(":scope > .wrap > .eyebrow, :scope > .wrap > h2, :scope > .wrap > div > .eyebrow, :scope > .wrap > div > .badge, :scope > .wrap > div > h2");
      if (!heading.length) continue;
      gsap.from(heading, {
        y: 28, opacity: 0, stagger: 0.08, duration: 0.7, ease: "power3.out",
        scrollTrigger: { trigger: section, start: "top 86%", toggleActions: "play none none reverse" },
      });
    }

    // Portfolio story cards: bidirectional reveal as they enter and leave.
    for (const story of gsap.utils.toArray<HTMLElement>(".story")) {
      gsap.from(story.querySelector("button"), {
        y: 36, opacity: 0, duration: 0.72, ease: "power3.out",
        scrollTrigger: { trigger: story, start: "top 90%", toggleActions: "play none none reverse" },
      });
    }

    // Flagship film theater (active tab): cinematic scrubbed aperture scale-in.
    for (const theater of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .theater")) {
      gsap.fromTo(
        theater,
        { scale: 0.94, opacity: 0.75 },
        { scale: 1, opacity: 1, ease: "none", scrollTrigger: { trigger: theater, start: "top 94%", end: "top 46%", scrub: 0.5 } },
      );
    }

    // Film story strip (active tab) & reel ribbon: bidirectional entrances.
    for (const strip of gsap.utils.toArray<HTMLElement>(".stage-panel:not([hidden]) .strip")) {
      gsap.from(strip.children, {
        y: 24, opacity: 0, stagger: 0.09, duration: 0.65, ease: "power3.out",
        scrollTrigger: { trigger: strip, start: "top 88%", toggleActions: "play none none reverse" },
      });
    }
    gsap.from(".ribbon", {
      y: 34, opacity: 0, duration: 0.75, ease: "power3.out",
      scrollTrigger: { trigger: ".ribbon", start: "top 90%", toggleActions: "play none none reverse" },
    });

    // Services accordion cards: staggered bidirectional wave.
    gsap.from(".service-grid details", {
      y: 26, opacity: 0, stagger: { amount: 0.35, from: "start" }, duration: 0.6, ease: "power3.out",
      scrollTrigger: { trigger: ".service-grid", start: "top 88%", toggleActions: "play none none reverse" },
    });

    // Core Memories polaroid print stack: scrubbed fan-out on scroll down, tuck-in on scroll up.
    const prints = gsap.utils.toArray<HTMLElement>(".print-stack img");
    if (prints.length === 3) {
      const fanTrigger = { trigger: ".core", start: "top 88%", end: "center 48%", scrub: 0.6 };
      gsap.fromTo(prints[0], { xPercent: -8, y: 26, rotation: -3, opacity: 0.75 }, { xPercent: -36, y: -4, rotation: -10, opacity: 1, ease: "none", scrollTrigger: fanTrigger });
      gsap.fromTo(prints[1], { xPercent: 8, y: 26, rotation: 3, opacity: 0.75 }, { xPercent: 36, y: -4, rotation: 9, opacity: 1, ease: "none", scrollTrigger: fanTrigger });
      gsap.fromTo(prints[2], { y: 36, scale: 0.94, rotation: 0 }, { y: -12, scale: 1.03, rotation: -1.5, ease: "none", scrollTrigger: fanTrigger });
    }

    // About colour lab compare widget: bidirectional scale/fade reveal.
    gsap.from(".compare", {
      y: 28, opacity: 0, scale: 0.97, duration: 0.75, ease: "power3.out",
      scrollTrigger: { trigger: ".compare", start: "top 88%", toggleActions: "play none none reverse" },
    });

    // Reviews cards (when present).
    if (document.querySelector(".review")) {
      gsap.from(".review", {
        y: 28, opacity: 0, stagger: 0.09, duration: 0.65, ease: "power3.out",
        scrollTrigger: { trigger: ".review-grid", start: "top 88%", toggleActions: "play none none reverse" },
      });
    }

    // FAQ items: staggered bidirectional entrance.
    gsap.from(".faq details", {
      y: 22, opacity: 0, stagger: 0.06, duration: 0.55, ease: "power3.out",
      scrollTrigger: { trigger: ".faq-grid", start: "top 86%", toggleActions: "play none none reverse" },
    });

    // Inquiry contact list & form card: bidirectional rise.
    gsap.from(".contact-list li", {
      y: 18, opacity: 0, stagger: 0.06, duration: 0.55, ease: "power3.out",
      scrollTrigger: { trigger: ".contact-list", start: "top 88%", toggleActions: "play none none reverse" },
    });
    gsap.from(".inquiry", {
      y: 36, opacity: 0, duration: 0.75, ease: "power3.out",
      scrollTrigger: { trigger: ".inquiry", start: "top 88%", toggleActions: "play none none reverse" },
    });

    // Refresh positions after lazy assets settle.
    addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
  });
  return api;
}

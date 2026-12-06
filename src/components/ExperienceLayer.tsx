import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { startHeartbeat, trackEvent } from "../lib/insights";

/**
 * The site-wide experience layer.
 *
 * One rAF-throttled scroll/pointer loop publishes scroll progress, scroll
 * velocity and pointer position as CSS variables. Variables are written only
 * to the handful of elements that actually read them, never to `:root`:
 * inherited custom properties on the root force a style recalculation of the
 * whole document on every frame (see docs/frontend.md#performance-rules).
 *
 * It also adds a route curtain, a cursor companion with contextual labels,
 * pointer tilt for `[data-tilt]` elements and a chapter rail. Reduced-motion
 * visitors get the content with no transitions; touch devices never see the
 * cursor companion.
 */

const CHAPTER_LABELS: Array<[RegExp, string]> = [
  [/^\/drops\/psychedelic-minds/, "THE ROOM"],
  [/^\/drops/, "THE DROP"],
  [/^\/products/, "THE OBJECT"],
  [/^\/lookbook|^\/looks/, "THE STORY"],
  [/^\/about/, "THE STORY"],
  [/^\/cart|^\/checkout|^\/order-confirmation/, "THE CART"],
  [
    /^\/account|^\/login|^\/register|^\/forgot-password|^\/wishlist/,
    "YOUR CREWWW",
  ],
  [/^\/search/, "THE SEARCH"],
  [/^\/admin/, "THE CONSOLE"],
  [/^\/design-system/, "THE SYSTEM"],
];

function routeLabel(pathname: string): string {
  if (pathname === "/showroom") return "THE BLOCK";
  // The storefront is the index route; it gets commerce chrome, not the HUD.
  if (pathname === "/") return "THE STORE";
  return (
    CHAPTER_LABELS.find(([pattern]) => pattern.test(pathname))?.[1] ??
    "THE EDIT"
  );
}

function scrollToHash(hash: string) {
  if (!hash) return;
  const target = document.getElementById(hash.replace("#", ""));
  target?.scrollIntoView({ behavior: "auto", block: "start" });
}

/** Elements outside this component that consume the published variables. */
// Only small elements read these per-frame variables. Writing them to large
// sections invalidates thousands of descendants on every scroll frame.
const EXTERNAL_VAR_TARGETS = [
  ".xp-ambient",
  ".xp-hud",
  ".hero-flicker",
  // Scroll-scrubbed sacred motion: shop world, black hole, five doors.
  ".v2-shop",
  ".v2-worlds",
  ".v2-hole-viz",
  ".v2-doors-stage",
];

/**
 * World mode = full intensity. Store mode = calm commerce.
 *
 * The cheap global atmosphere (`.xp-ambient`) renders on every route. The
 * expensive world-specific effects — HUD/chapter rail, custom cursor, pointer
 * tilt, route curtain — only render and run on world routes. Everything else
 * (shop, product, cart, checkout, account, policies) gets commerce chrome only.
 */
function isWorldRoute(pathname: string): boolean {
  // The v1 showroom keeps the full world treatment; the v2 storefront at `/`
  // is deliberately calm so the front door never pays for the effects layer.
  if (pathname === "/showroom") return true;
  if (pathname === "/drops/psychedelic-minds") return true;
  return pathname.startsWith("/drops/psychedelic-minds/");
}

export function ExperienceLayer() {
  const location = useLocation();
  const world = isWorldRoute(location.pathname);
  const [chapter, setChapter] = useState(() => routeLabel(location.pathname));
  const [curtain, setCurtain] = useState<{ id: number; label: string } | null>(
    null,
  );
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLSpanElement | null>(null);
  const chapterRef = useRef(chapter);
  const firstPath = useRef(location.pathname);
  const firstRender = useRef(true);

  chapterRef.current = chapter;

  // GPU budget: pause CSS animation scopes entirely while they are off
  // screen (the canvases pause themselves via startAmbientLoop). Scopes
  // opt in with [data-motion-scope]; resumed the moment they re-enter.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const scopes = document.querySelectorAll<HTMLElement>(
      "[data-motion-scope]",
    );
    if (!scopes.length) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            delete el.dataset.motionPaused;
          } else {
            el.dataset.motionPaused = "true";
          }
        }
      },
      { threshold: 0.02 },
    );
    scopes.forEach((scope) => io.observe(scope));
    return () => io.disconnect();
  }, [location.pathname]);

  useEffect(() => startHeartbeat(), []);

  useEffect(() => {
    trackEvent("page_view", { destination: location.pathname });
  }, [location.pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    // Re-evaluated on every route change because this effect re-runs.
    const world = isWorldRoute(location.pathname);
    let scrollFrame = 0;
    let pointerFrame = 0;
    let lastScrollY = window.scrollY;
    let lastScrollTime = performance.now();
    let velocity = 0;
    let tiltElement: HTMLElement | null = null;
    let tiltRect: DOMRect | null = null;
    let lastHover = "";
    let lastLabel = "";
    let pointerSeen = false;
    let chapterAt = 0;
    let sections = Array.from(
      document.querySelectorAll<HTMLElement>("[data-chapter]"),
    );
    let sectionRefresh = 0;
    let resizeTimer = 0;
    let pendingPointer: { x: number; y: number } | null = null;

    // Scoped CSS-variable writes. Only the elements that read a variable are
    // invalidated, and unchanged values are skipped entirely.
    let targets: HTMLElement[] = [];
    const written: Record<string, string> = {};
    const refreshTargets = () => {
      targets = [
        glowRef.current,
        cursorRef.current,
        labelRef.current,
        ...EXTERNAL_VAR_TARGETS.map((selector) =>
          document.querySelector<HTMLElement>(selector),
        ),
      ].filter((element): element is HTMLElement =>
        Boolean(element?.isConnected),
      );
    };
    refreshTargets();
    const writeVar = (name: string, value: string) => {
      if (written[name] === value) return;
      written[name] = value;
      for (const element of targets) element.style.setProperty(name, value);
    };

    const sectionObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            window.clearTimeout(sectionRefresh);
            sectionRefresh = window.setTimeout(() => {
              sections = Array.from(
                document.querySelectorAll<HTMLElement>("[data-chapter]"),
              );
              refreshTargets();
            }, 200);
          })
        : null;
    sectionObserver?.observe(document.body, {
      childList: true,
      subtree: true,
    });

    const clearTilt = () => {
      if (!tiltElement) return;
      tiltElement.classList.remove("is-tilting");
      tiltElement.style.removeProperty("--xp-rx");
      tiltElement.style.removeProperty("--xp-ry");
      tiltElement.style.removeProperty("--xp-lift");
      tiltElement = null;
      tiltRect = null;
    };

    const applyChapter = (next: string) => {
      if (!next || next === chapterRef.current) return;
      chapterRef.current = next;
      setChapter(next);
    };

    const findChapter = (): string => {
      if (!sections.length) return routeLabel(location.pathname);
      const line = window.innerHeight * 0.42;
      let current = "";
      for (const section of sections) {
        const bounds = section.getBoundingClientRect();
        if (bounds.top <= line && bounds.bottom > line)
          current = section.dataset.chapter ?? "";
        else if (bounds.top <= line)
          current = section.dataset.chapter ?? current;
      }
      return current || routeLabel(location.pathname);
    };

    let lastProgress = "";
    let lastVelocity = "";

    const updateScroll = () => {
      scrollFrame = 0;
      if (document.visibilityState === "hidden") return;
      const y = window.scrollY;
      const max = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.max(0, Math.min(1, y / max));
      const now = performance.now();
      const delta = Math.max(16, now - lastScrollTime);
      velocity = Math.max(-1, Math.min(1, ((y - lastScrollY) / delta) * 0.9));
      lastScrollY = y;
      lastScrollTime = now;

      // Quantised values skip most writes: 100 progress steps and 40 velocity
      // steps are plenty for a colour field, and cut style recalcs ~10x.
      const nextProgress = Math.round(progress * 20) / 20 + "";
      const nextVelocity = Math.round(velocity * 5) / 5 + "";
      if (nextProgress !== lastProgress) {
        writeVar("--xp-progress", nextProgress);
        lastProgress = nextProgress;
      }
      if (nextVelocity !== lastVelocity) {
        writeVar("--xp-velocity", nextVelocity);
        lastVelocity = nextVelocity;
      }
      const percent = String(Math.round(progress * 100)).padStart(3, "0");
      if (countRef.current && countRef.current.textContent !== percent)
        countRef.current.textContent = percent;
      // Chapter detection is coarse: reading many bounding rects on every
      // frame is what turns a smooth scroll into a stutter. Only world routes
      // show the chapter rail, so only world routes pay for detection.
      if (world && now - chapterAt >= (Math.abs(velocity) > 0.35 ? 200 : 500)) {
        chapterAt = now;
        applyChapter(findChapter());
      }
    };

    const onScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(updateScroll);
    };

    // Pointer values are coalesced to one write per frame. Previously every
    // pointermove wrote inherited variables onto the document root.
    const flushPointer = () => {
      pointerFrame = 0;
      if (!pendingPointer) return;
      const { x, y } = pendingPointer;
      pendingPointer = null;
      writeVar("--xp-cx", `${x}px`);
      writeVar("--xp-cy", `${y}px`);
      writeVar("--xp-px", (x / window.innerWidth - 0.5).toFixed(3));
      writeVar("--xp-py", (y / window.innerHeight - 0.5).toFixed(3));
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (!world) return;
      const target = event.target instanceof Element ? event.target : null;
      pointerSeen = true;

      root.dataset.xpPointer = "on";
      pendingPointer = { x: event.clientX, y: event.clientY };
      if (!pointerFrame)
        pointerFrame = window.requestAnimationFrame(flushPointer);

      const interactive = target?.closest(
        'a, button, [role="button"], input, select, textarea, label, [data-cursor]',
      );
      const hover = interactive ? "on" : "off";
      if (hover !== lastHover) {
        root.dataset.xpHover = hover;
        lastHover = hover;
      }

      const labelTarget = target?.closest<HTMLElement>("[data-cursor]");
      const label = labelTarget?.dataset.cursor ?? "";
      if (label !== lastLabel) {
        lastLabel = label;
        root.dataset.xpLabel = label ? "on" : "off";
        if (labelRef.current) labelRef.current.textContent = label;
      }

      if (reduceMotion) return;
      const nextTilt = target?.closest<HTMLElement>("[data-tilt]") ?? null;
      if (nextTilt !== tiltElement) {
        clearTilt();
        if (nextTilt) {
          tiltElement = nextTilt;
          tiltRect = nextTilt.getBoundingClientRect();
          nextTilt.classList.add("is-tilting");
        }
      }
      if (!tiltElement || !tiltRect) return;
      const x =
        (event.clientX - tiltRect.left) / Math.max(1, tiltRect.width) - 0.5;
      const y =
        (event.clientY - tiltRect.top) / Math.max(1, tiltRect.height) - 0.5;
      tiltElement.style.setProperty("--xp-ry", `${(x * 7).toFixed(2)}deg`);
      tiltElement.style.setProperty("--xp-rx", `${(-y * 7).toFixed(2)}deg`);
      tiltElement.style.setProperty("--xp-lift", "-4px");
    };

    const onPointerLeave = () => {
      root.dataset.xpPointer = "off";
      root.dataset.xpHover = "off";
      root.dataset.xpLabel = "off";
      lastHover = "";
      lastLabel = "";
      clearTilt();
    };

    const onPointerDown = () => {
      if (!pointerSeen) return;
      cursorRef.current?.classList.add("is-pressed");
    };
    const onPointerUp = () => cursorRef.current?.classList.remove("is-pressed");

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        refreshTargets();
        onScroll();
      }, 120);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    // Custom cursor + pointer tilt are world-only; commerce routes stay quiet.
    if (world) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }

    updateScroll();

    return () => {
      window.clearTimeout(sectionRefresh);
      window.clearTimeout(resizeTimer);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (world) {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        document.documentElement.removeEventListener(
          "pointerleave",
          onPointerLeave,
        );
      }
      clearTilt();
    };
  }, [location.pathname]);

  // Page-to-page transition and scroll position.
  useEffect(() => {
    const pathChanged = firstPath.current !== location.pathname;
    firstPath.current = location.pathname;

    if (!pathChanged && firstRender.current) {
      if (location.hash) scrollToHash(location.hash);
      firstRender.current = false;
      return undefined;
    }
    firstRender.current = false;

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    if (!pathChanged) {
      if (location.hash) scrollToHash(location.hash);
      return undefined;
    }

    if (location.hash)
      window.requestAnimationFrame(() => scrollToHash(location.hash));
    else window.scrollTo({ top: 0, behavior: "auto" });

    if (reduceMotion) return undefined;

    // Route curtain + chapter label are world-only.
    if (!isWorldRoute(location.pathname)) return undefined;

    setChapter(routeLabel(location.pathname));
    const id = Date.now();
    setCurtain({ id, label: routeLabel(location.pathname) });
    const timer = window.setTimeout(
      () => setCurtain((current) => (current?.id === id ? null : current)),
      820,
    );
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash]);

  return (
    <>
      <div className="xp-ambient" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="xp-ambient-eye" />
      </div>
      {world && (
        <>
          <aside className="xp-hud" aria-hidden="true">
            <span className="xp-hud-count" ref={countRef}>
              000
            </span>
            <span className="xp-hud-rail">
              <i />
            </span>
            <span className="xp-hud-chapter">{chapter}</span>
          </aside>
          <div className="xp-cursor-glow" ref={glowRef} aria-hidden="true" />
          <div className="xp-cursor" ref={cursorRef} aria-hidden="true">
            <i />
          </div>
          <div className="xp-label" ref={labelRef} aria-hidden="true" />
          {curtain && (
            <div className="xp-curtain" key={curtain.id} aria-hidden="true">
              <div className="xp-curtain-mark">
                <span>CREWWW</span>
                <i />
              </div>
              <b>{curtain.label}</b>
              <span className="xp-curtain-meta">SIGNAL THROUGH / 001</span>
            </div>
          )}
        </>
      )}
    </>
  );
}

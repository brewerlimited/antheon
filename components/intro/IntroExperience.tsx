"use client";

import { VectorIcon } from "@/components/VectorIcon";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { NavigationBrand } from "./navigation-brand";
import type { IgnitionStats } from "./ignition-scene";
import { IGNITION } from "./ignition-timeline";
import "./intro.css";

type Scene = {
  render(time: number, exitProgress: number, pointer: { x: number; y: number }): void;
  resize(): void;
  updateBrand(brand: NavigationBrand): void;
  dispose(): void;
  stats?(): IgnitionStats;
};
export type IntroVariant = "classic" | "ignition";

const SESSION_KEY = "antheon:intro:v1";
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => value * value * (3 - 2 * value);

const VARIANTS = {
  classic: {
    enterAt: 4.10, enterDuration: .85, revealAt: 3.425, revealDuration: .065, holdLimit: 5.4,
    phase: (time: number, exit: number) => time < .35 ? "signal" : time < 1.1 ? "environment" : time < 1.8 ? "structure" : time < 2.4 ? "surge" : time < 3.45 ? "construct" : exit > 0 ? "enter" : "ready",
    labels: { signal: "SIGNAL / 001", environment: "ENVIRONMENT / 01", structure: "STRUCTURE ACTIVE", surge: "VECTOR FIELD", construct: "FORM / 01", ready: "SYSTEM READY", enter: "ENTERING ENVIRONMENT" } as Record<string, string>,
  },
  ignition: {
    enterAt: IGNITION.enter, enterDuration: IGNITION.enterDuration, revealAt: IGNITION.reveal, revealDuration: IGNITION.revealDuration, holdLimit: IGNITION.enter + 1.3,
    phase: (time: number, exit: number) => exit > 0 ? "enter" : time < .6 ? "boot" : time < IGNITION.detonate ? "charge" : time < IGNITION.assemble ? "detonation" : time < IGNITION.lock ? "assembly" : time < IGNITION.reveal + IGNITION.revealDuration ? "lock" : "ready",
    labels: { boot: "BOOT / RENDERER ONLINE", charge: "CORE CHARGE", detonation: "DETONATION", assembly: "ASSEMBLY / SAMPLING IDENTITY", lock: "LOCK / DOM HANDOFF", ready: "SYSTEM READY", enter: "ENTERING ENVIRONMENT" } as Record<string, string>,
  },
} as const;
const TIER_NAMES = ["LOW", "MID", "HIGH"] as const;

export function IntroExperience({ children, variant = "classic" }: { children: ReactNode; variant?: IntroVariant }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<{ fps?: HTMLSpanElement | null; stats?: HTMLSpanElement | null; clock?: HTMLSpanElement | null; meter?: HTMLSpanElement | null; meterBar?: HTMLSpanElement | null }>({});
  const finishRef = useRef<(focus?: boolean) => void>(() => {});
  const eligibleRef = useRef<boolean | null>(null);
  const [finished, setFinished] = useState(false);
  const config = VARIANTS[variant];
  const ignition = variant === "ignition";
  const total = config.enterAt + config.enterDuration;

  useEffect(() => {
    if (finished) return;
    const overlay = overlayRef.current;
    const content = contentRef.current;
    const canvas = canvasRef.current;
    const brandHost = brandRef.current;
    const html = document.documentElement;
    if (!overlay || !content || !canvas || !brandHost) return;
    if (eligibleRef.current === null) eligibleRef.current = Boolean(html.dataset.antheonIntro);
    if (!eligibleRef.current) return;
    document.dispatchEvent(new Event("antheon:intro-mounted"));

    let cancelled = false;
    let frame = 0;
    let scene: Scene | undefined;
    let brand: NavigationBrand | undefined;
    let sampleBrand: ((element: HTMLElement) => Promise<NavigationBrand>) | undefined;
    let resizeVersion = 0;
    let intervalCount = 0;
    let totalFrameMs = 0;
    let maxFrameMs = 0;
    const frameIntervals = new Float32Array(900);
    let heroReady = false;
    let exitStart = -1;
    let previousFrame = performance.now();
    let elapsed = 0;
    let hiddenAt = 0;
    let phase = "";
    let fpsAverage = 0;
    let hudFrame = 0;
    const pointer = { x: 0, y: 0 };
    const targetPointer = { x: 0, y: 0 };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || scrollY > 40 || (location.hash && location.hash !== "#top")) {
      delete html.dataset.antheonIntro;
      return;
    }
    const navBrand = content.querySelector<HTMLElement>(".motion-header .motion-brand");
    if (!navBrand) { delete html.dataset.antheonIntro; return; }
    let brandTarget = navBrand.getBoundingClientRect();
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const previousFocus = document.activeElement as HTMLElement | null;
    const hero = content.querySelector<HTMLImageElement>(".city-poster-aerial img");
    const start = performance.now();
    const query = new URLSearchParams(location.search);
    const preview = process.env.NODE_ENV === "development" && ["1", "replay"].includes(query.get("intro") || "");
    const stillValue = preview ? Number(query.get("at")) : NaN;
    const still = preview && query.has("at") && Number.isFinite(stillValue)
      ? Math.max(0, Math.min(config.enterAt + config.enterDuration - .001, stillValue)) : null;

    content.inert = true;
    content.dataset.entering = "true";
    // Include the reserved scrollbar gutter in the fullscreen canvas.
    overlay.style.width = `${innerWidth}px`;
    html.dataset.antheonIntro = "playing";
    overlay.setAttribute("aria-hidden", "false");
    overlay.focus({ preventScroll: true });
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* Private mode still plays safely. */ }

    const releasePage = () => {
      content.inert = false;
      delete content.dataset.entering;
      content.style.removeProperty("--entry-progress");
      content.style.removeProperty("--entry-ui");
      delete html.dataset.antheonIntro;
    };
    const finish = (focus = false) => {
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(frame);
      if (process.env.NODE_ENV === "development") {
        content.dataset.introDuration = ((performance.now() - start) / 1000).toFixed(2);
        if (intervalCount) {
          const ordered = Array.from(frameIntervals.subarray(0, Math.min(intervalCount, frameIntervals.length))).sort((a, b) => a - b);
          content.dataset.introFps = (intervalCount * 1000 / totalFrameMs).toFixed(1);
          content.dataset.introP95 = ordered[Math.floor((ordered.length - 1) * .95)].toFixed(1);
          content.dataset.introWorstFrame = maxFrameMs.toFixed(1);
        }
        if (brand && exitStart >= 0 && !focus) {
          const a = brandHost.getBoundingClientRect(), b = navBrand.getBoundingClientRect();
          content.dataset.introLogoError = Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.width-b.width),Math.abs(a.height-b.height)).toFixed(3);
        }
      }
      scene?.dispose();
      scene = undefined;
      brandHost.replaceChildren();
      releasePage();
      setFinished(true);
      if (focus) {
        content.querySelector<HTMLElement>("#main-content")?.focus({ preventScroll: true });
      } else if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      } else if (document.activeElement === overlay || document.activeElement === skipRef.current) {
        (document.activeElement as HTMLElement).blur();
      }
    };
    finishRef.current = finish;

    const ready = () => { heroReady = true; };
    const onHeroError = () => finish();
    if (!hero) ready();
    else if (hero.complete) {
      if (hero.naturalWidth) hero.decode().then(ready, ready);
      else onHeroError();
    }
    else {
      hero.addEventListener("load", ready, { once: true });
      hero.addEventListener("error", onHeroError, { once: true });
      hero.decode().then(ready, () => { if (hero.complete) { if (hero.naturalWidth) ready(); else onHeroError(); } });
    }

    const installBrand = (next: NavigationBrand) => {
      brand = next;
      brandHost.replaceChildren(next.clone);
      brandHost.style.width = `${next.width}px`;
      brandHost.style.height = `${next.height}px`;
      brandTarget = navBrand.getBoundingClientRect();
    };
    const positionBrand = (time: number, exit: number) => {
      if (!brand) return;
      const centerWidth = innerWidth < 700 ? innerWidth * .82 : Math.min(innerWidth * .64, 900);
      const initialScale = centerWidth / brand.width;
      const progress = ease(clamp((exit - .12) / .80));
      const scale = initialScale * Math.pow(1 / initialScale, progress);
      const startX = (innerWidth - centerWidth) / 2;
      const startY = innerHeight * .46 - brand.height * initialScale / 2;
      const x = startX + (brandTarget.left - startX) * progress;
      const y = startY + (brandTarget.top - startY) * progress - Math.sin(progress * Math.PI) * innerHeight * .025;
      brandHost.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
      brandHost.style.opacity = `${ease(clamp((time - config.revealAt) / config.revealDuration))}`;
    };
    const onPointer = (event: PointerEvent) => {
      if (!finePointer.matches || event.pointerType === "touch") return;
      targetPointer.x = (event.clientX / innerWidth - .5) * 2;
      targetPointer.y = (event.clientY / innerHeight - .5) * 2;
    };
    const onResize = () => {
      overlay.style.width = `${innerWidth}px`;
      brandTarget = navBrand.getBoundingClientRect();
      try { scene?.resize(); } catch { finish(); return; }
      const version = ++resizeVersion;
      if (sampleBrand) void sampleBrand(navBrand).then(next => {
        if (cancelled || version !== resizeVersion) return;
        installBrand(next);
        scene?.updateBrand(next);
      }).catch(() => finish());
    };
    const onMotionChange = () => { if (reduced.matches) finish(); };
    const onContextLost = (event: Event) => { event.preventDefault(); finish(); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); finish(true); }
      if (event.key === "Tab") {
        event.preventDefault();
        if (performance.now() - start >= 800) skipRef.current?.focus();
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = performance.now();
        cancelAnimationFrame(frame);
      } else if (!cancelled && scene) {
        // Returning after the opening's useful lifetime should go straight in.
        if (performance.now() - hiddenAt > 1500) finish();
        else { previousFrame = performance.now(); frame = requestAnimationFrame(tick); }
      }
    };
    const updateHud = (time: number, exit: number, frameMs: number) => {
      if (!ignition) return;
      if (frameMs > 0 && frameMs < 250) fpsAverage = fpsAverage ? fpsAverage * .9 + (1000 / frameMs) * .1 : 1000 / frameMs;
      const hud = hudRef.current;
      if (hud.clock) hud.clock.textContent = `T+${time.toFixed(3)}`;
      if (hudFrame++ % 5) return;
      const stats = scene?.stats?.();
      if (hud.fps) hud.fps.textContent = `${Math.round(fpsAverage)} FPS · ${(fpsAverage ? 1000 / fpsAverage : 0).toFixed(1)} MS`;
      if (hud.stats && stats) hud.stats.textContent = `${stats.particles.toLocaleString("en-GB")} PARTICLES · ${stats.drawCalls} DRAWS · ${TIER_NAMES[stats.tier]}`;
      const charge = ease(clamp((time - .45) / (IGNITION.detonate - .45)));
      let meter = "", fill = 0;
      if (exit > 0) { meter = "HANDOFF / NAVIGATION"; fill = exit; }
      else if (time < IGNITION.detonate) { meter = `CORE CHARGE ${Math.round(charge * 100).toString().padStart(3, "0")}%`; fill = charge; }
      else if (time < IGNITION.assemble) { meter = `SHOCK FRONT R ${(stats?.shockRadius ?? 0).toFixed(2)}H`; fill = (stats?.shockRadius ?? 0) / 1.25; }
      else if (time < IGNITION.lock) { meter = `${(stats?.segments ?? 0).toLocaleString("en-GB")} SEG · ${(stats?.samples ?? 0).toLocaleString("en-GB")} SAMPLES`; fill = clamp((time - IGNITION.assemble) / (IGNITION.lock - IGNITION.assemble)); }
      else { meter = "LOCK · IDENTITY RESOLVED"; fill = 1; }
      if (hud.meter) hud.meter.textContent = meter;
      if (hud.meterBar) hud.meterBar.style.transform = `scaleX(${fill.toFixed(3)})`;
    };
    const tick = (now: number) => {
      if (cancelled || !scene) return;
      const frameMs = Math.max(0, now - previousFrame);
      elapsed += Math.min(frameMs / 1000, .15);
      previousFrame = now;
      if (elapsed > .35 && still === null && frameMs > 0) {
        frameIntervals[intervalCount % frameIntervals.length] = frameMs;
        intervalCount++;
        totalFrameMs += frameMs;
        maxFrameMs = Math.max(maxFrameMs, frameMs);
      }
      const time = still ?? elapsed;
      if (time >= config.enterAt && exitStart < 0 && (heroReady || time >= config.holdLimit)) exitStart = time;
      const exit = still !== null ? clamp((time - config.enterAt) / config.enterDuration) : exitStart < 0 ? 0 : clamp((time - exitStart) / config.enterDuration);
      const introTime = ignition ? time : Math.min(time, config.enterAt);
      pointer.x += (targetPointer.x - pointer.x) * .055;
      pointer.y += (targetPointer.y - pointer.y) * .055;
      try { scene.render(introTime, exit, pointer); } catch { finish(); return; }
      // Ignition keeps its CSS boot up until the first WebGL frame has really been drawn.
      if (ignition && overlay.dataset.engine !== "ready") overlay.dataset.engine = "ready";
      positionBrand(time, exit);
      const nextPhase = config.phase(time, exit);
      if (nextPhase !== phase) {
        phase = nextPhase;
        overlay.dataset.phase = phase;
        if (statusRef.current) statusRef.current.textContent = config.labels[nextPhase];
      }
      overlay.dataset.time = time.toFixed(3);
      overlay.style.setProperty("--intro-ui", `${ease(clamp((time - .25) / .35)) * (1 - ease(clamp(exit * 2)))}`);
      overlay.style.setProperty("--intro-atmosphere", `${1 - ease(clamp((exit - .08) / .73))}`);
      overlay.style.setProperty("--intro-veil", `${ease(clamp(exit / .8))}`);
      overlay.style.setProperty("--intro-veil-opacity", `${Math.sin(clamp(exit / .8) * Math.PI) * .84}`);
      overlay.style.setProperty("--intro-scan", `${clamp(exit / .24)}`);
      overlay.style.setProperty("--intro-scan-opacity", `${exit > 0 ? 1 - ease(clamp((exit - .18) / .23)) : 0}`);
      content.style.setProperty("--entry-progress", `${ease(exit)}`);
      content.style.setProperty("--entry-ui", `${ease(clamp((exit - .25) / .65))}`);
      updateHud(time, exit, frameMs);
      if (time >= (ignition ? .5 : .8) && skipRef.current) { skipRef.current.dataset.visible = "true"; skipRef.current.tabIndex = 0; }
      if (exit >= 1 && still === null) { finish(); return; }
      frame = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    overlay.addEventListener("keydown", onKey);
    canvas.addEventListener("webglcontextlost", onContextLost);
    reduced.addEventListener("change", onMotionChange);
    let watchdog = window.setTimeout(() => { if (still === null) finish(); }, 7500);
    const skipTimer = window.setTimeout(() => {
      if (!cancelled && skipRef.current) {
        skipRef.current.dataset.visible = "true";
        skipRef.current.tabIndex = 0;
      }
    }, ignition ? 500 : 800);

    void (async () => {
      try {
        const [module, branding] = await Promise.all([ignition ? import("./ignition-scene") : import("./intro-scene"), import("./navigation-brand")]);
        sampleBrand = branding.sampleNavigationBrand;
        const source = await sampleBrand(navBrand);
        if (cancelled) return;
        installBrand(source);
        const colors = getComputedStyle(content.querySelector<HTMLElement>(".motion-home")!);
        const sceneOptions = {
          brand: source,
          compact: innerWidth < 700,
          palette: { ice: colors.getPropertyValue("--ice").trim() || "#b9cbff", blue: colors.getPropertyValue("--blue").trim() || "#4466ff", background: colors.backgroundColor || "#06070b" },
          labels: labelsRef.current ?? undefined,
        };
        const nextScene: Scene = await module.createIntroScene(canvas, sceneOptions);
        if (cancelled) { nextScene.dispose(); return; }
        scene = nextScene;
        // Ignition's boot is already on screen in CSS, so its WebGL clock starts at zero.
        elapsed = ignition ? 0 : Math.min((performance.now() - start) / 1000, .25);
        if (ignition) {
          // Measure the watchdog from a running engine, not from a slow download.
          clearTimeout(watchdog);
          watchdog = window.setTimeout(() => { if (still === null) finish(); }, (total + 2.5) * 1000);
        }
        previousFrame = performance.now();
        if (!ignition) overlay.dataset.engine = "ready";
        if (document.hidden) hiddenAt = performance.now();
        else frame = requestAnimationFrame(tick);
      } catch (error) {
        if (process.env.NODE_ENV === "development") console.error("Intro engine failed", error);
        finish();
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clearTimeout(watchdog);
      clearTimeout(skipTimer);
      scene?.dispose();
      brandHost.replaceChildren();
      releasePage();
      hero?.removeEventListener("load", ready);
      hero?.removeEventListener("error", onHeroError);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      overlay.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      reduced.removeEventListener("change", onMotionChange);
    };
  }, [finished, config, ignition, total]);

  return <>
    <div ref={contentRef} className="intro-content">{children}</div>
    {!finished && <div ref={overlayRef} className={`intro-overlay${ignition ? " intro-ignition" : ""}`} role="dialog" aria-modal="true" aria-label="Anthēon opening experience" aria-hidden="true" tabIndex={-1}>
      <div className="intro-atmosphere" aria-hidden="true" />
      {ignition
        ? <div className="ignition-boot" aria-hidden="true"><i /><span>INITIALISING RENDERER</span></div>
        : <div className="intro-seed" aria-hidden="true" />}
      <canvas ref={canvasRef} className="intro-canvas" aria-hidden="true" />
      {!ignition && <div className="intro-architectural-veil" aria-hidden="true" />}
      {ignition && <div ref={labelsRef} className="ignition-labels" aria-hidden="true" />}
      <div ref={brandRef} className="intro-brand-flight" aria-hidden="true" />
      {ignition
        ? <div className="ignition-hud" aria-hidden="true">
            <span className="ignition-hud-title">ANTHĒON <b>/</b> IGNITION SEQUENCE</span>
            <span className="ignition-hud-perf"><span ref={el => { hudRef.current.fps = el; }}>— FPS</span><span ref={el => { hudRef.current.stats = el; }}>WEBGL2 · LOADING</span></span>
            <span className="ignition-hud-phase"><span ref={el => { hudRef.current.clock = el; }}>T+0.000</span><span ref={statusRef}>BOOT / RENDERER ONLINE</span></span>
            <span className="ignition-hud-meter"><span ref={el => { hudRef.current.meter = el; }}>CORE CHARGE 000%</span><i><span ref={el => { hudRef.current.meterBar = el; }} /></i></span>
          </div>
        : <div className="intro-chrome" aria-hidden="true">
            <span className="intro-system">ANTHĒON <b>/</b> SYSTEM</span>
            <span className="intro-coordinates">X 051.48 <b>/</b> Y 000.48 <b>/</b> Z 001</span>
            <span className="intro-bottom-note"><i /> ENVIRONMENT 01</span>
            <span ref={statusRef} className="intro-status">SIGNAL / 001</span>
            <span className="intro-register intro-register-a">+<small>FORM / 01</small></span>
            <span className="intro-register intro-register-b">+<small>VECTOR FIELD</small></span>
          </div>}
      <div className="intro-scan" aria-hidden="true" />
      <button ref={skipRef} type="button" className="intro-skip" tabIndex={-1} onClick={() => finishRef.current(true)} aria-label="Skip intro">SKIP <span aria-hidden="true"><VectorIcon name="arrow-right" /></span></button>
    </div>}
  </>;
}

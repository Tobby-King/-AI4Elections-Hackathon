"use client";

import { useEffect, useRef } from "react";

/**
 * Pixel-brush reveal: a "blueprint" layer is shown; moving the pointer paints
 * square cells of a second, "verified" layer through it. Cells fade back over
 * about a second, leaving a ragged trailing smear. Voice level from the
 * microphone blooms cells outward from the centre (the orb).
 *
 * One canvas; both layers are pre-rendered offscreen, and each frame only the
 * lit cells are copied. Respects prefers-reduced-motion.
 */
/** The pointer paints the "verified" layer; `orbRef` marks where voice blooms from. */
export function PixelReveal({
  levelRef,
  className,
  orbRef,
}: {
  levelRef?: React.RefObject<number>;
  className?: string;
  orbRef?: React.RefObject<HTMLElement | null>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const CELL = 26; // CSS px
    let W = 0, H = 0, dpr = 1, cols = 0, rows = 0;
    let heat = new Float32Array(0);
    let jitter = new Float32Array(0);
    let base: HTMLCanvasElement | null = null;
    let top: HTMLCanvasElement | null = null;
    const pointer = { x: -1e4, y: -1e4, lx: -1e4, ly: -1e4, active: false, last: 0 };
    let raf = 0;
    let lastT = performance.now();


    function paintLayer(kind: "base" | "top"): HTMLCanvasElement {
      const c = document.createElement("canvas");
      c.width = Math.ceil(W * dpr);
      c.height = Math.ceil(H * dpr);
      const g = c.getContext("2d")!;
      g.scale(dpr, dpr);
      const cx = W / 2, cy = H / 2;
      const R = Math.min(W, H) * 0.3;
      // Colours come from the theme tokens (--hero-*) so light, dark and increased-contrast all match.
      const css = getComputedStyle(host!);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      if (kind === "base") {
        const bg = g.createLinearGradient(0, 0, W * 0.4, H);
        bg.addColorStop(0, v("--hero-base-1", "#2563EB"));
        bg.addColorStop(1, v("--hero-base-2", "#1E3A8A"));
        g.fillStyle = bg;
      } else {
        const bg = g.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(W, H) * 0.8);
        bg.addColorStop(0, v("--hero-reveal-1", "#EFF6FF"));
        bg.addColorStop(0.45, v("--hero-reveal-2", "#BFDBFE"));
        bg.addColorStop(1, v("--hero-reveal-3", "#60A5FA"));
        g.fillStyle = bg;
      }
      g.fillRect(0, 0, W, H);
      const ink = kind === "base" ? v("--hero-grid-ink", "255,255,255") : v("--hero-reveal-ink", "17,24,39");
      const strong = Number(v("--hero-grid-strength", "1"));
      for (let x = 0; x <= W; x += 32) {
        g.strokeStyle = `rgba(${ink},${(x % 128 === 0 ? 0.11 : 0.05) * strong})`;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke();
      }
      for (let y = 0; y <= H; y += 32) {
        g.strokeStyle = `rgba(${ink},${(y % 128 === 0 ? 0.11 : 0.05) * strong})`;
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke();
      }
      if (kind === "base") {
        // Soft vignette: the grid fades out toward the edges, leaving a lit stage in the middle.
        const vg = g.createRadialGradient(cx, H * 0.38, Math.min(W, H) * 0.18, cx, H * 0.45, Math.max(W, H) * 0.75);
        const edge = v("--hero-vignette", "rgba(5,7,13,0.9)");
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(1, edge);
        g.fillStyle = vg;
        g.fillRect(0, 0, W, H);
      }
      return c;
    }

    function resize() {
      const r = host!.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.ceil(W * dpr);
      canvas!.height = Math.ceil(H * dpr);
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      cols = Math.ceil(W / CELL);
      rows = Math.ceil(H / CELL);
      heat = new Float32Array(cols * rows);
      jitter = new Float32Array(cols * rows).map(() => Math.random());
      solid = getComputedStyle(host!).getPropertyValue("--hero-solid").trim() === "1";
      base = paintLayer("base");
      top = paintLayer("top");
      draw();
    }

    function stamp(px: number, py: number, radius: number, strength: number) {
      const r = radius / CELL;
      const c0 = Math.floor(px / CELL), r0 = Math.floor(py / CELL);
      const span = Math.ceil(r) + 1;
      for (let j = r0 - span; j <= r0 + span; j++) {
        if (j < 0 || j >= rows) continue;
        for (let i = c0 - span; i <= c0 + span; i++) {
          if (i < 0 || i >= cols) continue;
          const k = j * cols + i;
          const d = Math.hypot(i + 0.5 - px / CELL, j + 0.5 - py / CELL);
          // Ragged edge: each cell has its own threshold.
          const edge = r * (0.72 + jitter[k] * 0.5);
          if (d < edge) heat[k] = Math.max(heat[k], strength * (d < r * 0.6 ? 1 : 0.55 + jitter[k] * 0.45));
        }
      }
    }

    function ring(px: number, py: number, inner: number, outer: number, strength: number) {
      const c0 = Math.floor((px - outer) / CELL), c1 = Math.ceil((px + outer) / CELL);
      const r0 = Math.floor((py - outer) / CELL), r1 = Math.ceil((py + outer) / CELL);
      for (let j = Math.max(0, r0); j <= Math.min(rows - 1, r1); j++) {
        for (let i = Math.max(0, c0); i <= Math.min(cols - 1, c1); i++) {
          const k = j * cols + i;
          const d = Math.hypot((i + 0.5) * CELL - px, (j + 0.5) * CELL - py);
          const o = outer * (0.85 + jitter[k] * 0.3);
          if (d > inner && d < o) heat[k] = Math.max(heat[k], strength * (1 - ((d - inner) / (o - inner)) * 0.6));
        }
      }
    }

    let solid = false;
    function draw() {
      if (!base || !top) return;
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.drawImage(base, 0, 0);
      const s = CELL * dpr;
      for (let k = 0; k < heat.length; k++) {
        const h = heat[k];
        if (h <= 0.02) continue;
        // Quantised alpha keeps the crisp pixel look of the original.
        const a = solid ? (h > 0.3 ? 1 : 0) : h > 0.75 ? 1 : h > 0.5 ? 0.7 : h > 0.25 ? 0.4 : 0.18;
        if (a === 0) continue;
        const i = k % cols, j = (k / cols) | 0;
        ctx!.globalAlpha = a;
        ctx!.drawImage(top, i * s, j * s, s, s, i * s, j * s, s, s);
      }
      ctx!.globalAlpha = 1;
    }

    function frame(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;
      // Interpolate along fast pointer moves so the brush has no gaps.
      if (pointer.active) {
        const dist = Math.hypot(pointer.x - pointer.lx, pointer.y - pointer.ly);
        const steps = Math.max(1, Math.ceil(dist / (CELL * 0.8)));
        for (let n = 1; n <= steps; n++) {
          const f = n / steps;
          stamp(pointer.lx + (pointer.x - pointer.lx) * f, pointer.ly + (pointer.y - pointer.ly) * f, CELL * 3.6, 1);
        }
        pointer.lx = pointer.x;
        pointer.ly = pointer.y;
        if (t - pointer.last > 120) pointer.active = false;
      }
      // Voice: bloom from the centre with the microphone level.
      const lv = levelRef?.current ?? 0;
      if (lv > 0.04) {
        // Voice: a ring of pixels radiating from the orb's edge, leaving the orb itself clear.
        const el = orbRef?.current;
        let bx = W / 2, by = H / 2, orbR = Math.min(W, H) * 0.15;
        if (el) {
          const hr = host!.getBoundingClientRect(), r = el.getBoundingClientRect();
          bx = r.left - hr.left + r.width / 2;
          by = r.top - hr.top + r.height / 2;
          orbR = r.width / 2;
        }
        ring(bx, by, orbR * 1.02, orbR * (1.12 + lv * 0.75), Math.min(1, 0.35 + lv * 0.7));
      }
      // Fade, with per-cell variation for an organic trailing smear.
      for (let k = 0; k < heat.length; k++) if (heat[k] > 0) heat[k] = Math.max(0, heat[k] - dt * (0.75 + jitter[k] * 0.6));
      draw();
      raf = requestAnimationFrame(frame);
    }

    const onMove = (e: PointerEvent) => {
      const r = host!.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (!pointer.active && performance.now() - pointer.last > 200) { pointer.lx = x; pointer.ly = y; }
      pointer.x = x; pointer.y = y; pointer.active = true; pointer.last = performance.now();
    };

    // Listen on the hero container so the brush works over the orb and text too.
    const target = host.parentElement ?? host;
    const repaint = () => {
      solid = getComputedStyle(host!).getPropertyValue("--hero-solid").trim() === "1";
      base = paintLayer("base");
      top = paintLayer("top");
      draw();
    };
    const themeObs = new MutationObserver(repaint);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-contrast"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", repaint);
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    if (!reduce) {
      target.addEventListener("pointermove", onMove, { passive: true });
      target.addEventListener("pointerdown", onMove, { passive: true });
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      themeObs.disconnect();
      mq.removeEventListener("change", repaint);
      ro.disconnect();
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerdown", onMove);
    };
  }, [levelRef, orbRef]);

  return (
    <div ref={hostRef} className={className ?? "pixel-reveal"} aria-hidden>
      <canvas ref={canvasRef} />
    </div>
  );
}

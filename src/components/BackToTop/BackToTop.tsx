import React, { useEffect, useState, useRef, useCallback } from 'react';
import styles from './BackToTop.module.css';

interface SilkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  born: number;
  life: number;
  accent: boolean;
}

interface MiniWeb {
  x: number;
  y: number;
  radius: number;
  born: number;
  life: number;
}

/**
 * Draw a delicate miniature orb-weaver web burst at a zig-zag anchor corner
 */
function drawMiniWeb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number
) {
  const spokes = 7;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';

  // Radial anchor spokes
  ctx.strokeStyle = `rgba(223, 37, 49, ${(alpha * 0.42).toFixed(3)})`;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    ctx.stroke();
  }

  // Two catenary-sagging silk rings
  [0.42, 0.78].forEach((frac, rIdx) => {
    const r = radius * frac;
    ctx.strokeStyle =
      rIdx === 0
        ? `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(3)})`
        : `rgba(223, 37, 49, ${(alpha * 0.34).toFixed(3)})`;
    ctx.lineWidth = rIdx === 0 ? 0.65 : 0.75;
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
      const a1 = (i * Math.PI * 2) / spokes;
      const a2 = ((i + 1) * Math.PI * 2) / spokes;
      const midA = (a1 + a2) / 2;
      const x1 = Math.cos(a1) * r;
      const y1 = Math.sin(a1) * r;
      const x2 = Math.cos(a2) * r;
      const y2 = Math.sin(a2) * r;
      const cx = Math.cos(midA) * r * 0.82;
      const cy = Math.sin(midA) * r * 0.82;
      if (i === 0) ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
    }
    ctx.closePath();
    ctx.stroke();
  });

  ctx.restore();
}

/**
 * Draw a crisp, animated crimson spider rotated along its crawl heading
 */
function drawCrawlingSpider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  timeSec: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Subtle ambient shadow/glow
  ctx.shadowColor = 'rgba(223, 37, 49, 0.7)';
  ctx.shadowBlur = 10;

  // Animated 8 jointed legs (alternating tripod scuttle gait)
  ctx.strokeStyle = '#df2531';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const legs: [number, number, number, number, number, number, number][] = [
    // [side, sx, sy, kx, ky, fx, fy]
    [-1, -2.5, -2.5, -9, -7, -11, -15],
    [1, 2.5, -2.5, 9, -7, 11, -15],
    [-1, -3, -0.5, -12, -2.5, -16, -8],
    [1, 3, -0.5, 12, -2.5, 16, -8],
    [-1, -3, 1.5, -12, 4.5, -16, 11],
    [1, 3, 1.5, 12, 4.5, 16, 11],
    [-1, -2.2, 3, -9, 10, -10, 18],
    [1, 2.2, 3, 9, 10, 10, 18],
  ];

  legs.forEach(([side, sx, sy, kx, ky, fx, fy], idx) => {
    const phase = idx % 2 === 0 ? 0 : Math.PI;
    const stride = Math.sin(timeSec * 36 + phase + side * 0.6) * 3.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(kx, ky + stride * 0.45);
    ctx.lineTo(fx, fy + stride);
    ctx.stroke();
  });

  // Cephalothorax
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#df2531';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -1.5, 4.2, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Abdomen
  ctx.fillStyle = '#df2531';
  ctx.beginPath();
  ctx.ellipse(0, 7.5, 5.4, 7.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny crimson highlight
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-1.4, 5.5, 1.5, 2.4, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Arachnid Back to Top Component
 * - Circular obsidian badge with crimson border and spider silhouette
 * - On click: smoothly scrolls to top while the spider sprints zig-zag
 *   across the viewport, weaving glowing silk trails and mini webs at
 *   every corner turn that naturally fade away after ~1.5-2 seconds.
 */
export const BackToTop: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [isCrawling, setIsCrawling] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsVisible(window.scrollY > 400);
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startCrawlAnimation = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setIsCrawling(false);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsCrawling(false);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Dynamic zig-zag waypoints across the full viewport from bottom-right button to top
    const startX = vw - 52;
    const startY = vh - 52;
    const waypoints = [
      { x: startX, y: startY },
      { x: vw * 0.22, y: vh * 0.78 },
      { x: vw * 0.82, y: vh * 0.56 },
      { x: vw * 0.16, y: vh * 0.36 },
      { x: vw * 0.76, y: vh * 0.16 },
      { x: vw * 0.42, y: -36 },
    ];

    const crawlDuration = 1500;
    const silkLife = 1650;
    const webLife = 1850;

    const segments: SilkSegment[] = [];
    const miniWebs: MiniWeb[] = [];
    const visitedCorners = new Set<number>();

    let prevX = startX;
    let prevY = startY;
    let heading = -Math.PI / 2;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / crawlDuration);
      ctx.clearRect(0, 0, vw, vh);

      const totalSegs = waypoints.length - 1;
      const scaled = progress * totalSegs;
      const segIdx = Math.min(totalSegs - 1, Math.floor(scaled));
      const localT = scaled - segIdx;
      const easedT = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;

      const a = waypoints[segIdx];
      const b = waypoints[segIdx + 1];
      const curX = a.x + (b.x - a.x) * easedT;
      const curY = a.y + (b.y - a.y) * easedT;

      if (progress < 1) {
        const dist = Math.hypot(curX - prevX, curY - prevY);
        if (dist > 2) {
          heading = Math.atan2(curY - prevY, curX - prevX) + Math.PI / 2;
          segments.push({
            x1: prevX,
            y1: prevY,
            x2: curX,
            y2: curY,
            born: now,
            life: silkLife,
            accent: segments.length % 3 === 0,
          });
          prevX = curX;
          prevY = curY;
        }

        if (segIdx > 0 && !visitedCorners.has(segIdx)) {
          visitedCorners.add(segIdx);
          miniWebs.push({
            x: a.x,
            y: a.y,
            radius: 28 + Math.random() * 18,
            born: now,
            life: webLife,
          });
        }
      }

      let anyAlive = progress < 1;
      ctx.lineCap = 'round';
      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        const age = now - s.born;
        if (age >= s.life) continue;
        anyAlive = true;
        const alpha = Math.pow(1 - age / s.life, 1.35);

        ctx.strokeStyle = s.accent
          ? `rgba(223, 37, 49, ${(alpha * 0.78).toFixed(3)})`
          : `rgba(240, 240, 245, ${(alpha * 0.55).toFixed(3)})`;
        ctx.lineWidth = s.accent ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      }

      for (let i = 0; i < miniWebs.length; i++) {
        const w = miniWebs[i];
        const age = now - w.born;
        if (age >= w.life) continue;
        anyAlive = true;
        const alpha = Math.pow(1 - age / w.life, 1.2);
        drawMiniWeb(ctx, w.x, w.y, w.radius, alpha);
      }

      if (progress < 1) {
        drawCrawlingSpider(ctx, curX, curY, heading, elapsed / 1000);
      }

      if (anyAlive) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, vw, vh);
        rafRef.current = null;
        setIsCrawling(false);
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    if (isCrawling) {
      startCrawlAnimation();
    }
  }, [isCrawling, startCrawlAnimation]);

  const handleAscent = useCallback(() => {
    if (isCrawling) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lenis = (window as any).lenis;
    if (lenis?.scrollTo) {
      lenis.scrollTo(0, { duration: 1.6 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (prefersReducedMotion) return;
    setIsCrawling(true);
  }, [isCrawling]);

  return (
    <>
      {isCrawling && (
        <canvas
          ref={canvasRef}
          className={styles.crawlCanvas}
          aria-hidden="true"
        />
      )}

      <div className={styles.container}>
        <button
          type="button"
          onClick={handleAscent}
          className={`${styles.backToTop} ${isVisible && !isCrawling ? styles.visible : ''}`}
          aria-label="Weave back to apex"
          title="Weave back to top"
        >
          <span className={styles.badgeTooltip} aria-hidden="true">
            Top
          </span>

          <svg
            viewBox="0 0 32 32"
            className={styles.spiderSvg}
            fill="currentColor"
            aria-hidden="true"
          >
            <ellipse cx="16" cy="12" rx="2.3" ry="2.8" />
            <path d="M 16 14.6 C 19.4 14.6, 21.2 18.0, 20.4 21.8 C 19.7 25.0, 17.6 26.8, 16 27.2 C 14.4 26.8, 12.3 25.0, 11.6 21.8 C 10.8 18.0, 12.6 14.6, 16 14.6 Z" />
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth="1.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M 14.4 10.6 L 9.4 7.4 L 10.8 2.8" />
              <path d="M 17.6 10.6 L 22.6 7.4 L 21.2 2.8" />
              <path d="M 14.0 11.6 L 7.4 10.2 L 4.4 6.2" />
              <path d="M 18.0 11.6 L 24.6 10.2 L 27.6 6.2" />
              <path d="M 14.0 12.6 L 7.2 14.8 L 4.4 19.4" />
              <path d="M 18.0 12.6 L 24.8 14.8 L 27.6 19.4" />
              <path d="M 14.5 13.4 L 9.4 19.4 L 10.8 27.2" />
              <path d="M 17.5 13.4 L 22.6 19.4 L 21.2 27.2" />
            </g>
          </svg>
        </button>
      </div>
    </>
  );
};

export default BackToTop;

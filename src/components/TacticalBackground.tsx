import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { subscribeRaf } from '../lib/rafLoop';

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface TacticalShape {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  kind: 0 | 1 | 2;
  alpha: number;
}

/**
 * Subtle, delta-time driven canvas background with drifting grid,
 * breathing/mouse-reactive orange glow, embers, angular tactical shapes,
 * scroll parallax, automatic frame-drop throttling, and visibility pause.
 */
export function TacticalBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { pathname } = useLocation();
  const isHudPage = pathname.startsWith('/live') || pathname.startsWith('/teams') || pathname.startsWith('/players');
  const isCalm = pathname.startsWith('/admin');
  const calmRef = useRef(isCalm);
  calmRef.current = isCalm;

  useEffect(() => {
    if (isHudPage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const animate = !reducedMotion && !isCoarse;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    // Pre-render the radial glow once to an offscreen sprite to avoid per-frame gradient allocation
    const glowSprite = document.createElement('canvas');
    glowSprite.width = 256;
    glowSprite.height = 256;
    const gctx = glowSprite.getContext('2d');
    if (gctx) {
      const grad = gctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, 'rgba(242, 131, 22, 0.095)');
      grad.addColorStop(0.45, 'rgba(225, 95, 3, 0.055)');
      grad.addColorStop(1, 'rgba(20, 17, 15, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 256, 256);
    }

    const maxEmbers = 8;
    const embers: Ember[] = Array.from({ length: maxEmbers }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 14,
      vy: -(12 + Math.random() * 22),
      size: 1.2 + Math.random() * 1.8,
      alpha: 0.2 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const shapes: TacticalShape[] = Array.from({ length: 4 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 8,
      vy: -(4 + Math.random() * 8),
      size: 14 + Math.random() * 18,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      kind: (i % 3) as 0 | 1 | 2,
      alpha: 0.06 + Math.random() * 0.07,
    }));

    let mouseX = width * 0.5;
    let mouseY = height * 0.28;
    let targetMouseX = mouseX;
    let targetMouseY = mouseY;
    let scrollY = window.scrollY;
    let gridOffset = 0;
    let elapsed = 0;

    // Auto-throttle state if frames drop
    let activeEmberCount = maxEmbers;
    let frameTimeAvg = 8;
    let slowFrames = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetMouseX = e.clientX;
      targetMouseY = e.clientY;
    };
    const onScroll = () => {
      scrollY = window.scrollY;
    };

    window.addEventListener('resize', resize, { passive: true });
    if (animate) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    const drawFrame = (dt: number) => {
      const calm = calmRef.current;
      const intensity = calm ? 0.38 : 1;
      const speedScale = calm ? 0.5 : 1;

      elapsed += dt * speedScale;
      gridOffset = (gridOffset + dt * 10 * speedScale) % 46;

      // Smooth mouse follow
      const lerp = 1 - Math.exp(-3.5 * dt);
      mouseX += (targetMouseX - mouseX) * lerp;
      mouseY += (targetMouseY - mouseY) * lerp;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 1. Soft breathing orange glow from cached sprite
      const breath = 0.85 + 0.15 * Math.sin(elapsed * 1.15);
      const glowX = width * 0.5 + (mouseX - width * 0.5) * 0.28;
      const glowY = Math.max(80, height * 0.18 + (mouseY - height * 0.28) * 0.22 - scrollY * 0.05);
      const glowR = Math.max(width, height) * 0.55;

      ctx.globalAlpha = breath * intensity;
      ctx.drawImage(glowSprite, glowX - glowR, glowY - glowR, glowR * 2, glowR * 2);
      ctx.globalAlpha = 1;

      // 2. Slowly drifting tactical grid with light scroll parallax
      const gridStep = 46;
      const parallaxY = (scrollY * 0.14) % gridStep;
      const ox = gridOffset;
      const oy = (gridOffset * 0.6 - parallaxY + gridStep) % gridStep;

      ctx.strokeStyle = `rgba(215, 215, 215, ${(0.042 * intensity).toFixed(4)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = ox; x < width; x += gridStep) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = oy; y < height; y += gridStep) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // 3. Thin angular tactical shapes
      const shapeCount = calm ? Math.min(2, shapes.length) : shapes.length;
      const orangeStroke = `rgba(225, 95, 3, ${(0.095 * intensity).toFixed(4)})`;
      const silverStroke = `rgba(215, 215, 215, ${(0.08 * intensity).toFixed(4)})`;
      for (let i = 0; i < shapeCount; i += 1) {
        const s = shapes[i];
        if (!reducedMotion) {
          s.x += s.vx * dt * speedScale;
          s.y += s.vy * dt * speedScale;
          s.rot += s.vRot * dt * speedScale;
          if (s.y < -40) { s.y = height + 40; s.x = Math.random() * width; }
          if (s.x < -40) s.x = width + 40;
          if (s.x > width + 40) s.x = -40;
        }
        const drawY = ((s.y - scrollY * 0.08) % (height + 80) + (height + 80)) % (height + 80) - 40;
        ctx.setTransform(1, 0, 0, 1, s.x, drawY);
        ctx.rotate(s.rot);
        ctx.strokeStyle = i % 2 === 0 ? orangeStroke : silverStroke;
        ctx.globalAlpha = s.alpha * 10;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const r = s.size;
        if (s.kind === 0) {
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.72, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.72, 0);
          ctx.closePath();
        } else if (s.kind === 1) {
          ctx.moveTo(-r * 0.7, r * 0.4);
          ctx.lineTo(0, -r * 0.5);
          ctx.lineTo(r * 0.7, r * 0.4);
        } else {
          ctx.moveTo(-r * 0.5, -r * 0.5);
          ctx.lineTo(r * 0.5, -r * 0.5);
          ctx.lineTo(r * 0.5, r * 0.5);
        }
        ctx.stroke();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // 4. Floating ember particles (single fillStyle, no per-particle string alloc)
      const emberLimit = calm ? Math.min(4, activeEmberCount) : activeEmberCount;
      ctx.fillStyle = '#F28316';
      for (let i = 0; i < emberLimit; i += 1) {
        const e = embers[i];
        if (!reducedMotion) {
          e.x += (e.vx + Math.sin(elapsed * 1.4 + e.phase) * 6) * dt * speedScale;
          e.y += e.vy * dt * speedScale;
          if (e.y < -12) {
            e.y = height + 12;
            e.x = Math.random() * width;
          }
          if (e.x < -12) e.x = width + 12;
          if (e.x > width + 12) e.x = -12;
        }
        const drawY = ((e.y - scrollY * 0.12) % (height + 24) + (height + 24)) % (height + 24) - 12;
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 2.5 + e.phase);
        ctx.globalAlpha = e.alpha * pulse * intensity;
        ctx.fillRect(e.x, drawY, e.size, e.size);
      }
      ctx.globalAlpha = 1;
    };

    if (!animate) {
      drawFrame(0);
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    let drawAccumulator = 0;
    const unsubscribe = subscribeRaf((_now, dt, rawDt) => {
      drawAccumulator += dt;
      if (drawAccumulator < 1 / 30) return;
      const frameDt = Math.min(drawAccumulator, 0.05);
      drawAccumulator = 0;

      frameTimeAvg = frameTimeAvg * 0.9 + rawDt * 0.1;
      if (frameTimeAvg > 12.5 && activeEmberCount > 4) {
        slowFrames += 1;
        if (slowFrames > 20) {
          activeEmberCount = Math.max(4, Math.floor(activeEmberCount * 0.65));
          slowFrames = 0;
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 1);
      }

      drawFrame(frameDt);
    });

    return () => {
      unsubscribe();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isHudPage]);

  if (isHudPage) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 block"
    />
  );
}

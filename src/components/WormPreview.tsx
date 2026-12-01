import { useEffect, useRef } from 'react';
import { drawWormSkinPreview } from '../game/renderer';

interface WormPreviewProps {
  skinId: string;
}

export function WormPreview({ skinId }: WormPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 260;
      const cssH = canvas.clientHeight || 68;
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      drawWormSkinPreview(ctx, skinId, cssW, cssH, (now - start) / 1000);
      ctx.restore();
      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [skinId]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[68px] rounded-lg border border-slate-700/70 block"
      aria-label="Pratinjau skin cacing"
    />
  );
}

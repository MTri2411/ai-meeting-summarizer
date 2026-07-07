import { useEffect, useRef } from 'react';
import { cn } from '../../lib/utils';

/**
 * Gợn sóng âm thanh thời gian thực từ AnalyserNode.
 * Vẽ các thanh đối xứng từ giữa canvas, biên độ theo mức âm lượng.
 */
export function AudioWaveform({
  analyser,
  className,
  barCount = 48,
  color = '#f43f5e',
}: {
  analyser?: AnalyserNode;
  className?: string;
  barCount?: number;
  color?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const draw = () => {
      raf = requestAnimationFrame(draw);

      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth || 1;
      const cssH = canvas.clientHeight || 1;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const gap = 3;
      const barW = Math.max(2, (cssW - gap * (barCount - 1)) / barCount);
      const mid = cssH / 2;

      for (let i = 0; i < barCount; i++) {
        let amp: number;
        if (analyser && data) {
          analyser.getByteFrequencyData(data);
          // Lấy mẫu theo dải tần, ưu tiên phần thấp/trung (giọng nói).
          const idx = Math.floor((i / barCount) * (data.length * 0.7));
          amp = data[idx] / 255;
        } else {
          amp = 0;
        }
        // Thêm chút biên độ nền để luôn thấy chuyển động nhẹ khi im lặng.
        const h = Math.max(barW, amp * (cssH - 6) + 2);
        const x = i * (barW + gap);
        const y = mid - h / 2;
        const radius = barW / 2;
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.35 + amp * 0.65;
        roundRect(ctx, x, y, barW, h, radius);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser, barCount, color]);

  return <canvas ref={canvasRef} className={cn('h-full w-full', className)} />;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

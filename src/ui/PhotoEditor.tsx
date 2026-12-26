import React, { useEffect, useRef, useState } from 'react';
import { Button, Sheet, useT } from './shared';

const SIZE = 192;

/** Crops a photo to a square. Small on purpose: everyone in an online room downloads it. */
export function PhotoEditor({ onSave, onClose }: { onSave: (dataUrl: string) => void; onClose: () => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [error, setError] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.fillStyle = '#efe2c8';
    g.fillRect(0, 0, SIZE, SIZE);
    if (!img) return;
    const s = Math.max(SIZE / img.width, SIZE / img.height) * zoom;
    g.drawImage(img, SIZE / 2 - (img.width * s) / 2 + pan.x, SIZE / 2 - (img.height * s) / 2 + pan.y, img.width * s, img.height * s);
  }, [img, zoom, pan]);

  const load = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => { setImg(next); setZoom(1); setPan({ x: 0, y: 0 }); setError(false); URL.revokeObjectURL(url); };
    next.onerror = () => { setError(true); URL.revokeObjectURL(url); };
    next.src = url;
  };

  return (
    <Sheet title={t('photoTitle')} onClose={onClose}>
      <canvas
        ref={canvas} width={SIZE} height={SIZE} className="crop"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; }}
        onPointerMove={(e) => drag.current && setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
        onPointerUp={() => (drag.current = null)}
      />
      {error && <p className="tip bad">{t('err_GENERIC')}</p>}
      <p className="hint">{t('photoHint')}</p>
      <label className="slider"><span>{t('photoZoom')}</span><input type="range" min={1} max={3} step={0.05} value={zoom} disabled={!img} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      <div className="row">
        <label className="btn plain">{t('photoPick')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => load(e.target.files?.[0])} /></label>
        <Button look="jade" big disabled={!img} onClick={() => onSave(canvas.current!.toDataURL('image/jpeg', 0.85))}>{t('photoSave')}</Button>
      </div>
    </Sheet>
  );
}

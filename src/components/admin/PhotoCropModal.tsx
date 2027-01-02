import { useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from '../common';

const VIEW_W = 240;
const VIEW_H = 320;
const OUT_W = 360;
const OUT_H = 480;

interface PhotoCropModalProps {
  open: boolean;
  imageSrc: string | null;
  playerName?: string;
  onClose: () => void;
  onApply: (croppedDataUrl: string) => void;
}

export function PhotoCropModal({
  open,
  imageSrc,
  playerName,
  onClose,
  onApply,
}: PhotoCropModalProps) {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [corsBlocked, setCorsBlocked] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const baseScale = natural ? Math.max(VIEW_W / natural.w, VIEW_H / natural.h) : 1;
  const renderedW = natural ? natural.w * baseScale * zoom : VIEW_W;
  const renderedH = natural ? natural.h * baseScale * zoom : VIEW_H;
  const maxOffsetX = Math.max(0, (renderedW - VIEW_W) / 2);
  const maxOffsetY = Math.max(0, (renderedH - VIEW_H) / 2);

  const clampOffset = (x: number, y: number, mx: number, my: number) => ({
    x: Math.max(-mx, Math.min(mx, x)),
    y: Math.max(-my, Math.min(my, y)),
  });

  useEffect(() => {
    if (!open || !imageSrc) return;
    setNatural(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setCorsBlocked(false);
    setLoadError(null);

    let cancelled = false;
    const isDataUrl = imageSrc.startsWith('data:');

    const loadImage = (withCors: boolean) => {
      const img = new Image();
      if (withCors && !isDataUrl) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (cancelled) return;
        imgRef.current = img;
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        setNatural({ w, h });
        setCorsBlocked(!withCors && !isDataUrl);

        // Bias slightly toward the top so player heads are framed cleanly by default
        const bScale = Math.max(VIEW_W / w, VIEW_H / h);
        const rH = h * bScale;
        const my = Math.max(0, (rH - VIEW_H) / 2);
        setOffset({ x: 0, y: my * 0.55 });
      };
      img.onerror = () => {
        if (cancelled) return;
        if (withCors && !isDataUrl) {
          loadImage(false);
        } else {
          setLoadError('Could not load this image for cropping.');
        }
      };
      img.src = imageSrc;
    };

    loadImage(true);
    return () => {
      cancelled = true;
    };
  }, [open, imageSrc]);

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    if (!natural) return;
    const nextW = natural.w * baseScale * clampedZoom;
    const nextH = natural.h * baseScale * clampedZoom;
    const nextMx = Math.max(0, (nextW - VIEW_W) / 2);
    const nextMy = Math.max(0, (nextH - VIEW_H) / 2);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextMx, nextMy));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!natural) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy, maxOffsetX, maxOffsetY));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !natural) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUT_W;
      canvas.height = OUT_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const ratio = OUT_W / VIEW_W;
      const drawW = renderedW * ratio;
      const drawH = renderedH * ratio;
      const drawX = (OUT_W - drawW) / 2 + offset.x * ratio;
      const drawY = (OUT_H - drawH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      const dataUrl = canvas.toDataURL('image/webp', 0.86);
      onApply(dataUrl);
    } catch {
      setCorsBlocked(true);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Crop & Adjust Photo"
      subtitle={playerName ? `Framing card portrait for ${playerName}` : 'Drag to reposition and zoom to fit the player card'}
      size="md"
    >
      <div className="flex flex-col items-center gap-4">
        <div
          className="relative overflow-hidden rounded-lg border border-[#F28316]/50 bg-[#14110F] select-none touch-none"
          style={{
            width: VIEW_W,
            height: VIEW_H,
            cursor: dragging ? 'grabbing' : 'grab',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {imageSrc && natural && !loadError && (
            <img
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              className="pointer-events-none max-w-none select-none"
              style={{
                position: 'absolute',
                left: VIEW_W / 2 + offset.x,
                top: VIEW_H / 2 + offset.y,
                width: renderedW,
                height: renderedH,
                transform: 'translate(-50%, -50%)',
              }}
            />
          )}

          {/* Card fade preview on left edge matching .tradingPortraitImg */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#1E1A18]/85 to-transparent"
          />

          {/* Subtle rule-of-thirds guides */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div className="absolute inset-x-0 top-1/3 h-px bg-[#D7D7D7]/15" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-[#D7D7D7]/15" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-[#D7D7D7]/15" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-[#D7D7D7]/15" />
          </div>

          <div className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-[#14110F]/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#D7D7D7]/80">
            <Move size={11} className="text-[#F28316]" /> Drag
          </div>
        </div>

        {loadError && (
          <div className="w-full rounded-xl border border-[#ff4655]/40 bg-[#ff4655]/10 px-3 py-2 text-xs text-[#ff8a93]">
            {loadError}
          </div>
        )}

        {corsBlocked && (
          <div className="w-full rounded-xl border border-[#F28316]/40 bg-[#F28316]/10 px-3 py-2 text-xs text-[#FFD29D]">
            This external image URL blocks browser cropping (CORS). Please upload the image file directly with <strong>Upload Image</strong> to crop and adjust it.
          </div>
        )}

        {/* Zoom + Quick alignment controls */}
        <div className="w-full space-y-3 rounded-xl border border-[#D7D7D7]/10 bg-[#26211F]/55 p-3">
          <div className="flex items-center gap-3">
            <ZoomOut size={15} className="shrink-0 text-[#D7D7D7]/60" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Zoom photo"
              className="w-full accent-[#F28316]"
            />
            <ZoomIn size={15} className="shrink-0 text-[#D7D7D7]/60" />
            <span className="w-11 shrink-0 text-right font-mono text-xs text-[#D7D7D7]/80">
              {zoom.toFixed(2)}x
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn-ghost !min-h-8 !px-2.5 !text-[10px]"
                onClick={() => setOffset({ x: 0, y: maxOffsetY })}
              >
                Top
              </button>
              <button
                type="button"
                className="btn-ghost !min-h-8 !px-2.5 !text-[10px]"
                onClick={() => setOffset({ x: 0, y: 0 })}
              >
                Center
              </button>
              <button
                type="button"
                className="btn-ghost !min-h-8 !px-2.5 !text-[10px]"
                onClick={() => {
                  setZoom(1);
                  if (natural) {
                    const bScale = Math.max(VIEW_W / natural.w, VIEW_H / natural.h);
                    const my = Math.max(0, (natural.h * bScale - VIEW_H) / 2);
                    setOffset({ x: 0, y: my * 0.55 });
                  } else {
                    setOffset({ x: 0, y: 0 });
                  }
                }}
              >
                <RotateCcw size={12} /> Reset
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button type="button" className="btn-ghost !min-h-9 !px-3 !text-[11px]" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                disabled={!natural || corsBlocked || Boolean(loadError)}
                className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
                onClick={handleApply}
              >
                <Check size={14} /> Apply Crop
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

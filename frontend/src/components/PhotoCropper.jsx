import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crop, Check, Maximize2, X } from 'lucide-react';

/**
 * PhotoCropper - lets the farmer frame just the leaf (or insect) before analysis.
 *
 * The models were trained on close-ups of a single leaf / insect, so cropping a field photo
 * down to the affected leaf noticeably improves results. Works with mouse and touch
 * (pointer events): drag the square to move it, use the slider to resize it.
 * The result is also downscaled (max 1600 px) so uploads are fast on slow networks.
 */
const MAX_OUTPUT_SIDE = 1600;
const MIN_FRACTION = 0.2;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image')); };
    img.src = url;
  });
}

function toJpegFile(canvas, name) {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(new File([blob], name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })),
      'image/jpeg',
      0.9,
    );
  });
}

/** Draws the chosen region (in image pixels) to a canvas no larger than MAX_OUTPUT_SIDE. */
async function renderRegion(img, sx, sy, sw, sh, name) {
  const scale = Math.min(1, MAX_OUTPUT_SIDE / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return toJpegFile(canvas, name);
}

export default function PhotoCropper({ file, hint = 'leaf', onDone, onCancel }) {
  const [state, setState] = useState(null); // { img, url }
  const [error, setError] = useState('');
  // Crop square in fractions of the displayed image: centre (cx, cy) and size relative to the short side.
  const [box, setBox] = useState({ cx: 0.5, cy: 0.5, size: 0.8 });
  const [busy, setBusy] = useState(false);
  const stageRef = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    let alive = true;
    let url;
    loadImage(file)
      .then((s) => { url = s.url; if (alive) setState(s); else URL.revokeObjectURL(s.url); })
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [file]);

  const dims = state ? { w: state.img.naturalWidth, h: state.img.naturalHeight } : null;
  const shortSide = dims ? Math.min(dims.w, dims.h) : 1;
  // Box side in fractions of width / height.
  const fw = dims ? (box.size * shortSide) / dims.w : 0.8;
  const fh = dims ? (box.size * shortSide) / dims.h : 0.8;

  const clampBox = useCallback((b) => {
    if (!dims) return b;
    const w = (b.size * shortSide) / dims.w;
    const h = (b.size * shortSide) / dims.h;
    return {
      size: b.size,
      cx: Math.min(1 - w / 2, Math.max(w / 2, b.cx)),
      cy: Math.min(1 - h / 2, Math.max(h / 2, b.cy)),
    };
  }, [dims, shortSide]);

  const onPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: box };
  };
  const onPointerMove = (e) => {
    if (!drag.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const dx = (e.clientX - drag.current.x) / rect.width;
    const dy = (e.clientY - drag.current.y) / rect.height;
    setBox(clampBox({ ...drag.current.start, cx: drag.current.start.cx + dx, cy: drag.current.start.cy + dy }));
  };
  const onPointerUp = () => { drag.current = null; };

  const useCrop = async () => {
    if (!state) return;
    setBusy(true);
    const side = box.size * shortSide;
    const sx = Math.round(box.cx * dims.w - side / 2);
    const sy = Math.round(box.cy * dims.h - side / 2);
    onDone(await renderRegion(state.img, sx, sy, Math.round(side), Math.round(side), file.name));
  };

  const useWhole = async () => {
    if (!state) return;
    setBusy(true);
    onDone(await renderRegion(state.img, 0, 0, dims.w, dims.h, file.name));
  };

  const label = hint === 'insect' ? 'insect' : hint === 'leaf or insect' ? 'leaf or insect' : 'affected leaf';

  return (
    <div className="p-4 surface space-y-3 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Crop className="w-4 h-4 text-forest-700 dark:text-forest-300" />
            Frame the {label}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Drag the square over one {label} and resize it so it fills most of the square. A close crop gives a more reliable result.
          </p>
        </div>
        <button type="button" onClick={onCancel} className="p-1 text-slate-400 hover:text-rose-600 rounded" title="Cancel">
          <X className="w-4 h-4" />
        </button>
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {state && (
        <>
          <div className="flex justify-center bg-slate-950 rounded-xl overflow-hidden">
            <div ref={stageRef} className="relative overflow-hidden select-none touch-none" style={{ maxWidth: '100%' }}>
              <img src={state.url} alt="Photo to crop" className="block max-h-[60vh] w-auto max-w-full" draggable={false} />
              <div
                className="absolute border-2 border-white rounded-md cursor-move"
                style={{
                  left: `${(box.cx - fw / 2) * 100}%`,
                  top: `${(box.cy - fh / 2) * 100}%`,
                  width: `${fw * 100}%`,
                  height: `${fh * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-white/25" />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="shrink-0">Size</span>
            <input
              type="range"
              min={MIN_FRACTION}
              max={1}
              step={0.01}
              value={box.size}
              onChange={(e) => setBox(clampBox({ ...box, size: Number(e.target.value) }))}
              className="w-full accent-forest-600"
              aria-label="Crop size"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={busy} onClick={useWhole} className="btn-secondary">
              <Maximize2 className="w-4 h-4" />
              <span>Use whole photo</span>
            </button>
            <button type="button" disabled={busy} onClick={useCrop} className="btn-primary">
              <Check className="w-4 h-4" />
              <span>{busy ? 'Preparing…' : 'Use this crop'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

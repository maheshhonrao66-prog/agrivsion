import React from 'react';

/**
 * Enterprise Computer Vision Bounding Box & Semantic Localization Overlay
 * Maps normalized [0, 1000] detection coordinates [ymin, xmin, ymax, xmax]
 * directly onto rendered image boundaries with pest/weed differentiated color badges.
 */
export default function BoundingBoxOverlay({ imageUrl, detections = [], boxes, className = '' }) {
  const items = (boxes && boxes.length > 0) ? boxes : (detections || []);

  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-2 ${className}`}>
      {imageUrl ? (
        <div className="relative inline-block max-w-full">
          <img
            src={imageUrl}
            alt="Crop Vision Diagnostic Specimen"
            className="block max-h-[460px] w-auto max-w-full object-contain mx-auto rounded-lg shadow-sm"
          />

          {/* Coordinate-locked overlay aligned with rendered image */}
          <div className="absolute inset-0 pointer-events-none">
            {items.map((det, idx) => {
              // [ymin, xmin, ymax, xmax] normalized to 1000
              const box = det.bounding_box || det.box_2d;
              if (!box || !Array.isArray(box) || box.length !== 4) return null;

              const top = Math.max(0, Math.min(100, (box[0] / 1000) * 100));
              const left = Math.max(0, Math.min(100, (box[1] / 1000) * 100));
              const height = Math.max(2, Math.min(100 - top, ((box[2] - box[0]) / 1000) * 100));
              const width = Math.max(2, Math.min(100 - left, ((box[3] - box[1]) / 1000) * 100));

              const isWeed = det.type === 'weed' || det.weed_type !== undefined;
              const label = det.class_name || det.weed_type || det.label || (isWeed ? 'Weed' : 'Pest');
              const conf = det.confidence ? `${Math.round(det.confidence * 100)}%` : '';

              const borderColor = isWeed ? 'border-emerald-400' : 'border-amber-400';
              const bgColor = isWeed ? 'bg-emerald-500/20' : 'bg-amber-400/20';
              const badgeBg = isWeed ? 'bg-emerald-700' : 'bg-amber-600';

              const badgePosition = top > 8 ? '-top-5 left-0' : 'top-1 left-1';

              return (
                <div
                  key={idx}
                  className={`absolute border-2 ${borderColor} ${bgColor} pointer-events-none transition-all rounded-xs`}
                  style={{
                    top: `${top}%`,
                    left: `${left}%`,
                    width: `${width}%`,
                    height: `${height}%`,
                  }}
                >
                  <span
                    className={`absolute ${badgePosition} ${badgeBg} text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow tracking-tight whitespace-nowrap`}
                  >
                    {label} {conf}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="h-64 flex items-center justify-center text-slate-400 text-xs">
          No image specimen preview available
        </div>
      )}
    </div>
  );
}

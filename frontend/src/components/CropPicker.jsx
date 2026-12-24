import React from 'react';
import { Sprout } from 'lucide-react';

// Crops the leaf-disease model knows. Values are sent to the backend as crop_name.
export const DISEASE_MODEL_CROPS = [
  'Tomato', 'Potato', 'Rice', 'Wheat', 'Cotton', 'Chilli', 'Maize', 'Bell pepper', 'Grape', 'Apple',
  'Soybean', 'Orange', 'Peach', 'Cherry', 'Strawberry', 'Squash', 'Blueberry', 'Raspberry',
];

const ALIASES = {
  paddy: 'Rice', corn: 'Maize', makka: 'Maize', capsicum: 'Bell pepper', pepper: 'Bell pepper', chili: 'Chilli',
  soyabean: 'Soybean', soya: 'Soybean', citrus: 'Orange', grapes: 'Grape', pumpkin: 'Squash',
};

/** The picker option for a farm crop name such as "Paddy (Kharif)", or '' if the model lacks it. */
export function matchModelCrop(name) {
  if (!name) return '';
  const key = String(name).toLowerCase().split('(')[0].trim();
  if (['black pepper', 'sweet potato'].includes(key)) return '';
  const direct = DISEASE_MODEL_CROPS.find((c) => c.toLowerCase() === key) || ALIASES[key];
  if (direct) return direct;
  for (const w of key.split(/\s+/)) {
    const hit = DISEASE_MODEL_CROPS.find((c) => c.toLowerCase() === w) || ALIASES[w];
    if (hit) return hit;
  }
  return '';
}

/**
 * "Which crop is this leaf from?" Knowing the crop lets the model choose only among that
 * crop's diseases, which removes most mistakes on field photos. 'any' = not sure.
 */
export default function CropPicker({ value, onChange, disabled = false }) {
  const options = [...DISEASE_MODEL_CROPS, 'any'];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <Sprout className="w-3.5 h-3.5 text-forest-700" />
        <span>Which crop is this leaf from?</span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Crop of the leaf">
        {options.map((c) => {
          const active = value === c;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(c)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors disabled:opacity-50 ${
                active
                  ? 'bg-forest-700 text-white border-forest-700'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-forest-400'
              }`}
            >
              {c === 'any' ? 'Not sure' : c}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">
        {value && value !== 'any'
          ? `Only ${value.toLowerCase()} diseases will be considered. Choosing the crop makes the result more reliable.`
          : 'All crops will be considered. Choosing the crop makes the result more reliable.'}
      </p>
    </div>
  );
}

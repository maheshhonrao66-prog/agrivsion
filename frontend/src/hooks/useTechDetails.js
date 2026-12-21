import { useEffect, useState } from 'react';

// "Show technical details" setting (Settings page). Off by default: farmers see
// results and advice; model names, datasets and test scores stay hidden.
const KEY = 'agrivision_tech_details';
const EVENT = 'agrivision-tech-details';

export function getTechDetails() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setTechDetails(on) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}

export default function useTechDetails() {
  const [on, setOn] = useState(getTechDetails);
  useEffect(() => {
    const sync = () => setOn(getTechDetails());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return on;
}

/** Renders its children only when "Show technical details" is on. */
export function TechOnly({ children }) {
  return useTechDetails() ? children : null;
}

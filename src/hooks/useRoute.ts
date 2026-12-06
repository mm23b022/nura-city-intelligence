import { useEffect, useState } from 'react';

// Tiny hash router. Routes are plain names (e.g. #vehicles, #vehicle-NA-042) so links can be bookmarked
// and work inside sandboxed hosts that only pass a simple #name.

export type Route =
  | { page: 'overview' | 'fleet-map' | 'vehicles' | 'drivers' | 'trips' | 'finance' | 'battery' | 'maintenance' | 'quality' | 'ai' | 'zones' | 'settings' }
  | { page: 'vehicle'; id: string }
  | { page: 'driver'; id: string }
  | { page: 'trip'; id: string }
  | { page: 'call'; id: string };

const PAGES = ['overview', 'fleet-map', 'vehicles', 'drivers', 'trips', 'finance', 'battery', 'maintenance', 'quality', 'ai', 'zones', 'settings'] as const;

export function parse(hash: string): Route {
  const h = decodeURIComponent(hash.replace(/^#/, ''));
  if ((PAGES as readonly string[]).includes(h)) return { page: h as (typeof PAGES)[number] };
  const m = h.match(/^(vehicle|driver|trip|call)-(.+)$/);
  if (m) return { page: m[1] as 'vehicle', id: m[2] };
  return { page: 'overview' };
}

let memHash = '';
function currentHash() {
  try {
    return window.location.hash || memHash;
  } catch {
    return memHash;
  }
}

export function go(to: string) {
  memHash = `#${to}`;
  try {
    if (window.location.hash !== `#${to}`) window.location.hash = to;
    else window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  window.dispatchEvent(new Event('nura:navigate'));
}

export function useRoute(): Route {
  const [r, setR] = useState<Route>(() => parse(currentHash()));
  useEffect(() => {
    const on = () => {
      setR(parse(currentHash()));
      document.getElementById('main-scroll')?.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    window.addEventListener('nura:navigate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('nura:navigate', on);
    };
  }, []);
  return r;
}

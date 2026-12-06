import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { CHENNAI_CENTER, COAST, RIVERS, ROADS, SEA } from '../../data/chennaiGeo';
import { ZONES } from '../../data/reference';
import { cx } from '../common/ui';

export interface MapVehicle {
  id: string;
  lat: number;
  lng: number;
  color: string;
  tip: string;
}
export interface MapZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  fill: string;
  opacity: number;
  tip?: string;
  selected?: boolean;
}
export interface MapLine {
  pts: [number, number][];
  color: string;
  dashed?: boolean;
  weight?: number;
}
export interface MapPoint {
  lat: number;
  lng: number;
  color: string;
  tip: string;
  r?: number;
}

let tilesOk: boolean | null = null; // remembered for the session

/**
 * Leaflet map of Chennai with a built-in illustrative base layer.
 * If OpenStreetMap tiles can load (normal local run with internet), they are shown underneath, dimmed.
 */
export function CityMap({
  vehicles,
  selectedId,
  onVehicleClick,
  zones,
  onZoneClick,
  lines,
  points,
  fit,
  className,
  showZoneLabels = true,
  zoom = 12,
}: {
  vehicles?: MapVehicle[];
  selectedId?: string | null;
  onVehicleClick?: (id: string) => void;
  zones?: MapZone[];
  onZoneClick?: (id: string) => void;
  lines?: MapLine[];
  points?: MapPoint[];
  fit?: [number, number][];
  className?: string;
  showZoneLabels?: boolean;
  zoom?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ veh: L.LayerGroup; zones: L.LayerGroup; lines: L.LayerGroup; pts: L.LayerGroup } | null>(null);
  const clickRef = useRef(onVehicleClick);
  const zoneClickRef = useRef(onZoneClick);
  clickRef.current = onVehicleClick;
  zoneClickRef.current = onZoneClick;
  const [tileState, setTileState] = useState<boolean | null>(tilesOk);
  const baseRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { center: CHENNAI_CENTER, zoom, zoomControl: false, preferCanvas: false, attributionControl: true, minZoom: 10, maxZoom: 17 });
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    m.attributionControl.setPrefix(false);
    // Built-in stylised base layer
    const base = L.layerGroup().addTo(m);
    L.rectangle([[12.6, 79.8], [13.4, 80.6]], { stroke: false, fillColor: '#0C130F', fillOpacity: 1, interactive: false }).addTo(base);
    L.polygon(SEA, { stroke: false, fillColor: '#0A1A1F', fillOpacity: 1, interactive: false }).addTo(base);
    L.polyline(COAST, { color: '#1E4A4F', weight: 1.5, interactive: false }).addTo(base);
    for (const r of RIVERS) L.polyline(r.pts, { color: '#17384A', weight: r.name === 'Buckingham Canal' ? 1.5 : 3, opacity: 0.9, interactive: false }).addTo(base);
    for (const r of ROADS)
      L.polyline(r.pts, { color: r.major ? '#2B3B32' : '#1F2B24', weight: r.major ? 3.2 : 2, interactive: true })
        .bindTooltip(r.name, { className: 'nura-tip', sticky: true })
        .addTo(base);
    L.marker([13.02, 80.33], { interactive: false, icon: L.divIcon({ className: '', html: '<span style="color:#2E5A60;font-size:11px;letter-spacing:.2em;font-weight:600;white-space:nowrap">BAY OF BENGAL</span>' }) }).addTo(base);
    if (showZoneLabels)
      for (const z of ZONES)
        L.marker([z.lat + z.radiusKm / 111 + 0.002, z.lng], { opacity: 0, interactive: false, icon: L.divIcon({ className: '', html: '' }) })
          .bindTooltip(z.name, { permanent: true, direction: 'center', className: 'zone-label' })
          .addTo(m);
    baseRef.current = base;
    m.attributionControl.addAttribution('Illustrative base map · demo positions');

    // Try real street tiles (works when running locally with internet; blocked on the hosted demo)
    // Hosted demo (inside a Claude viewer) blocks remote images, so skip street tiles there.
    if ((window as any).claude) tilesOk = false;
    if (tilesOk !== false) {
      const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'tile-dim', attribution: '© OpenStreetMap contributors' });
      let errors = 0;
      let loaded = 0;
      tiles.on('tileload', () => {
        loaded++;
        if (loaded >= 2 && tilesOk !== true) {
          tilesOk = true;
          setTileState(true);
        }
        if (tilesOk) setTileState(true);
      });
      tiles.on('tileerror', () => {
        errors++;
        if (errors >= 3 && loaded === 0) {
          tilesOk = false;
          setTileState(false);
          m.removeLayer(tiles);
        }
      });
      tiles.addTo(m);
      tiles.bringToBack();
      setTimeout(() => {
        if (loaded === 0 && m.hasLayer(tiles)) {
          tilesOk = false;
          setTileState(false);
          m.removeLayer(tiles);
        }
      }, 6000);
    }

    layers.current = { zones: L.layerGroup().addTo(m), lines: L.layerGroup().addTo(m), pts: L.layerGroup().addTo(m), veh: L.layerGroup().addTo(m) };
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.stop();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When real street tiles load, hide the stylised base layer so the street map shows through
  useEffect(() => {
    const m = map.current;
    if (!m || !tileState || !baseRef.current) return;
    m.removeLayer(baseRef.current);
  }, [tileState]);

  useEffect(() => {
    const g = layers.current?.zones;
    if (!g) return;
    g.clearLayers();
    for (const z of zones ?? []) {
      const c = L.circle([z.lat, z.lng], { radius: z.radiusKm * 1000, color: z.selected ? '#00D084' : z.fill, weight: z.selected ? 2 : 1, opacity: z.selected ? 0.9 : 0.5, fillColor: z.fill, fillOpacity: z.opacity });
      (c as any)._zoneLayer = true;
      if (z.tip) c.bindTooltip(z.tip, { className: 'nura-tip', sticky: true });
      c.on('click', () => zoneClickRef.current?.(z.id));
      c.addTo(g);
    }
  }, [zones]);

  useEffect(() => {
    const g = layers.current?.lines;
    if (!g) return;
    g.clearLayers();
    for (const l of lines ?? []) L.polyline(l.pts, { color: l.color, weight: l.weight ?? 3, opacity: 0.9, dashArray: l.dashed ? '6 6' : undefined }).addTo(g);
  }, [lines]);

  useEffect(() => {
    const g = layers.current?.pts;
    if (!g) return;
    g.clearLayers();
    for (const p of points ?? []) L.circleMarker([p.lat, p.lng], { radius: p.r ?? 6, color: '#080B09', weight: 2, fillColor: p.color, fillOpacity: 1 }).bindTooltip(p.tip, { className: 'nura-tip' }).addTo(g);
  }, [points]);

  useEffect(() => {
    const g = layers.current?.veh;
    if (!g) return;
    g.clearLayers();
    for (const v of vehicles ?? []) {
      const sel = v.id === selectedId;
      const mk = L.circleMarker([v.lat, v.lng], { radius: sel ? 9 : 5.5, color: sel ? '#F4F7F5' : '#080B09', weight: sel ? 2.5 : 1.5, fillColor: v.color, fillOpacity: 1 });
      mk.bindTooltip(v.tip, { className: 'nura-tip', direction: 'top', offset: [0, -6] });
      mk.on('click', () => clickRef.current?.(v.id));
      mk.addTo(g);
      if (sel) mk.bringToFront();
    }
  }, [vehicles, selectedId]);

  useEffect(() => {
    const m = map.current;
    if (!m || !fit?.length) return;
    if (fit.length === 1) m.setView(fit[0], Math.max(m.getZoom(), 14), { animate: true });
    else m.fitBounds(L.latLngBounds(fit), { padding: [40, 40], maxZoom: 15, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(fit)]);

  return (
    <div className={cx('relative overflow-hidden rounded-xl border border-line', className)}>
      <div ref={el} className="absolute inset-0" />
      <div className="pointer-events-none absolute bottom-2 left-2 z-[400] rounded-md border border-warn/20 bg-[#080B09]/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-warn/90">
        Simulated positions · {tileState ? 'street map' : 'illustrative base map'}
      </div>
    </div>
  );
}

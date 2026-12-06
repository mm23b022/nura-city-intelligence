import { Activity, BatteryCharging, Brain, Car, IndianRupee, LayoutDashboard, Map, MapPinned, Route as RouteIcon, Settings, Star, Users, Wrench } from 'lucide-react';

export const NAV = [
  {
    section: 'Main',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'fleet-map', label: 'Live Fleet Map', icon: Map },
      { id: 'vehicles', label: 'Vehicle Management', icon: Car },
      { id: 'drivers', label: 'Driver Management', icon: Users },
      { id: 'trips', label: 'Trips & Bookings', icon: RouteIcon },
      { id: 'finance', label: 'Revenue & Finance', icon: IndianRupee },
    ],
  },
  {
    section: 'Vehicle operations',
    items: [
      { id: 'battery', label: 'Battery & Charging', icon: BatteryCharging },
      { id: 'maintenance', label: 'Maintenance & Service', icon: Wrench },
    ],
  },
  {
    section: 'Business intelligence',
    items: [
      { id: 'quality', label: 'Customer & Service Quality', icon: Star },
      { id: 'ai', label: 'AI Insights & Reports', icon: Brain },
      { id: 'zones', label: 'Zone & Expansion Analytics', icon: MapPinned },
    ],
  },
  { section: 'Administration', items: [{ id: 'settings', label: 'Settings', icon: Settings }] },
] as const;

export const PAGE_LABEL: Record<string, string> = Object.fromEntries(NAV.flatMap((s) => s.items.map((i) => [i.id, i.label])));
/** Detail pages belong to a parent section (for the active nav item and breadcrumbs). */
export const PARENT: Record<string, string> = { vehicle: 'vehicles', driver: 'drivers', trip: 'trips', call: 'quality' };
export { Activity };

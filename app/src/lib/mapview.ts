import type { LatLng } from './api';

export type PinKind = 'pickup' | 'drop';
export type Pin = { at: LatLng; kind: PinKind; label?: string };
export type Padding = { top: number; right: number; bottom: number; left: number };

export type TripMapProps = {
  pins?: Pin[];
  /** [lng, lat] pairs. */
  route?: [number, number][];
  /** Where to look when there is nothing to fit. */
  center?: LatLng;
  /** Space covered by overlays (top bar, bottom sheet), so fitted routes stay visible. */
  padding?: Partial<Padding>;
  onPick?: (p: LatLng) => void;
  /** Called when the user stops moving the map (for the fixed centre-pin picker). */
  onCenterChange?: (p: LatLng) => void;
};

export const AHMEDABAD: LatLng = { lat: 23.0225, lng: 72.5714 };
export const MAP_STYLE = process.env.EXPO_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';

/** [west, south, east, north] around all pins and the route, or null if there is under two points. */
export function boundsOf(pins: Pin[], route?: [number, number][]): [number, number, number, number] | null {
  const pts: [number, number][] = [...pins.map((p) => [p.at.lng, p.at.lat] as [number, number]), ...(route ?? [])];
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const b: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (b[2] - b[0] < 0.002 && b[3] - b[1] < 0.002) return null;
  return b;
}

export const fullPadding = (p?: Partial<Padding>): Padding => ({ top: 60, right: 70, bottom: 60, left: 110, ...p });

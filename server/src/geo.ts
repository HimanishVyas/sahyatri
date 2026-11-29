import type { LatLng } from './types.js';

const R = 6371e3;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Snap a point to a ~500 m grid so it shows the area, not the doorstep.
 * Used for pickup points (and trip origins) until a request is accepted.
 */
export function approximate(p: LatLng, gridDeg = 0.005): LatLng {
  const snap = (v: number) => Math.round(v / gridDeg) * gridDeg;
  return { lat: Number(snap(p.lat).toFixed(4)), lng: Number(snap(p.lng).toFixed(4)) };
}

/** Shortest distance in metres from a point to a [lng, lat] polyline (flat-earth approximation, fine at city scale). */
export function distanceToLine(p: LatLng, line: [number, number][]): number {
  if (line.length === 0) return Infinity;
  if (line.length === 1) return haversine(p, { lng: line[0]![0], lat: line[0]![1] });
  const kx = Math.cos(rad(p.lat)) * 111320;
  const ky = 110540;
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = [(line[i]![0] - p.lng) * kx, (line[i]![1] - p.lat) * ky];
    const [bx, by] = [(line[i + 1]![0] - p.lng) * kx, (line[i + 1]![1] - p.lat) * ky];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best) best = d;
  }
  return best;
}

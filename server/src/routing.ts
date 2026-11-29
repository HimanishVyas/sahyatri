import { haversine } from './geo.js';
import type { LatLng, Route, VehicleType } from './types.js';

export type RouteFn = (from: LatLng, to: LatLng, vehicle: VehicleType) => Promise<Route>;

/**
 * Asks a self-hosted OSRM server for a route (see /routing). Motorbikes use the
 * car profile: OSRM's "bicycle" profile is for pedal cycles.
 * If OSRM is down or has no route, falls back to a straight line so local
 * development still works; the result is marked source: "straight-line".
 */
export function osrmRouter(baseUrl: string, fetchImpl: typeof fetch = fetch): RouteFn {
  return async (from, to) => {
    const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
    const url = `${baseUrl.replace(/\/$/, '')}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const body = (await res.json()) as {
        code: string;
        routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
      };
      const r = body.routes?.[0];
      if (body.code !== 'Ok' || !r) throw new Error(`OSRM code ${body.code}`);
      return { distanceM: r.distance, durationS: r.duration, geometry: r.geometry.coordinates, source: 'osrm' };
    } catch (err) {
      console.warn(`[routing] OSRM unavailable, using straight line: ${(err as Error).message}`);
      return straightLine(from, to);
    }
  };
}

export function straightLine(from: LatLng, to: LatLng): Route {
  const distanceM = haversine(from, to);
  return {
    distanceM,
    durationS: distanceM / (25_000 / 3600), // assume 25 km/h city traffic
    geometry: [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ],
    source: 'straight-line',
  };
}

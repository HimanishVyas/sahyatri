import { describe, expect, it } from 'vitest';
import { osrmRouter } from '../src/routing.js';

const A = { lat: 23.0225, lng: 72.5714 };
const B = { lat: 23.012, lng: 72.51 };

describe('osrmRouter', () => {
  it('parses an OSRM response', async () => {
    let called = '';
    const fake = (async (url: string) => {
      called = url;
      return new Response(JSON.stringify({ code: 'Ok', routes: [{ distance: 7400, duration: 900, geometry: { coordinates: [[72.5714, 23.0225], [72.54, 23.018], [72.51, 23.012]] } }] }));
    }) as typeof fetch;
    const r = await osrmRouter('http://osrm:5000/', fake)(A, B, 'car');
    expect(called).toBe('http://osrm:5000/route/v1/driving/72.5714,23.0225;72.51,23.012?overview=full&geometries=geojson');
    expect(r).toMatchObject({ distanceM: 7400, durationS: 900, source: 'osrm' });
    expect(r.geometry).toHaveLength(3);
  });

  it('falls back to a straight line when OSRM is down', async () => {
    const down = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;
    const r = await osrmRouter('http://osrm:5000', down)(A, B, 'bike');
    expect(r.source).toBe('straight-line');
    expect(r.distanceM).toBeGreaterThan(6000);
  });
});

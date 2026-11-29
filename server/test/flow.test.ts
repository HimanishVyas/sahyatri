import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { approximate } from '../src/geo.js';
import { straightLine } from '../src/routing.js';

// Ahmedabad: SG Highway office park -> Prahlad Nagar, rider joins on the way.
const OFFICE = { lat: 23.0225, lng: 72.5714, label: 'Office' };
const HOME = { lat: 23.0120, lng: 72.5100, label: 'Prahlad Nagar' };
const RIDER_PICKUP = { lat: 23.0180, lng: 72.5420 };

const NOW = new Date('2026-12-01T09:00:00+05:30');
const LATER = '2026-12-01T18:30:00+05:30';

let app: ReturnType<typeof createApp>;

async function user(name: string, gender: 'female' | 'male' | 'other') {
  const res = await request(app).post('/dev/users').send({ name, gender, phone: '+919800000000' });
  expect(res.status).toBe(201);
  expect(res.body.phone).toBeUndefined();
  return res.body.id as string;
}

const as = (id: string) => ({ 'x-user-id': id });

function car(extra: Record<string, unknown> = {}) {
  return { vehicle: { type: 'car', number: 'GJ 01 AB 1234' }, origin: OFFICE, destination: HOME, departAt: LATER, seats: 3, ...extra };
}

beforeEach(() => {
  app = createApp({ route: async (a, b) => straightLine(a, b), now: () => NOW, devAuth: true });
});

describe('post trip -> request -> accept -> OTP', () => {
  it('runs the happy path', async () => {
    const owner = await user('Asha', 'female');
    const rider = await user('Ravi', 'male');

    const trip = await request(app).post('/trips').set(as(owner)).send(car());
    expect(trip.status).toBe(201);
    expect(trip.body.vehicle.number).toBe('GJ01AB1234');
    expect(trip.body.seatsFree).toBe(3);

    const search = await request(app)
      .get('/trips/search')
      .set(as(rider))
      .query({ fromLat: RIDER_PICKUP.lat, fromLng: RIDER_PICKUP.lng, toLat: HOME.lat, toLng: HOME.lng });
    expect(search.body.trips).toHaveLength(1);
    const found = search.body.trips[0];
    expect(found.owner.name).toBe('Asha');
    expect(found.vehicle.number).toBe('GJ01AB1234');
    expect(found.origin).toEqual(approximate(OFFICE));
    expect(found.owner.phone).toBeUndefined();

    const jr = await request(app).post(`/trips/${found.id}/requests`).set(as(rider)).send({ pickup: RIDER_PICKUP });
    expect(jr.status).toBe(201);
    expect(jr.body.status).toBe('pending');
    expect(jr.body.otp).toBeUndefined();

    // Owner sees only the approximate pickup before accepting.
    const pending = await request(app).get(`/trips/${found.id}/requests`).set(as(owner));
    expect(pending.body.requests[0].pickup).toEqual(approximate(RIDER_PICKUP));
    expect(pending.body.requests[0].pickupIsApproximate).toBe(true);

    const accepted = await request(app).post(`/requests/${jr.body.id}/accept`).set(as(owner));
    expect(accepted.status).toBe(200);
    expect(accepted.body.pickup).toEqual(RIDER_PICKUP);
    expect(accepted.body.otp).toBeUndefined(); // owner never sees the code

    const mine = await request(app).get('/requests/mine').set(as(rider));
    const otp = mine.body.requests[0].otp as string;
    expect(otp).toMatch(/^\d{4}$/);

    const wrong = otp === '0000' ? '1111' : '0000';
    expect((await request(app).post(`/requests/${jr.body.id}/verify-otp`).set(as(owner)).send({ otp: wrong })).status).toBe(400);
    const ok = await request(app).post(`/requests/${jr.body.id}/verify-otp`).set(as(owner)).send({ otp });
    expect(ok.body.status).toBe('boarded');

    const trips = await request(app).get('/trips/mine').set(as(owner));
    expect(trips.body.trips[0].status).toBe('in_progress');
    expect(trips.body.trips[0].seatsFree).toBe(2);
  });
});

describe('rules', () => {
  it('bike trips have exactly one seat', async () => {
    const owner = await user('Asha', 'female');
    const res = await request(app).post('/trips').set(as(owner)).send(car({ vehicle: { type: 'bike', number: 'GJ01AB1234' }, seats: 2 }));
    expect(res.status).toBe(400);
  });

  it('rejects a bad registration number', async () => {
    const owner = await user('Asha', 'female');
    const res = await request(app).post('/trips').set(as(owner)).send(car({ vehicle: { type: 'car', number: 'HELLO' } }));
    expect(res.status).toBe(400);
  });

  it('women-only trips: only women can post, see or join them', async () => {
    const woman = await user('Asha', 'female');
    const man = await user('Ravi', 'male');
    const rider = await user('Meera', 'female');

    expect((await request(app).post('/trips').set(as(man)).send(car({ womenOnly: true }))).status).toBe(403);
    const trip = await request(app).post('/trips').set(as(woman)).send(car({ womenOnly: true }));

    const q = { fromLat: RIDER_PICKUP.lat, fromLng: RIDER_PICKUP.lng, toLat: HOME.lat, toLng: HOME.lng };
    expect((await request(app).get('/trips/search').set(as(man)).query(q)).body.trips).toHaveLength(0);
    expect((await request(app).get('/trips/search').set(as(rider)).query({ ...q, womenOnly: 'true' })).body.trips).toHaveLength(1);
    expect((await request(app).post(`/trips/${trip.body.id}/requests`).set(as(man)).send({ pickup: RIDER_PICKUP })).status).toBe(403);
  });

  it('does not match trips that pass far from the rider', async () => {
    const owner = await user('Asha', 'female');
    const rider = await user('Ravi', 'male');
    await request(app).post('/trips').set(as(owner)).send(car());
    const res = await request(app).get('/trips/search').set(as(rider)).query({ fromLat: 23.1, fromLng: 72.6, toLat: HOME.lat, toLng: HOME.lng });
    expect(res.body.trips).toHaveLength(0);
  });

  it('stops accepting when seats run out, and frees a seat on cancel', async () => {
    const owner = await user('Asha', 'female');
    const r1 = await user('Ravi', 'male');
    const r2 = await user('Meera', 'female');
    const trip = await request(app).post('/trips').set(as(owner)).send(car({ seats: 1 }));
    const a = await request(app).post(`/trips/${trip.body.id}/requests`).set(as(r1)).send({ pickup: RIDER_PICKUP });
    const b = await request(app).post(`/trips/${trip.body.id}/requests`).set(as(r2)).send({ pickup: RIDER_PICKUP });
    expect((await request(app).post(`/requests/${a.body.id}/accept`).set(as(owner))).status).toBe(200);
    expect((await request(app).post(`/requests/${b.body.id}/accept`).set(as(owner))).status).toBe(409);

    await request(app).post(`/requests/${a.body.id}/cancel`).set(as(r1));
    expect((await request(app).post(`/requests/${b.body.id}/accept`).set(as(owner))).status).toBe(200);
  });

  it('blocks duplicate requests, own-trip requests and strangers', async () => {
    const owner = await user('Asha', 'female');
    const rider = await user('Ravi', 'male');
    const other = await user('Kiran', 'other');
    const trip = await request(app).post('/trips').set(as(owner)).send(car());
    const jr = await request(app).post(`/trips/${trip.body.id}/requests`).set(as(rider)).send({ pickup: RIDER_PICKUP });
    expect((await request(app).post(`/trips/${trip.body.id}/requests`).set(as(rider)).send({ pickup: RIDER_PICKUP })).status).toBe(409);
    expect((await request(app).post(`/trips/${trip.body.id}/requests`).set(as(owner)).send({ pickup: RIDER_PICKUP })).status).toBe(400);
    expect((await request(app).post(`/requests/${jr.body.id}/accept`).set(as(other))).status).toBe(403);
    expect((await request(app).get(`/trips/${trip.body.id}/requests`).set(as(other))).status).toBe(403);
    expect((await request(app).get('/trips/mine')).status).toBe(401);
  });

  it('locks OTP entry after 5 wrong codes', async () => {
    const owner = await user('Asha', 'female');
    const rider = await user('Ravi', 'male');
    const trip = await request(app).post('/trips').set(as(owner)).send(car());
    const jr = await request(app).post(`/trips/${trip.body.id}/requests`).set(as(rider)).send({ pickup: RIDER_PICKUP });
    await request(app).post(`/requests/${jr.body.id}/accept`).set(as(owner));
    const otp = (await request(app).get('/requests/mine').set(as(rider))).body.requests[0].otp;
    const wrong = otp === '0000' ? '1111' : '0000';
    for (let i = 0; i < 5; i++) await request(app).post(`/requests/${jr.body.id}/verify-otp`).set(as(owner)).send({ otp: wrong });
    expect((await request(app).post(`/requests/${jr.body.id}/verify-otp`).set(as(owner)).send({ otp })).status).toBe(423);
  });
});

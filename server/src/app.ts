import { randomInt } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { approximate, distanceToLine, haversine } from './geo.js';
import type { RouteFn } from './routing.js';
import { MemoryStore } from './store.js';
import type { JoinRequest, Trip, User } from './types.js';

const MAX_OTP_ATTEMPTS = 5;

export interface AppDeps {
  store?: MemoryStore;
  route: RouteFn;
  now?: () => Date;
  /** Enables POST /dev/users. Never turn on in production. */
  devAuth?: boolean;
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const place = latLng.extend({ label: z.string().max(120).optional() });

const newTrip = z
  .object({
    vehicle: z.object({
      type: z.enum(['car', 'bike']),
      number: z
        .string()
        .transform((s) => s.replace(/[\s-]/g, '').toUpperCase())
        .pipe(z.string().regex(/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$|^\d{2}BH\d{4}[A-Z]{1,2}$/, 'Not an Indian registration number')),
      model: z.string().max(60).optional(),
    }),
    origin: place,
    destination: place,
    departAt: z.iso.datetime({ offset: true }),
    seats: z.number().int().min(1).max(6),
    womenOnly: z.boolean().default(false),
  })
  .refine((t) => t.vehicle.type !== 'bike' || t.seats === 1, { message: 'A bike has exactly 1 free seat', path: ['seats'] });

const newRequest = z.object({ pickup: place });

const searchQuery = z.object({
  fromLat: z.coerce.number(),
  fromLng: z.coerce.number(),
  toLat: z.coerce.number(),
  toLng: z.coerce.number(),
  radiusKm: z.coerce.number().min(0.2).max(10).default(1.5),
  womenOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

const devUser = z.object({
  name: z.string().min(1).max(80),
  gender: z.enum(['female', 'male', 'other']),
  phone: z.string().regex(/^\+91\d{10}$/, 'Use +91 followed by 10 digits'),
  photoUrl: z.url().optional(),
});

/** What other users may see about a person. No phone number, ever. */
function publicProfile(u: User) {
  return { id: u.id, name: u.name, photoUrl: u.photoUrl ?? null, verified: u.verified, ratingAvg: u.ratingAvg, ratingCount: u.ratingCount };
}

export function createApp(deps: AppDeps) {
  const store = deps.store ?? new MemoryStore();
  const now = deps.now ?? (() => new Date());
  const app = express();
  app.use(express.json({ limit: '50kb' }));

  /**
   * DEV-ONLY auth: the caller says who they are in the x-user-id header.
   * Replace with phone-OTP login + sessions before any real pilot.
   */
  const auth = (req: Request): User => {
    const id = req.header('x-user-id');
    const user = id ? store.users.get(id) : undefined;
    if (!user) throw new HttpError(401, 'Unknown user. Send x-user-id.');
    if (!user.verified) throw new HttpError(403, 'Finish verification first.');
    return user;
  };

  const getTrip = (id: string): Trip => {
    const t = store.trips.get(id);
    if (!t) throw new HttpError(404, 'Trip not found');
    return t;
  };
  const getRequest = (id: string): JoinRequest => {
    const r = store.requests.get(id);
    if (!r) throw new HttpError(404, 'Request not found');
    return r;
  };

  const ownerView = (r: JoinRequest) => {
    const rider = store.users.get(r.riderId)!;
    const revealed = r.status === 'accepted' || r.status === 'boarded';
    return {
      id: r.id,
      tripId: r.tripId,
      status: r.status,
      rider: publicProfile(rider),
      pickup: revealed ? r.pickup : approximate(r.pickup),
      pickupIsApproximate: !revealed,
      createdAt: r.createdAt,
    };
  };

  const riderView = (r: JoinRequest) => {
    const trip = store.trips.get(r.tripId)!;
    const owner = store.users.get(trip.ownerId)!;
    return {
      id: r.id,
      status: r.status,
      pickup: r.pickup,
      otp: r.status === 'accepted' ? r.otp : undefined,
      trip: {
        id: trip.id,
        departAt: trip.departAt,
        destination: trip.destination,
        vehicle: trip.vehicle,
        owner: publicProfile(owner),
      },
    };
  };

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (deps.devAuth) {
    app.post('/dev/users', (req, res) => {
      const body = devUser.parse(req.body);
      const user: User = { id: store.id(), ...body, verified: true, ratingAvg: null, ratingCount: 0 };
      store.users.set(user.id, user);
      res.status(201).json({ ...publicProfile(user), gender: user.gender });
    });
  }

  // 1. Owner posts a trip.
  app.post('/trips', async (req, res) => {
    const owner = auth(req);
    const body = newTrip.parse(req.body);
    if (body.womenOnly && owner.gender !== 'female') throw new HttpError(403, 'Only women owners can post women-only trips');
    if (new Date(body.departAt).getTime() < now().getTime() - 5 * 60_000) throw new HttpError(400, 'departAt is in the past');
    const route = await deps.route(body.origin, body.destination, body.vehicle.type);
    const trip: Trip = {
      id: store.id(),
      ownerId: owner.id,
      vehicle: body.vehicle,
      origin: body.origin,
      destination: body.destination,
      departAt: new Date(body.departAt).toISOString(),
      seatsTotal: body.seats,
      seatsFree: body.seats,
      womenOnly: body.womenOnly,
      status: 'open',
      route,
      createdAt: now().toISOString(),
    };
    store.trips.set(trip.id, trip);
    res.status(201).json(trip);
  });

  // 2. Rider searches for trips passing near their start and end points.
  app.get('/trips/search', (req, res) => {
    const rider = auth(req);
    const q = searchQuery.parse(req.query);
    const from = { lat: q.fromLat, lng: q.fromLng };
    const to = { lat: q.toLat, lng: q.toLng };
    const radiusM = q.radiusKm * 1000;
    const t0 = now().getTime();

    const results = [...store.trips.values()]
      .filter((t) => t.status === 'open' && t.seatsFree > 0 && t.ownerId !== rider.id)
      .filter((t) => new Date(t.departAt).getTime() > t0 - 15 * 60_000)
      .filter((t) => !t.womenOnly || rider.gender === 'female')
      .filter((t) => !q.womenOnly || t.womenOnly)
      .filter((t) => distanceToLine(from, t.route.geometry) <= radiusM && haversine(to, t.destination) <= radiusM * 2)
      .sort((a, b) => a.departAt.localeCompare(b.departAt))
      .map((t) => {
        const owner = store.users.get(t.ownerId)!;
        return {
          id: t.id,
          departAt: t.departAt,
          seatsFree: t.seatsFree,
          womenOnly: t.womenOnly,
          vehicle: t.vehicle,
          owner: publicProfile(owner),
          origin: approximate(t.origin),
          destination: t.destination,
          route: { distanceM: t.route.distanceM, durationS: t.route.durationS, geometry: t.route.geometry },
          pickupDistanceM: Math.round(distanceToLine(from, t.route.geometry)),
        };
      });
    res.json({ trips: results });
  });

  app.get('/trips/mine', (req, res) => {
    const owner = auth(req);
    const trips = [...store.trips.values()].filter((t) => t.ownerId === owner.id);
    res.json({ trips: trips.map((t) => ({ ...t, requests: store.requestsForTrip(t.id).map(ownerView) })) });
  });

  // 3. Rider asks to join.
  app.post('/trips/:id/requests', (req, res) => {
    const rider = auth(req);
    const trip = getTrip(req.params.id as string);
    const body = newRequest.parse(req.body);
    if (trip.ownerId === rider.id) throw new HttpError(400, 'You cannot join your own trip');
    if (trip.status !== 'open') throw new HttpError(409, 'Trip is not open');
    if (trip.seatsFree <= 0) throw new HttpError(409, 'Trip is full');
    if (trip.womenOnly && rider.gender !== 'female') throw new HttpError(403, 'This trip is women-only');
    const active = store.requestsForTrip(trip.id).find((r) => r.riderId === rider.id && ['pending', 'accepted', 'boarded'].includes(r.status));
    if (active) throw new HttpError(409, 'You already asked to join this trip');

    const jr: JoinRequest = { id: store.id(), tripId: trip.id, riderId: rider.id, pickup: body.pickup, status: 'pending', otpAttempts: 0, createdAt: now().toISOString() };
    store.requests.set(jr.id, jr);
    res.status(201).json(riderView(jr));
  });

  app.get('/trips/:id/requests', (req, res) => {
    const owner = auth(req);
    const trip = getTrip(req.params.id as string);
    if (trip.ownerId !== owner.id) throw new HttpError(403, 'Not your trip');
    res.json({ requests: store.requestsForTrip(trip.id).map(ownerView) });
  });

  app.get('/requests/mine', (req, res) => {
    const rider = auth(req);
    res.json({ requests: store.requestsForRider(rider.id).map(riderView) });
  });

  // 4. Owner accepts or declines.
  const ownerAction = (req: Request) => {
    const owner = auth(req);
    const jr = getRequest(req.params.id as string);
    const trip = getTrip(jr.tripId);
    if (trip.ownerId !== owner.id) throw new HttpError(403, 'Not your trip');
    return { jr, trip };
  };

  app.post('/requests/:id/accept', (req, res) => {
    const { jr, trip } = ownerAction(req);
    if (jr.status !== 'pending') throw new HttpError(409, `Request is ${jr.status}`);
    if (trip.seatsFree <= 0) throw new HttpError(409, 'No free seats left');
    trip.seatsFree -= 1;
    jr.status = 'accepted';
    jr.otp = String(randomInt(0, 10_000)).padStart(4, '0');
    jr.decidedAt = now().toISOString();
    res.json(ownerView(jr));
  });

  app.post('/requests/:id/decline', (req, res) => {
    const { jr } = ownerAction(req);
    if (jr.status !== 'pending') throw new HttpError(409, `Request is ${jr.status}`);
    jr.status = 'declined';
    jr.decidedAt = now().toISOString();
    res.json(ownerView(jr));
  });

  // 5. At pickup the rider reads out the OTP; the owner types it in.
  app.post('/requests/:id/verify-otp', (req, res) => {
    const { jr, trip } = ownerAction(req);
    const { otp } = z.object({ otp: z.string().regex(/^\d{4}$/) }).parse(req.body);
    if (jr.status !== 'accepted') throw new HttpError(409, `Request is ${jr.status}`);
    if (jr.otpAttempts >= MAX_OTP_ATTEMPTS) throw new HttpError(423, 'Too many wrong codes. Ask the rider to check the vehicle number and contact support.');
    if (otp !== jr.otp) {
      jr.otpAttempts += 1;
      throw new HttpError(400, `Wrong code (${MAX_OTP_ATTEMPTS - jr.otpAttempts} tries left)`);
    }
    jr.status = 'boarded';
    jr.boardedAt = now().toISOString();
    trip.status = 'in_progress';
    // TODO: send trip-start SMS to emergency contacts from the rider's phone.
    res.json(ownerView(jr));
  });

  // Rider withdraws. An accepted seat goes back to the trip.
  app.post('/requests/:id/cancel', (req, res) => {
    const rider = auth(req);
    const jr = getRequest(req.params.id as string);
    if (jr.riderId !== rider.id) throw new HttpError(403, 'Not your request');
    if (jr.status !== 'pending' && jr.status !== 'accepted') throw new HttpError(409, `Request is ${jr.status}`);
    if (jr.status === 'accepted') getTrip(jr.tripId).seatsFree += 1;
    jr.status = 'cancelled';
    jr.otp = undefined;
    res.json(riderView(jr));
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Invalid input', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

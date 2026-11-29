import { randomUUID } from 'node:crypto';
import type { JoinRequest, Trip, User } from './types.js';

/**
 * In-memory store for the starter. Data is lost on restart.
 * Next step: PostgreSQL + PostGIS behind the same methods.
 */
export class MemoryStore {
  users = new Map<string, User>();
  trips = new Map<string, Trip>();
  requests = new Map<string, JoinRequest>();

  id(): string {
    return randomUUID();
  }

  requestsForTrip(tripId: string): JoinRequest[] {
    return [...this.requests.values()].filter((r) => r.tripId === tripId);
  }

  requestsForRider(riderId: string): JoinRequest[] {
    return [...this.requests.values()].filter((r) => r.riderId === riderId);
  }
}

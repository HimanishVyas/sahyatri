export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label?: string };

export type Gender = 'female' | 'male' | 'other';
export type VehicleType = 'car' | 'bike';

export interface User {
  id: string;
  name: string;
  gender: Gender;
  /** Never sent to other users. Calls go through a masked number (TODO). */
  phone: string;
  photoUrl?: string;
  /**
   * True once licence/RC (owners) or ID (riders) plus selfie are checked.
   * Verification itself is not built yet; dev users are created verified.
   */
  verified: boolean;
  ratingAvg: number | null;
  ratingCount: number;
}

export interface Vehicle {
  type: VehicleType;
  /** Registration number as printed on the plate, e.g. "GJ01AB1234". */
  number: string;
  model?: string;
}

export interface Route {
  distanceM: number;
  durationS: number;
  /** [lng, lat] pairs, GeoJSON order. */
  geometry: [number, number][];
  /** "osrm" when the routing server answered, "straight-line" as a fallback. */
  source: 'osrm' | 'straight-line';
}

export type TripStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export interface Trip {
  id: string;
  ownerId: string;
  vehicle: Vehicle;
  origin: Place;
  destination: Place;
  departAt: string; // ISO 8601
  seatsTotal: number;
  seatsFree: number;
  womenOnly: boolean;
  status: TripStatus;
  route: Route;
  createdAt: string;
}

export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'boarded';

export interface JoinRequest {
  id: string;
  tripId: string;
  riderId: string;
  /** Exact pickup. Only the rider sees it until the owner accepts. */
  pickup: Place;
  status: RequestStatus;
  /** 4-digit code the rider tells the owner at pickup. Only the rider sees it. */
  otp?: string;
  otpAttempts: number;
  createdAt: string;
  decidedAt?: string;
  boardedAt?: string;
}

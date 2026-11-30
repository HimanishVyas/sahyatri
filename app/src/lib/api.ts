const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8000';

export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label?: string };
export type Profile = { id: string; name: string; photoUrl: string | null; verified: boolean; ratingAvg: number | null; ratingCount: number };
export type Vehicle = { type: 'car' | 'bike'; number: string; model?: string };
export type RouteInfo = { distanceM: number; durationS: number; geometry: [number, number][] };

export type TripResult = {
  id: string;
  departAt: string;
  seatsFree: number;
  womenOnly: boolean;
  fuelShare: number;
  vehicle: Vehicle;
  owner: Profile;
  origin: LatLng;
  destination: Place;
  route: RouteInfo;
  pickupDistanceM: number;
};

export type OwnerRequest = { id: string; tripId: string; status: string; rider: Profile; pickup: LatLng; pickupIsApproximate: boolean; rated: boolean; contactsAlerted: number };
export type MyTrip = {
  id: string;
  departAt: string;
  seatsFree: number;
  seatsTotal: number;
  fuelShare: number;
  fuelShareCap: number;
  status: string;
  vehicle: Vehicle;
  origin: Place;
  destination: Place;
  route: RouteInfo & { source: string };
  requests: OwnerRequest[];
};
export type MyRequest = {
  id: string;
  status: string;
  pickup: Place;
  otp?: string;
  rated: boolean;
  contactsAlerted: number;
  drop?: Place;
  trip: { id: string; status: string; fuelShare: number; departAt: string; destination: Place; vehicle: Vehicle; owner: Profile; route: RouteInfo };
};
export type Contact = { name: string; phone: string; relation?: string };
export type SafetyAlert = { kind: 'started' | 'ended'; to: string; phone: string; body: string; status: string; at: string; requestId: string };
export type FuelEstimate = { distanceM: number; durationS: number; fuelCost: number; perKm: number; suggestedPerSeat: number };
export type PlaceHit = { name: string; address: string; lat: number; lng: number };

export class ApiError extends Error {}

async function call<T>(userId: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(userId ? { 'x-user-id': userId } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.issues?.map((i: { message: string }) => i.message).join(', ');
    throw new ApiError(detail || data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = (userId: string | null) => ({
  places: (q: string, near?: LatLng | null) =>
    call<{ places: PlaceHit[] }>(userId, 'GET', `/places/search?q=${encodeURIComponent(q)}${near ? `&lat=${near.lat}&lng=${near.lng}` : ''}`),
  reverse: (p: LatLng) => call<PlaceHit>(userId, 'GET', `/places/reverse?lat=${p.lat}&lng=${p.lng}`),
  devSignUp: (body: { name: string; gender: 'female' | 'male' | 'other'; phone: string }) =>
    call<Profile & { gender: 'female' | 'male' | 'other' }>(null, 'POST', '/dev/users', body),
  postTrip: (body: { vehicle: Vehicle; origin: Place; destination: Place; departAt: string; seats: number; womenOnly: boolean; fuelShare?: number }) =>
    call<MyTrip>(userId, 'POST', '/trips', body),
  fuelEstimate: (from: LatLng, to: LatLng, vehicle: 'car' | 'bike', seats: number) =>
    call<FuelEstimate>(userId, 'GET', `/trips/fuel-estimate?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}&vehicle=${vehicle}&seats=${seats}`),
  search: (from: LatLng, to: LatLng, womenOnly: boolean) =>
    call<{ trips: TripResult[] }>(
      userId,
      'GET',
      `/trips/search?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}&womenOnly=${womenOnly}`,
    ),
  requestToJoin: (tripId: string, pickup: Place, drop?: Place) => call<MyRequest>(userId, 'POST', `/trips/${tripId}/requests`, { pickup, drop }),
  contacts: () => call<{ contacts: Contact[]; min: number; max: number }>(userId, 'GET', '/me/contacts'),
  saveContacts: (contacts: Contact[]) => call<{ contacts: Contact[] }>(userId, 'PUT', '/me/contacts', { contacts }),
  alerts: () => call<{ smsBackend: string; alerts: SafetyAlert[] }>(userId, 'GET', '/me/alerts'),
  myTrips: () => call<{ trips: MyTrip[] }>(userId, 'GET', '/trips/mine'),
  myRequests: () => call<{ requests: MyRequest[] }>(userId, 'GET', '/requests/mine'),
  accept: (id: string) => call<OwnerRequest>(userId, 'POST', `/requests/${id}/accept`),
  decline: (id: string) => call<OwnerRequest>(userId, 'POST', `/requests/${id}/decline`),
  verifyOtp: (id: string, otp: string) => call<OwnerRequest>(userId, 'POST', `/requests/${id}/verify-otp`, { otp }),
  completeTrip: (id: string) => call<MyTrip>(userId, 'POST', `/trips/${id}/complete`),
  cancelTrip: (id: string) => call<MyTrip>(userId, 'POST', `/trips/${id}/cancel`),
  rate: (id: string, stars: number) => call<{ ok: true }>(userId, 'POST', `/requests/${id}/rate`, { stars }),
  cancel: (id: string) => call<MyRequest>(userId, 'POST', `/requests/${id}/cancel`),
});

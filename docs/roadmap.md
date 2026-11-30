# Roadmap

Built in this starter:

- [x] Post a trip (car or bike, seats, departure time, women-only)
- [x] Route from self-hosted OSRM, straight-line fallback in dev
- [x] Search trips that pass near the rider's pickup and end near their drop
- [x] Request to join; approximate pickup until accepted
- [x] Accept / decline; 4-digit OTP at pickup; trip starts only after the OTP
- [x] Emergency contacts (3-5) get trip-start and trip-end messages with a trip link (SMS sender stubbed)
- [x] Fuel-cost split: suggested per-seat share, capped at real fuel cost, paid directly

Next, roughly in order:

1. **Geo queries**: GeoDjango + PostGIS (route matching with `ST_DWithin` on route lines instead of in Python).
2. **Login**: phone OTP, sessions. Remove `x-user-id` dev auth.
3. **Verification**: owners: driving licence + RC + selfie; riders: ID + selfie.
   Look at DigiLocker for licence/RC. Store as little as possible (DPDP Act).
4. **Emergency contacts** (1–3) and **trip-start SMS** sent from the user's own phone,
   with co-traveller, vehicle number, route, ETA and a tracking link.
5. **Live tracking** + "Are you OK?" check when off-route or stopped too long;
   alert contacts if no reply.
6. **SOS**: one tap, call 112, plain-SMS fallback on weak signal.
7. **Trip end**: "Reached safely" for both, missed check-in alert, two-way ratings.
8. **Masked calling**, quick bans for serious reports, helmet confirmation for bikes.
9. **Repeating trips** and the one-tap "I'm leaving now".
10. **Retention**: delete live location a few days after the trip.
11. **Motivation without money**: badges, CO2-saved stats, employer perks such as
    reserved parking. No per-ride coupons or points.

Pilot: one office, college campus or residential society.

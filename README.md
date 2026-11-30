# Sahyatri (सहयात्री, "co-traveller")

An open-source car and bike pooling app for India. Owners share empty seats on trips
they are already making, and riders chip in for **fuel only**: the app suggests each
rider's share of the fuel cost and never lets an owner ask more. No fares, no profit,
no commission, no in-app payments (riders pay the owner directly by cash or UPI).
The focus is safety.

> **Status: early starter.** The post-trip → request-to-join → accept → OTP-at-pickup
> flow works end to end against a dev API, with emergency-contact alerts, fuel split
> and ratings. ID verification, real login, real SMS delivery and live tracking are
> not built yet. Don't use this with real
> riders yet.

## Why fuel-split only, and open source

- In India, carrying people in a private (white-plate) vehicle "for hire or reward"
  needs a commercial permit. Sahyatri keeps money to **sharing the fuel cost**: the
  suggested share is the trip's fuel cost split between the owner and every free seat
  (rounded up to ₹5), and it is also a hard cap on the server. An owner can ask less
  or nothing, never more, so even a full car only covers its fuel. The app takes no
  commission and handles no payments, and should not add per-ride coupons or points.
  Get this model checked by a lawyer before a pilot (see [docs/legal.md](docs/legal.md)).
- Fuel rates are settings: `FUEL_COST_PER_KM_CAR` (default ₹7) and
  `FUEL_COST_PER_KM_BIKE` (default ₹2.5).
- AGPL-3.0 lets anyone check the code for safety and privacy, lets volunteers
  contribute, and means nobody can take it closed, including as a hosted service.

## What's in this repo

| Folder | What it is |
| --- | --- |
| `app/` | Mobile app: Expo (React Native) + TypeScript, MapLibre map on OpenStreetMap tiles |
| `server/` | API: Python 3.13 + Django 6.1 + Django REST Framework, PostgreSQL (SQLite for quick local runs) |
| `routing/` | Self-hosted OSRM routing on India OpenStreetMap data (Docker) |
| `docs/` | Product notes, safety design, legal notes |

## Why this stack

- **Expo / React Native**: one TypeScript codebase for Android (most Indian users) and
  iOS. Huge community, so volunteers can pick it up quickly. Native access we need
  later: sending SMS from the user's own phone, background location, push.
- **MapLibre + OpenStreetMap** instead of Google Maps: no API key, no per-request bill,
  open data. Tiles come from [OpenFreeMap](https://openfreemap.org) (free, no key) and
  can be self-hosted later.
- **OSRM** for routes: runs on one small server, fast, open source. Valhalla is a
  drop-in alternative (see `routing/README.md`).
- **Django + Django REST Framework** on the server: the most popular Python web stack,
  with a built-in admin panel (handy for reviewing reports and banning users quickly),
  migrations, and solid security defaults. Data lives in PostgreSQL; GeoDjango + PostGIS
  can take over route matching when trip numbers grow.

All of these are free and can run on a single small cloud machine.

## See it working

![The flow, step by step](docs/screenshots/flow-overview.png)

### Fastest: in your browser (5 minutes, no phone needed)

You need Python 3.12+ and Node.js 22+.

```bash
# Terminal 1: API
cd server
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8000

# Terminal 2: app in the browser
cd app
npm install
EXPO_PUBLIC_API_URL=http://localhost:8000 npm run web
```

Open the page it prints. Sign in as an owner, offer a ride, then open a second
browser window (or a private window) to sign in as a rider. The browser version
uses the same screens and the same OpenStreetMap map as the phone app.

### On your Android phone

Expo Go won't work, because the map uses MapLibre, which needs its own native
build. The simplest way is a free cloud build that gives you an APK:

1. Make a free account at [expo.dev](https://expo.dev/signup).
2. Run the API on your computer as above, and find your computer's Wi-Fi IP
   (e.g. `192.168.1.20`). Phone and computer must be on the same Wi-Fi.
3. Build:
   ```bash
   cd app
   npm install
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8000 npx eas-cli@latest build -p android --profile preview
   ```
   It asks you to log in and to create the project on first run. After about
   15 minutes it prints a link and QR code to the APK.
4. Open the link on your phone, install the APK (allow "install unknown apps"),
   and try the flow. Use a second phone, or "Switch user", for the rider side.

With Android Studio installed you can skip the cloud: plug in the phone with USB
debugging on and run `npm run android`.

## Run it locally (full stack)

You need Docker, Python 3.12+, Node.js 22+ (for the app), and Android Studio (for an emulator) or an Android phone.

```bash
# 1. Routing data (once; downloads ~1 GB of map data for western India)
./routing/prepare.sh western-zone

# 2. Router + PostgreSQL + API
docker compose up -d
curl http://localhost:8000/health

# Or the API alone, without Docker (SQLite; routes fall back to straight lines):
cd server
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8000

# 3. App (MapLibre needs a development build; it does not run in Expo Go)
cd app && npm install && cp .env.example .env
npm run android
```

Try the flow with two emulators/phones, or by switching user on the home screen:

1. Sign in as a woman owner. On the home screen pick **Offer a ride**, tap
   **Where are you driving?**, search a place (or set it on the map), add a vehicle
   number like `GJ01AB1234` and check the suggested fuel share (lower it or set it to free if you like) and tap **Offer ride**.
2. Switch user (menu, top left) and sign in as a rider. Tap **Where to?**, pick a
   drop near the owner's destination, choose the ride and tap **Request ride**.
3. As the owner, the trip screen shows the request with an *approximate* pickup.
   Accept. The exact pickup appears.
4. As the rider, the 4-digit pickup code appears, with the number plate to check.
5. As the owner, type the code. The trip starts only with the right code
   (5 wrong tries locks it). Tap **End trip** at the destination.
6. The rider pays the fuel share to the owner directly, and you rate each other (1 to 5 stars).

## Emergency contacts

Every user adds 3 to 5 emergency contacts before they can offer or take a ride. When
the owner enters a rider's pickup code (the trip starts), every contact of **both**
people gets a message: who they're with, the vehicle number and model, pickup and drop,
and a link to a trip page. They get another message when the owner ends the trip.

`SMS_BACKEND=log` (the default) only writes the messages to the server log and the
app's "contacts alerted" card, so nothing is sent while testing. `SMS_BACKEND=twilio`
with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` sends real SMS; for
India, an Indian gateway with DLT-registered templates is the better long-term choice
(add it in `server/rides/notify.py`).

## Tests

```bash
cd server && python manage.py test rides   # API flow and rules
cd app && npm run typecheck
```

## API (dev)

Auth is a placeholder: send `x-user-id` with an id from `POST /dev/users`.
`/dev/users` and the header are disabled when `DJANGO_DEBUG=false` (or `DEV_AUTH=false`).
The Django admin is at `/admin/` (`python manage.py createsuperuser` first).

| Method | Path | Who | What |
| --- | --- | --- | --- |
| POST | `/dev/users` | anyone | Create a pre-verified test user |
| POST | `/trips` | owner | Post a trip (route computed by OSRM) |
| GET | `/trips/fuel-estimate?fromLat&fromLng&toLat&toLng&vehicle&seats` | owner | Fuel cost and suggested (maximum) per-seat share |
| GET | `/trips/search?fromLat&fromLng&toLat&toLng[&radiusKm&womenOnly]` | rider | Trips passing near you |
| GET | `/trips/mine` | owner | Your trips with their requests |
| POST | `/trips/:id/requests` | rider | Ask to join, with your pickup point |
| GET | `/trips/:id/requests` | owner | Requests on your trip |
| GET | `/requests/mine` | rider | Your requests, with the OTP once accepted |
| POST | `/requests/:id/accept` / `decline` | owner | Decide |
| POST | `/requests/:id/verify-otp` | owner | Enter the rider's code at pickup |
| POST | `/requests/:id/cancel` | rider | Withdraw; frees the seat |
| POST | `/trips/:id/complete` | owner | End the trip; riders who never boarded are released |
| POST | `/trips/:id/cancel` | owner | Cancel before it starts; riders are released |
| POST | `/requests/:id/rate` | rider or owner | Rate each other 1-5 stars, once, after a completed trip |
| GET / PUT | `/me/contacts` | anyone | Your 3-5 emergency contacts (needed before offering or requesting) |
| GET | `/me/alerts` | anyone | Messages sent to your contacts |
| GET | `/share/:token` | public | Trip page for emergency contacts (link in their message) |
| GET | `/places/search?q&lat&lng` | anyone signed in | Place search for "Where to?" (OpenStreetMap Photon, offline fallback) |
| GET | `/places/reverse?lat&lng` | anyone signed in | Name for a point picked on the map |

Rules already enforced: bikes have exactly 1 seat; Indian registration number format;
fuel share can't exceed the fuel cost split with a full car;
women-only trips can only be posted by women and are hidden from and closed to men;
no phone numbers in any response; exact pickup hidden until accepted; owner never
sees the OTP; no joining your own trip or the same trip twice.

## Roadmap

See [docs/roadmap.md](docs/roadmap.md). Next up: PostgreSQL + PostGIS, phone-OTP login,
emergency contacts and trip-start SMS.

## Legal (not legal advice)

See [docs/legal.md](docs/legal.md). Short version: get a one-time lawyer's opinion on
whether the app counts as an "aggregator" under the Motor Vehicles Act, and design for
the DPDP Act from day one.

## Licence

[AGPL-3.0-only](LICENSE). Map data © OpenStreetMap contributors (ODbL).

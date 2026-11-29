# Self-hosted routing (OSRM)

Sahyatri never calls Google Maps. Routes come from our own
[OSRM](https://project-osrm.org/) server running on OpenStreetMap data.

## Set up (once)

Needs Docker and about 4 GB free RAM for one zone.

```bash
./routing/prepare.sh western-zone   # or northern-zone, southern-zone, ..., india
docker compose up -d osrm
curl "http://localhost:5000/route/v1/driving/72.5714,23.0225;72.5100,23.0120?overview=false"
```

The last command should print JSON with `"code":"Ok"`.

Refresh the map data every few weeks by running `prepare.sh` again and
restarting the `osrm` container.

## Notes

- **Algorithm**: MLD (`osrm-partition` + `osrm-customize`). It's slower per query than CH but
  lets us tweak traffic weights later without reprocessing the whole map.
- **Bikes** use the car profile for now. A motorbike profile (allowing narrow lanes,
  banning expressways where two-wheelers are not allowed) is a good first contribution.
- **Valhalla** is a drop-in alternative if we need things OSRM can't do
  (time-dependent routing, isochrones). The API only touches routing through
  `server/rides/routing.py`, so swapping is one file.
- **Licence**: map data © OpenStreetMap contributors, ODbL. The app shows this attribution on the map.

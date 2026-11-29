#!/usr/bin/env bash
# Downloads an India OpenStreetMap extract and builds OSRM routing data from it.
# Usage: ./routing/prepare.sh [region]
#   region: a Geofabrik India zone, default "western-zone" (Gujarat, Maharashtra, Goa, ...).
#   Others: northern-zone, southern-zone, eastern-zone, central-zone, north-eastern-zone.
#   Use "india" for the whole country (needs ~16 GB RAM and an hour or more).
set -euo pipefail

REGION="${1:-western-zone}"
OSRM_IMAGE="${OSRM_IMAGE:-ghcr.io/project-osrm/osrm-backend:v5.27.1}"
DATA_DIR="$(cd "$(dirname "$0")" && pwd)/data"
mkdir -p "$DATA_DIR"

if [[ "$REGION" == "india" ]]; then
  URL="https://download.geofabrik.de/asia/india-latest.osm.pbf"
else
  URL="https://download.geofabrik.de/asia/india/${REGION}-latest.osm.pbf"
fi
PBF="$DATA_DIR/region.osm.pbf"

echo "==> Downloading $URL"
curl -fL --retry 3 -o "$PBF" "$URL"

run() { docker run --rm -t -v "$DATA_DIR:/data" "$OSRM_IMAGE" "$@"; }

# Car profile for both cars and motorbikes. OSRM's bicycle profile is for pedal cycles.
echo "==> osrm-extract";   run osrm-extract -p /opt/car.lua /data/region.osm.pbf
echo "==> osrm-partition"; run osrm-partition /data/region.osrm
echo "==> osrm-customize"; run osrm-customize /data/region.osrm

echo "==> Done. Start the router with: docker compose up -d osrm"

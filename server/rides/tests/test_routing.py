import io
import json
from unittest import mock

from django.test import SimpleTestCase, override_settings

from rides.routing import get_route

A = (23.0225, 72.5714)
B = (23.012, 72.51)


@override_settings(OSRM_URL="http://osrm:5000/")
class OsrmTests(SimpleTestCase):
    def test_parses_osrm_response(self):
        body = {"code": "Ok", "routes": [{"distance": 7400, "duration": 900, "geometry": {"coordinates": [[72.5714, 23.0225], [72.54, 23.018], [72.51, 23.012]]}}]}
        with mock.patch("rides.routing.urllib.request.urlopen", return_value=io.BytesIO(json.dumps(body).encode())) as m:
            r = get_route(A, B, "car")
        self.assertEqual(m.call_args.args[0], "http://osrm:5000/route/v1/driving/72.5714,23.0225;72.51,23.012?overview=full&geometries=geojson")
        self.assertEqual((r.distance_m, r.duration_s, r.source, len(r.geometry)), (7400, 900, "osrm", 3))

    def test_falls_back_to_straight_line(self):
        with mock.patch("rides.routing.urllib.request.urlopen", side_effect=OSError("ECONNREFUSED")), self.assertLogs("rides.routing", "WARNING"):
            r = get_route(A, B, "bike")
        self.assertEqual(r.source, "straight-line")
        self.assertGreater(r.distance_m, 6000)

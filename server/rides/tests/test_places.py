from django.test import override_settings
from rest_framework.test import APITestCase


@override_settings(PHOTON_URL="")
class Places(APITestCase):
    def setUp(self):
        res = self.client.post("/dev/users", {"name": "Asha", "gender": "female", "phone": "+919800000000"}, format="json")
        self.h = {"x-user-id": res.json()["id"]}

    def test_search_built_in(self):
        res = self.client.get("/places/search", {"q": "iim", "lat": 23.02, "lng": 72.57}, headers=self.h)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["places"][0]["name"], "IIM Ahmedabad")

    def test_short_query_is_empty(self):
        self.assertEqual(self.client.get("/places/search", {"q": "i"}, headers=self.h).json(), {"places": []})

    def test_needs_user(self):
        self.assertIn(self.client.get("/places/search", {"q": "iim"}).status_code, (401, 403))

    def test_reverse(self):
        res = self.client.get("/places/reverse", {"lat": 23.0329, "lng": 72.5294}, headers=self.h)
        self.assertEqual(res.json()["name"], "Near IIM Ahmedabad")
        far = self.client.get("/places/reverse", {"lat": 23.5, "lng": 72.0}, headers=self.h)
        self.assertEqual(far.json()["name"], "Pinned location")

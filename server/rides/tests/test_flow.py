from datetime import datetime
from unittest import mock
from zoneinfo import ZoneInfo

from rest_framework.test import APITestCase

from rides import routing
from rides.geo import approximate

IST = ZoneInfo("Asia/Kolkata")
# Ahmedabad: office -> Prahlad Nagar, rider joins on the way.
OFFICE = {"lat": 23.0225, "lng": 72.5714, "label": "Office"}
HOME = {"lat": 23.0120, "lng": 72.5100, "label": "Prahlad Nagar"}
PICKUP = {"lat": 23.0180, "lng": 72.5420}
NOW = datetime(2026, 12, 1, 9, 0, tzinfo=IST)
LATER = "2026-12-01T18:30:00+05:30"
CONTACTS = [
    {"name": "Mom", "phone": "+91 98250 00001", "relation": "Mother"},
    {"name": "Dev", "phone": "9825000002"},
    {"name": "Neha", "phone": "+919825000003"},
]
SEARCH = {"fromLat": PICKUP["lat"], "fromLng": PICKUP["lng"], "toLat": HOME["lat"], "toLng": HOME["lng"]}


def car(**extra):
    return {"vehicle": {"type": "car", "number": "GJ 01 AB 1234"}, "origin": OFFICE, "destination": HOME, "departAt": LATER, "seats": 3, **extra}


class Base(APITestCase):
    def setUp(self):
        patches = [
            mock.patch("rides.views.now", return_value=NOW),
            mock.patch("rides.views.routing.get_route", side_effect=lambda a, b, v: routing.straight_line(a, b)),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def user(self, name, gender, contacts=True):
        res = self.client.post("/dev/users", {"name": name, "gender": gender, "phone": "+919800000000"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertNotIn("phone", res.json())
        uid = res.json()["id"]
        if contacts:
            ok = self.call("put", "/me/contacts", uid, {"contacts": CONTACTS})
            self.assertEqual(ok.status_code, 200, ok.content)
        return uid

    def call(self, method, path, user=None, data=None):
        headers = {"x-user-id": user} if user else {}
        fn = getattr(self.client, method)
        if method == "get":
            return fn(path, data or {}, headers=headers)
        return fn(path, data or {}, format="json", headers=headers)

    def otp_for(self, rider):
        return self.call("get", "/requests/mine", rider).json()["requests"][0]["otp"]


class HappyPath(Base):
    def test_post_request_accept_otp(self):
        owner = self.user("Asha", "female")
        rider = self.user("Ravi", "male")

        trip = self.call("post", "/trips", owner, car())
        self.assertEqual(trip.status_code, 201, trip.content)
        self.assertEqual(trip.json()["vehicle"]["number"], "GJ01AB1234")
        self.assertEqual(trip.json()["seatsFree"], 3)

        found = self.call("get", "/trips/search", rider, SEARCH).json()["trips"]
        self.assertEqual(len(found), 1)
        t = found[0]
        self.assertEqual(t["owner"]["name"], "Asha")
        self.assertNotIn("phone", t["owner"])
        self.assertEqual(t["vehicle"]["number"], "GJ01AB1234")
        self.assertEqual(t["origin"], approximate(OFFICE["lat"], OFFICE["lng"]))

        jr = self.call("post", f"/trips/{t['id']}/requests", rider, {"pickup": PICKUP})
        self.assertEqual(jr.status_code, 201, jr.content)
        self.assertEqual(jr.json()["status"], "pending")
        self.assertNotIn("otp", jr.json())
        jr_id = jr.json()["id"]

        # Owner sees only the approximate pickup before accepting.
        pending = self.call("get", f"/trips/{t['id']}/requests", owner).json()["requests"][0]
        self.assertEqual(pending["pickup"], approximate(PICKUP["lat"], PICKUP["lng"]))
        self.assertTrue(pending["pickupIsApproximate"])

        accepted = self.call("post", f"/requests/{jr_id}/accept", owner)
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.json()["pickup"], PICKUP)
        self.assertNotIn("otp", accepted.json())  # owner never sees the code

        otp = self.otp_for(rider)
        self.assertRegex(otp, r"^\d{4}$")
        wrong = "1111" if otp == "0000" else "0000"
        self.assertEqual(self.call("post", f"/requests/{jr_id}/verify-otp", owner, {"otp": wrong}).status_code, 400)
        ok = self.call("post", f"/requests/{jr_id}/verify-otp", owner, {"otp": otp})
        self.assertEqual(ok.json()["status"], "boarded")

        mine = self.call("get", "/trips/mine", owner).json()["trips"][0]
        self.assertEqual(mine["status"], "in_progress")
        self.assertEqual(mine["seatsFree"], 2)


class Rules(Base):
    def test_bike_has_one_seat(self):
        owner = self.user("Asha", "female")
        res = self.call("post", "/trips", owner, car(vehicle={"type": "bike", "number": "GJ01AB1234"}, seats=2))
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["issues"][0]["path"], "seats")

    def test_bad_registration_number(self):
        owner = self.user("Asha", "female")
        res = self.call("post", "/trips", owner, car(vehicle={"type": "car", "number": "HELLO"}))
        self.assertEqual(res.status_code, 400)

    def test_bh_series_number_is_accepted(self):
        owner = self.user("Asha", "female")
        res = self.call("post", "/trips", owner, car(vehicle={"type": "car", "number": "22 BH 1234 AA"}))
        self.assertEqual(res.status_code, 201, res.content)

    def test_departure_in_past(self):
        owner = self.user("Asha", "female")
        self.assertEqual(self.call("post", "/trips", owner, car(departAt="2026-12-01T08:00:00+05:30")).status_code, 400)

    def test_women_only(self):
        woman = self.user("Asha", "female")
        man = self.user("Ravi", "male")
        rider = self.user("Meera", "female")

        self.assertEqual(self.call("post", "/trips", man, car(womenOnly=True)).status_code, 403)
        trip = self.call("post", "/trips", woman, car(womenOnly=True)).json()

        self.assertEqual(self.call("get", "/trips/search", man, SEARCH).json()["trips"], [])
        self.assertEqual(len(self.call("get", "/trips/search", rider, {**SEARCH, "womenOnly": "true"}).json()["trips"]), 1)
        self.assertEqual(self.call("post", f"/trips/{trip['id']}/requests", man, {"pickup": PICKUP}).status_code, 403)

    def test_far_away_trip_does_not_match(self):
        owner = self.user("Asha", "female")
        rider = self.user("Ravi", "male")
        self.call("post", "/trips", owner, car())
        res = self.call("get", "/trips/search", rider, {**SEARCH, "fromLat": 23.1, "fromLng": 72.6})
        self.assertEqual(res.json()["trips"], [])

    def test_seats_run_out_and_cancel_frees_one(self):
        owner = self.user("Asha", "female")
        r1 = self.user("Ravi", "male")
        r2 = self.user("Meera", "female")
        trip = self.call("post", "/trips", owner, car(seats=1)).json()
        a = self.call("post", f"/trips/{trip['id']}/requests", r1, {"pickup": PICKUP}).json()
        b = self.call("post", f"/trips/{trip['id']}/requests", r2, {"pickup": PICKUP}).json()
        self.assertEqual(self.call("post", f"/requests/{a['id']}/accept", owner).status_code, 200)
        self.assertEqual(self.call("post", f"/requests/{b['id']}/accept", owner).status_code, 409)

        self.assertEqual(self.call("post", f"/requests/{a['id']}/cancel", r1).status_code, 200)
        self.assertEqual(self.call("post", f"/requests/{b['id']}/accept", owner).status_code, 200)

    def test_duplicates_own_trip_and_strangers(self):
        owner = self.user("Asha", "female")
        rider = self.user("Ravi", "male")
        other = self.user("Kiran", "other")
        trip = self.call("post", "/trips", owner, car()).json()
        jr = self.call("post", f"/trips/{trip['id']}/requests", rider, {"pickup": PICKUP}).json()
        self.assertEqual(self.call("post", f"/trips/{trip['id']}/requests", rider, {"pickup": PICKUP}).status_code, 409)
        self.assertEqual(self.call("post", f"/trips/{trip['id']}/requests", owner, {"pickup": PICKUP}).status_code, 400)
        self.assertEqual(self.call("post", f"/requests/{jr['id']}/accept", other).status_code, 403)
        self.assertEqual(self.call("get", f"/trips/{trip['id']}/requests", other).status_code, 403)
        self.assertEqual(self.call("post", f"/requests/{jr['id']}/cancel", other).status_code, 403)

    def test_auth_required(self):
        self.assertEqual(self.call("get", "/trips/mine").status_code, 401)
        self.assertEqual(self.call("get", "/trips/mine", "not-a-uuid").status_code, 401)

    def test_otp_locks_after_five_wrong_codes(self):
        owner = self.user("Asha", "female")
        rider = self.user("Ravi", "male")
        trip = self.call("post", "/trips", owner, car()).json()
        jr = self.call("post", f"/trips/{trip['id']}/requests", rider, {"pickup": PICKUP}).json()
        self.call("post", f"/requests/{jr['id']}/accept", owner)
        otp = self.otp_for(rider)
        wrong = "1111" if otp == "0000" else "0000"
        for _ in range(5):
            self.assertEqual(self.call("post", f"/requests/{jr['id']}/verify-otp", owner, {"otp": wrong}).status_code, 400)
        self.assertEqual(self.call("post", f"/requests/{jr['id']}/verify-otp", owner, {"otp": otp}).status_code, 423)

    def test_cancel_hides_otp(self):
        owner = self.user("Asha", "female")
        rider = self.user("Ravi", "male")
        trip = self.call("post", "/trips", owner, car()).json()
        jr = self.call("post", f"/trips/{trip['id']}/requests", rider, {"pickup": PICKUP}).json()
        self.call("post", f"/requests/{jr['id']}/accept", owner)
        res = self.call("post", f"/requests/{jr['id']}/cancel", rider).json()
        self.assertEqual(res["status"], "cancelled")
        self.assertNotIn("otp", res)
        self.assertEqual(self.call("get", "/trips/mine", owner).json()["trips"][0]["seatsFree"], 3)


class TripEnd(Base):
    def setUp(self):
        super().setUp()
        self.owner = self.user("Asha", "female")
        self.rider = self.user("Ravi", "male")
        self.trip = self.call("post", "/trips", self.owner, car()).json()["id"]
        self.req = self.call("post", f"/trips/{self.trip}/requests", self.rider, {"pickup": PICKUP}).json()["id"]

    def test_complete_after_boarding(self):
        self.call("post", f"/requests/{self.req}/accept", self.owner)
        self.call("post", f"/requests/{self.req}/verify-otp", self.owner, {"otp": self.otp_for(self.rider)})
        res = self.call("post", f"/trips/{self.trip}/complete", self.owner)
        self.assertEqual(res.json()["status"], "completed")
        mine = self.call("get", "/requests/mine", self.rider).json()["requests"][0]
        self.assertEqual(mine["status"], "boarded")
        self.assertEqual(mine["trip"]["status"], "completed")

    def test_cancel_releases_riders(self):
        self.call("post", f"/requests/{self.req}/accept", self.owner)
        res = self.call("post", f"/trips/{self.trip}/cancel", self.owner)
        self.assertEqual(res.json()["status"], "cancelled")
        mine = self.call("get", "/requests/mine", self.rider).json()["requests"][0]
        self.assertEqual(mine["status"], "cancelled")
        self.assertNotIn("otp", mine)

    def test_only_owner(self):
        self.assertEqual(self.call("post", f"/trips/{self.trip}/cancel", self.rider).status_code, 403)
        self.assertEqual(self.call("post", f"/trips/{self.trip}/complete", self.rider).status_code, 403)

    def test_cannot_cancel_started_trip(self):
        self.call("post", f"/requests/{self.req}/accept", self.owner)
        self.call("post", f"/requests/{self.req}/verify-otp", self.owner, {"otp": self.otp_for(self.rider)})
        self.assertEqual(self.call("post", f"/trips/{self.trip}/cancel", self.owner).status_code, 409)


class Ratings(TripEnd):
    def finish(self):
        self.call("post", f"/requests/{self.req}/accept", self.owner)
        self.call("post", f"/requests/{self.req}/verify-otp", self.owner, {"otp": self.otp_for(self.rider)})
        self.call("post", f"/trips/{self.trip}/complete", self.owner)

    def test_rate_each_other_once(self):
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", self.rider, {"stars": 5}).status_code, 409)
        self.finish()
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", self.rider, {"stars": 5}).status_code, 200)
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", self.rider, {"stars": 4}).status_code, 409)
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", self.owner, {"stars": 4}).status_code, 200)
        mine = self.call("get", "/requests/mine", self.rider).json()["requests"][0]
        self.assertTrue(mine["rated"])
        self.assertEqual(mine["trip"]["owner"]["ratingAvg"], 5.0)
        self.assertEqual(mine["trip"]["owner"]["ratingCount"], 1)

    def test_bad_stars_and_strangers(self):
        self.finish()
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", self.rider, {"stars": 6}).status_code, 400)
        other = self.user("Meera", "female")
        self.assertEqual(self.call("post", f"/requests/{self.req}/rate", other, {"stars": 3}).status_code, 403)


class FuelShare(Base):
    def setUp(self):
        super().setUp()
        self.owner = self.user("Asha", "female")
        self.rider = self.user("Ravi", "male")

    def test_suggested_by_default_and_shown_to_rider(self):
        t = self.call("post", "/trips", self.owner, car()).json()
        # ~6.5 km straight line * ₹7/km / (3 seats + owner), rounded up to ₹5
        self.assertGreater(t["fuelShareCap"], 0)
        self.assertEqual(t["fuelShare"], t["fuelShareCap"])
        self.assertEqual(t["fuelShare"] % 5, 0)
        found = self.call("get", "/trips/search", self.rider, SEARCH).json()["trips"][0]
        self.assertEqual(found["fuelShare"], t["fuelShare"])
        req = self.call("post", f"/trips/{t['id']}/requests", self.rider, {"pickup": PICKUP}).json()
        self.assertEqual(req["trip"]["fuelShare"], t["fuelShare"])

    def test_owner_can_lower_or_waive_but_not_exceed(self):
        cap = self.call("post", "/trips", self.owner, car()).json()["fuelShareCap"]
        self.assertEqual(self.call("post", "/trips", self.owner, car(fuelShare=0)).json()["fuelShare"], 0)
        self.assertEqual(self.call("post", "/trips", self.owner, car(fuelShare=cap - 5)).json()["fuelShare"], cap - 5)
        res = self.call("post", "/trips", self.owner, car(fuelShare=cap + 5))
        self.assertEqual(res.status_code, 400)
        self.assertIn("at most", res.content.decode())

    def test_estimate_matches_post(self):
        q = {"fromLat": OFFICE["lat"], "fromLng": OFFICE["lng"], "toLat": HOME["lat"], "toLng": HOME["lng"], "vehicle": "car", "seats": 3}
        est = self.call("get", "/trips/fuel-estimate", self.owner, q).json()
        self.assertEqual(est["suggestedPerSeat"], self.call("post", "/trips", self.owner, car()).json()["fuelShareCap"])
        bike = self.call("get", "/trips/fuel-estimate", self.owner, {**q, "vehicle": "bike", "seats": 1}).json()
        self.assertLess(bike["fuelCost"], est["fuelCost"])



class EmergencyContacts(Base):
    def test_needed_before_offering_or_requesting(self):
        owner = self.user("Asha", "female", contacts=False)
        res = self.call("post", "/trips", owner, car())
        self.assertEqual(res.status_code, 403)
        self.assertIn("emergency contacts", res.content.decode())
        self.call("put", "/me/contacts", owner, {"contacts": CONTACTS})
        trip = self.call("post", "/trips", owner, car()).json()["id"]
        rider = self.user("Ravi", "male", contacts=False)
        self.assertEqual(self.call("post", f"/trips/{trip}/requests", rider, {"pickup": PICKUP}).status_code, 403)

    def test_list_rules(self):
        u = self.user("Asha", "female", contacts=False)
        self.assertEqual(self.call("put", "/me/contacts", u, {"contacts": CONTACTS[:2]}).status_code, 400)
        self.assertEqual(self.call("put", "/me/contacts", u, {"contacts": CONTACTS + [CONTACTS[0]]}).status_code, 400)
        bad = [{**CONTACTS[0], "phone": "12345"}, *CONTACTS[1:]]
        self.assertEqual(self.call("put", "/me/contacts", u, {"contacts": bad}).status_code, 400)
        res = self.call("put", "/me/contacts", u, {"contacts": CONTACTS}).json()
        self.assertEqual([c["phone"] for c in res["contacts"]], ["+919825000001", "+919825000002", "+919825000003"])
        self.assertEqual(len(self.call("get", "/me/contacts", u).json()["contacts"]), 3)

    def test_contacts_get_trip_start_and_end(self):
        owner = self.user("Asha Patel", "female")
        rider = self.user("Ravi Shah", "male")
        trip = self.call("post", "/trips", owner, car()).json()["id"]
        drop = {"lat": 23.013, "lng": 72.512, "label": "Prahlad Nagar Garden"}
        req = self.call("post", f"/trips/{trip}/requests", rider, {"pickup": {**PICKUP, "label": "Law Garden"}, "drop": drop}).json()["id"]
        self.call("post", f"/requests/{req}/accept", owner)
        self.assertEqual(self.call("get", "/me/alerts", rider).json()["alerts"], [])
        res = self.call("post", f"/requests/{req}/verify-otp", owner, {"otp": self.otp_for(rider)})
        self.assertEqual(res.json()["contactsAlerted"], 3)

        alerts = self.call("get", "/me/alerts", rider).json()["alerts"]
        self.assertEqual(len(alerts), 3)
        body = alerts[0]["body"]
        for part in ("Ravi Shah started a trip", "driven by Asha Patel", "GJ01AB1234", "Pickup: Law Garden", "Drop: Prahlad Nagar Garden", "/share/"):
            self.assertIn(part, body)
        self.assertEqual(alerts[0]["status"], "logged")
        owner_alerts = self.call("get", "/me/alerts", owner).json()["alerts"]
        self.assertIn("carrying Ravi Shah", owner_alerts[0]["body"])
        mine = self.call("get", "/requests/mine", rider).json()["requests"][0]
        self.assertEqual(mine["contactsAlerted"], 3)

        # Public trip page works without login and shows no phone numbers.
        link = body.split("Follow the trip: ")[1].split()[0]
        page = self.client.get(link.replace("http://testserver", ""))
        self.assertEqual(page.status_code, 200)
        html = page.content.decode()
        self.assertIn("On the trip now", html)
        self.assertIn("GJ01AB1234", html)
        self.assertNotIn("98250", html)
        self.assertEqual(self.client.get("/share/not-a-token").status_code, 404)

        with self.captureOnCommitCallbacks(execute=True):
            self.call("post", f"/trips/{trip}/complete", owner)
        ended = [a for a in self.call("get", "/me/alerts", rider).json()["alerts"] if a["kind"] == "ended"]
        self.assertEqual(len(ended), 3)
        self.assertIn("marked ended", ended[0]["body"])
        self.assertIn("Trip ended", self.client.get(link.replace("http://testserver", "")).content.decode())

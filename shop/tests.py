import json
from pathlib import Path
from struct import iter_unpack, unpack_from
from io import BytesIO
from tempfile import TemporaryDirectory

from PIL import Image

from django.contrib.auth import get_user_model
from django.contrib.staticfiles import finders
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse

from .models import Order, Product


class ShopTests(TestCase):
    def test_starter_collection(self):
        products = self.client.get("/").context["products"]
        self.assertEqual(len(products), 55)
        self.assertEqual(len(set(p["photos"][0] for p in products)), 55)
        for p in products:
            self.assertTrue(finders.find(f'images/{p["sample"]}.webp'))
        self.assertEqual({p["category"] for p in products}, {"Fashion", "Electronics", "Mobiles"})

    def test_studio_assets_and_cache_version(self):
        page = self.client.get("/")
        self.assertContains(page, f"store.js?v={page.context['revision']}")
        for name in ("figure", "hair", "lashes", "iris", "m-figure", "m-hair",
                     "m-lashes", "m-iris", "m-tee", "m-jeans", "m-shoe",
                     "m-shirt", "m-polo", "m-sweater", "m-jacket"):
            self.assertTrue(finders.find(f"{name}.bin"))
        for name in ("m-jeans", "m-shoe", "silk", "denim", "floral", "eyelet"):
            self.assertTrue(finders.find(f"{name}.webp"))

    def test_blender_exports(self):
        meshes = ["shoes", "m-jeans", "m-tee"]
        meshes += [prefix + part for prefix in ("", "m-")
                   for part in ("figure", "iris", "groom", "coiffure")]
        meshes += [f"{part}-{n}" for n in range(10, 19) for part in ("bodice", "skirt")]
        for name in meshes:
            with self.subTest(mesh=name):
                data = Path(finders.find(f"atelier/{name}.bin")).read_bytes()
                count, = unpack_from("<I", data)
                self.assertTrue(0 < count <= 65536)
                offset = 4 + count * (14 if name.endswith(("figure", "iris", "groom", "coiffure")) else 10)
                self.assertGreater(len(data), offset)
                self.assertEqual((len(data) - offset) % 6, 0)
                self.assertLess(max(i for i, in iter_unpack("<H", data[offset:])), count)
                if name.startswith("skirt-"):
                    self.assertEqual(count, 145 * 49)
                    for row in range(49):
                        start = 4 + row * 145 * 6
                        end = start + 144 * 6
                        self.assertEqual(data[start:start+6], data[end:end+6])

    def test_on_model_photos(self):
        samples = [4, 6, 7, *range(10, 24), 25, 26, 27, 55, '55-back']
        for sample in samples:
            with self.subTest(sample=sample):
                with Image.open(finders.find(f'looks/{sample}.webp')) as photo:
                    self.assertGreater(photo.height, photo.width)
                    photo.verify()

    def test_bag_and_pricing(self):
        product = Product.objects.get(sample=10)
        line = dict(id=product.pk, price=product.price, size="M", qty=2)

        def checkout(rows):
            return self.client.post("/checkout/", json.dumps(rows), content_type="application/json")

        for change in ({"qty": -1}, {"qty": True}, {"size": "FAKE"}, {"id": -1}):
            self.assertEqual(checkout([line | change]).status_code, 400)
        self.assertEqual(checkout([line, line]).status_code, 400)
        self.assertEqual(checkout([line | {"price": 1}]).status_code, 409)
        self.assertFalse(Order.objects.exists())
        response = checkout([line])
        self.assertEqual(response.json()["total"], 2 * product.price)
        self.assertEqual(Order.objects.get().items[0]["size"], "M")
        product.active = False
        product.save()
        self.assertEqual(checkout([line]).status_code, 400)
        self.assertNotIn(product.pk, [p["id"] for p in self.client.get("/").context["products"]])

    def test_admin_upload_and_gallery(self):
        url = reverse("admin:shop_product_add")
        self.assertEqual(self.client.get(url).status_code, 302)
        self.client.force_login(get_user_model().objects.create_superuser("owner"))
        with TemporaryDirectory() as directory, self.settings(MEDIA_ROOT=directory):
            image = BytesIO()
            Image.new("RGB", (1600, 400), "green").save(image, "PNG")
            fields = dict(name="Test dress", description="Summer", price="999", sizes="S,M",
                          category="Fashion", active="on", **{"gallery-TOTAL_FORMS": "1",
                          "gallery-INITIAL_FORMS": "0", "_save": "Save"})
            response = self.client.post(url, fields)
            self.assertContains(response, "Upload a product photo.")
            for field in ("image", "gallery-0-image"):
                fields[field] = SimpleUploadedFile("upload.png", image.getvalue(), "image/png")
            self.assertEqual(self.client.post(url, fields).status_code, 302)
            new = Product.objects.get(name="Test dress")
            self.assertIsNone(new.sample)
            self.assertEqual(new.image.width, 1400)
            self.assertTrue(new.image.name.endswith(".webp"))
            first = self.client.get("/").context["products"][0]
            self.assertEqual(first["id"], new.id)
            self.assertEqual(len(first["photos"]), 2)
            self.assertEqual(first["sizes"], ["S", "M"])

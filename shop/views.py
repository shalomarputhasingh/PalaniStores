import json

from django.conf import settings
from django.db.models import F
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_POST
from .models import Order, Product


def home(request):
    catalog = Product.objects.filter(active=True).prefetch_related("gallery").order_by(
        F("sample").asc(nulls_first=True), "-id"
    )
    assets = settings.BASE_DIR / "static"
    version = max(p.stat().st_mtime_ns for p in [
        assets / 'store.js', assets / 'store.css', assets / 'studio.js',
        *assets.glob('*.bin'), *assets.glob('*.webp'), *(assets / 'atelier').glob('*.bin')
    ])
    return render(request, "home.html", {
        "products": [p.listing() for p in catalog], "revision": version,
    })


@require_POST
def checkout(request):
    # Accept only product selections. Prices and totals always come from the catalog.
    try:
        lines = json.loads(request.body)
        if not isinstance(lines, list) or not 1 <= len(lines) <= 500:
            raise ValueError
        products = Product.objects.filter(active=True).in_bulk([line["id"] for line in lines])
        seen, items, total = set(), [], 0
        for line in lines:
            pid, qty, size = line["id"], line["qty"], line["size"]
            if type(pid) is not int or type(qty) is not int or not 1 <= qty <= 99:
                raise ValueError
            product = products[pid]
            if size not in (product.options or [""]) or (pid, size) in seen:
                raise ValueError
            seen.add((pid, size))
            if product.price != line["price"]:
                return JsonResponse({"error": "Prices have changed. Refresh to review your bag."}, status=409)
            items.append(dict(product=product.name, price=product.price, size=size, quantity=qty))
            total += qty * product.price
    except (ValueError, KeyError, TypeError, OverflowError):
        return JsonResponse({"error": "Check your items and refresh the store before trying again."}, status=400)
    order = Order.objects.create(items=items, total=total)
    return JsonResponse({"order": str(order), "total": total})

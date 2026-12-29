from django.contrib import admin
from django.utils.html import format_html
from .models import Product, ProductPhoto, Order

admin.site.site_header = "Palani Stores"
admin.site.site_title = "Palani Stores"
admin.site.index_title = "Store dashboard"


class Gallery(admin.TabularInline):
    model = ProductPhoto
    extra = 1
    verbose_name = "Additional photo"


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("thumbnail", "name", "category", "price", "active")
    list_display_links = ("thumbnail", "name")
    list_editable = ("price", "active")
    list_filter = ("category", "active")
    search_fields = ("name", "description")
    fields = ("name", "category", "price", "description", "image", "sizes", "badge", "active")
    inlines = [Gallery]

    @admin.display(description="Photo")
    def thumbnail(self, product):
        return format_html('<img src="{}" alt="" width="56" height="56" style="object-fit:contain;border-radius:8px">', product.photo)


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("__str__", "created", "total")
    readonly_fields = ("items", "total", "created")

    def has_add_permission(self, request):
        return False

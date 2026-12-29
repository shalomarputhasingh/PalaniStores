from io import BytesIO
from uuid import uuid4

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.validators import MinValueValidator
from django.db import models
from django.templatetags.static import static
from PIL import Image, ImageOps


class PhotoModel(models.Model):
    image = models.ImageField(upload_to="products/", blank=True)

    class Meta:
        abstract = True

    def clean(self):
        super().clean()
        if not self.image:
            if not getattr(self, "sample", None):
                raise ValidationError({"image": "Upload a product photo."})
        elif self.image.width * self.image.height > 32_000_000:
            raise ValidationError({"image": "Choose a photo under 32 megapixels."})

    def save(self, *args, **kwargs):
        if self.image and not self.image._committed:
            with Image.open(self.image) as original:
                photo = ImageOps.exif_transpose(original)
                photo.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
                output = BytesIO()
                photo.convert("RGBA").save(output, "WEBP", quality=86)
                self.image.save(f"{uuid4().hex}.webp", ContentFile(output.getvalue()), save=False)
        super().save(*args, **kwargs)


class Product(PhotoModel):
    CATEGORIES = [(x, x) for x in ("Fashion", "Electronics", "Mobiles")]
    name = models.CharField(max_length=100)
    category = models.CharField(max_length=16, choices=CATEGORIES)
    price = models.PositiveIntegerField("Price (₹)", validators=[MinValueValidator(1)])
    description = models.TextField()
    sizes = models.CharField(max_length=150, blank=True, help_text="Optional, comma-separated. Example: S, M, L, XL")
    badge = models.CharField(max_length=20, blank=True, help_text="Optional label, e.g. New")
    active = models.BooleanField(default=True, verbose_name="Visible")
    sample = models.PositiveSmallIntegerField(unique=True, null=True, editable=False)

    def __str__(self):
        return self.name

    @property
    def photo(self):
        return self.image.url if self.image else static(f"images/{self.sample}.webp")

    @property
    def options(self):
        return [s.strip() for s in self.sizes.split(",") if s.strip()]

    def listing(self):
        return dict(id=self.pk, name=self.name, category=self.category, price=self.price,
                    description=self.description, sizes=self.options, badge=self.badge,
                    photos=[self.photo] + [p.image.url for p in self.gallery.all()],
                    sample=self.sample)


class ProductPhoto(PhotoModel):
    product = models.ForeignKey(Product, related_name="gallery", on_delete=models.CASCADE)

    def __str__(self):
        return self.image.name


class Order(models.Model):
    created = models.DateTimeField(auto_now_add=True)
    items = models.JSONField()
    total = models.PositiveBigIntegerField()

    class Meta:
        verbose_name = "demo order"

    def __str__(self):
        return f"PS-{self.pk:05}"

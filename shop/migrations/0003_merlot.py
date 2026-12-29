from django.db import migrations


def add_merlot(apps, schema_editor):
    product = apps.get_model('shop', 'Product')
    product.objects.get_or_create(sample=55, defaults={
        'name': 'Merlot Heather V-Neck',
        'category': 'Fashion',
        'price': 1199,
        'sizes': 'XS, S, M, L, XL',
        'description': 'A fitted V-neck tee in heathered burgundy cotton jersey. Short sleeves and fine ribbing at the neck. Shown with faded indigo jeans and canvas sneakers.',
        'badge': 'New',
    })


class Migration(migrations.Migration):
    dependencies = [('shop', '0002_catalog')]
    operations = [migrations.RunPython(add_merlot, migrations.RunPython.noop)]

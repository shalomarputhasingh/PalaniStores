from django.db import migrations

# Numbers correspond to the bundled product photos. Uploaded photos take priority.
CATALOG = """F|Aero Puffer Jacket|4299|A sculpted high collar and glossy lilac shell frame this cropped, cloud-soft puffer.
E|Orbit Max Headphones|8999|Brushed silver ear cups, soft mesh cushions and 32 hours of wireless listening with active noise cancellation.
M|Nova Pro Max|79999|Sand titanium finish, triple 48 MP camera system, 6.7-inch OLED display and 256 GB storage.
F|Flux Oversized Tee|1299|Washed charcoal heavyweight cotton with a silver graphic, dropped shoulders and a loose fit.
F|Vector Shield Sunglasses|1899|A curved smoke lens with a lightweight silver frame and wraparound fit.
F|Dune Utility Pants|2299|Off-white cotton twill with a wide leg, adjustable drawcord waist and roomy cargo pockets.
F|Rally Knit Polo|1699|A cobalt textured knit with contrast racing stripes and a soft ribbed collar.
E|Pulse Smartwatch|4499|An always-on square display with activity rings, sleep tracking and a soft black sport band.
M|Mint One|22999|A mint finish, dual cameras, 128 GB storage and a compact 6.1-inch screen.
F|Garnet Satin Dress|3499|Glossy wine satin gathers at the hip and falls into an asymmetric drape. Finished with a soft cowl neck.
F|Petal Pleated Midi|2899|Blush pink micropleats flow from a gathered halter neckline to a full midi skirt.
F|Noir Slip Dress|3199|An ankle-skimming black satin slip with fine straps, a draped neckline and flared hem.
F|Meadow Sundress|2499|Blue florals on an ivory cotton base with a gathered bodice and a tiered skirt.
F|Scarlet Wrap Dress|2199|Soft red crepe with short flutter sleeves, a wrap front and an adjustable side tie.
F|Indigo Day Dress|2799|Light-wash denim with contrast seams, a fitted waist and brushed metal buttons.
F|Jade Satin Gown|3999|Emerald satin catches the light across a gathered waist and a sweeping floor-length skirt.
F|Iris Ruched Mini|2299|Lilac stretch fabric with soft diagonal ruching, fine straps and a gathered side panel.
F|Pearl Eyelet Dress|2699|A white embroidered dress with puff sleeves, a square neckline and a gathered skirt.
F|Shadow Zip Hoodie|1999|Washed cotton fleece in charcoal with a metal zip and divided pouch pockets.
F|Mesa Overshirt|1899|Sand-coloured canvas with a boxy cut and two chest pockets. Wear open over a tee.
F|Vintage Denim Jacket|2999|Faded blue denim with distressed panels and a relaxed dropped shoulder.
F|Club Rugby Shirt|1699|Broad navy and cream stripes in heavyweight jersey with a contrast woven collar.
F|Flight Bomber|3399|Olive satin shell with rib-knit trims, a sleeve pocket and a lightly padded lining.
F|Cloud Crop Hoodie|1799|A lavender brushed fleece pullover with a short hem and roomy sleeves.
F|Studio Wide Jeans|2499|A high-rise, wide-leg silhouette in washed indigo denim with classic five-pocket styling.
F|Shift Cargo Pants|2599|Black ripstop utility trousers with webbing straps and adjustable cuffs.
F|Canvas Graphic Tee|1199|Cobalt brush strokes across a white cotton tee with a wide, easy fit.
E|Pebble Buds|2999|Cream wireless earbuds with silicone tips, dual microphones and a pocket charging case.
E|Boom Mini Speaker|3299|A portable stereo speaker in woven graphite with Bluetooth pairing and 16 hours of playback.
E|Halo Watch|5999|Round AMOLED screen in brushed steel with interchangeable straps and activity tracking.
E|Airbook 14|62999|A lightweight 14-inch aluminium laptop with 16 GB memory and a 512 GB solid-state drive.
E|Frame Mirrorless Camera|54999|A 24 MP sensor, 4K video and a versatile 18–55 mm kit lens in a compact body.
E|Switch 75 Keyboard|5499|Tactile mechanical switches and lavender keycaps on a compact wireless layout.
E|Arc Gamepad|3499|A wireless controller with dual vibration motors, analog triggers and textured grips.
E|Trail Action Camera|12499|A bright orange, splash-resistant 4K camera with a wide-angle lens and stabilisation.
E|Beam Mini Projector|16999|A portable 1080p projector with autofocus and built-in stereo speakers.
M|Eclipse Ultra|64999|A graphite camera phone with 5x optical zoom, 512 GB storage and a 120 Hz display.
M|Lilac Flip|69999|A pocket-size foldable with a lavender shell, external preview screen and 256 GB storage.
M|Horizon 9|39999|An icy blue back with a panoramic camera bar, 6.3-inch OLED screen and 128 GB storage.
M|Nova Pro Solar|74999|A vivid orange finish with triple cameras, 256 GB storage and fast wireless charging.
M|Atlas Fold|119999|Open the 7.8-inch folding display for multitasking, with 12 GB RAM and 512 GB storage.
M|Breeze 5G|24999|A sky blue finish with a dual-lens camera, 5G and 128 GB storage.
M|Circuit One|34999|A translucent back with light-up alerts, 256 GB storage and a 120 Hz display.
M|Pine S|31999|Deep forest green with three lenses, a 5000 mAh battery and 256 GB storage.
M|Bloom Mini|21999|A compact pink phone with a 5.9-inch display, 128 GB storage and dual cameras.
M|Nova Midnight|59999|A navy matte finish with a triple camera, cinematic video and 256 GB storage.
M|Lemon Pop|15999|A bright yellow 5G phone with stereo speakers, 128 GB storage and a 5000 mAh battery.
M|Opal Lite|18999|Pearlescent white with a slim 6.4-inch display, 128 GB storage and a portrait camera.
M|Ruby SE|13999|Small, glossy red and easy to carry with a 5.5-inch screen and 64 GB storage.
M|Plum S Plus|38999|Matte violet with a 6.7-inch OLED display, 256 GB storage and three rear cameras.
M|Terra Ultra|57999|A copper frame and textured back surround a 50 MP lens array. Includes 512 GB storage.
E|Lilac Sound One|6499|Soft lavender headphones with wireless audio, cushioned ear cups and a 40-hour battery.
E|Glide Wireless Mouse|1999|A sculpted palm rest, quiet clicks and an adjustable optical sensor for work or play.
E|Echo Buds Pro|3999|Black wireless earbuds with noise cancellation, touch controls and a compact matte case."""

def seed(apps, schema_editor):
    Product = apps.get_model("shop", "Product")
    rows = []
    for i, line in enumerate(CATALOG.splitlines(), 1):
        kind, name, price, description = line.split("|")
        rows.append(Product(
            sample=i, name=name, price=int(price), description=description,
            category=dict(F="Fashion", M="Mobiles", E="Electronics")[kind],
            badge={1:"New", 2:"Bestseller", 3:"New", 8:"Bestseller", 19:"New", 28:"New", 38:"New"}.get(i, ""),
            sizes="XS, S, M, L, XL" if kind == "F" and i != 5 else "",
        ))
    Product.objects.bulk_create(rows)


class Migration(migrations.Migration):
    dependencies = [("shop", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]

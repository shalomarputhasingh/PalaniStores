# Palani Stores

A local Django demo with 55 starter products, a shopping bag, wishlist, search and a Three.js showroom. Prices are sample amounts in Indian rupees.

## Run locally

Use Python 3.12 or newer. Clone the repository and set up a virtual environment.

```sh
git clone <repository-url> PalaniStores
cd PalaniStores
python -m venv .venv
```

Activate the environment with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in a POSIX shell. Then run

```sh
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8012
```

Open [Palani Stores](http://127.0.0.1:8012/) or sign in to the [admin dashboard](http://127.0.0.1:8012/admin/) with the username and password you chose during `createsuperuser`. Each installation has its own accounts and database.

For local development, Django generates a temporary signing key at startup. To keep sessions valid across restarts, set a private `DJANGO_SECRET_KEY` environment variable before starting Django. Keep its value outside the repository.

The migrations load the starter catalog. Use **Add product** to upload a main photo and optional gallery images. Sizes are optional comma-separated choices. Newly added products appear first on the homepage. The 3D Studio uses nine dresses, twelve menswear items and two pairs of over-ear headphones. New items only need photos and details. To remove an item from the store without deleting it, clear **Visible** and save.

Checkout records the chosen items and server-calculated total in SQLite. There is no payment or delivery. The bag and wishlist stay in browser storage. This is a local development configuration with debug mode enabled.

## Studio

[See the Merlot Heather V-Neck on the model](http://127.0.0.1:8012/#model-55) or [open its 3D view](http://127.0.0.1:8012/#look-55). **On model** shows an AI-generated still for each of the 21 fashion looks. Click the image to magnify it. The Merlot tee has front and rear views. **3D view** loads a separate real-time rendering with simplified garment geometry. The two representations can differ in pose, fabric detail and fit. Size selection applies to the bag only.

Open **3D Studio** in the navigation or choose **3D View** on a product. Drag horizontally to turn, vertically to tilt, and scroll to zoom. The arrow keys and plus/minus work when the canvas has focus. **Twirl** turns a dress once. The [Men’s tab](http://127.0.0.1:8012/#menswear) uses a separate adult figure with short hair, sneakers and coordinated clothing. **Turn** spins the male model. The garment hems and trouser legs respond to spring forces. **Breeze** applies continuing gusts. **Reset** stops motion and restores the view.

The store loads local models and textures on demand. The runtime uses centimetres, a 48 by 17 particle skirt lattice with fixed substeps, distance constraints for bending, shear and stretch, an approximate leg envelope, a spring-coupled hem and hair motion. The samples are visual approximations. The studio does not simulate garment sizing, full self-collision or body measurements. A photo is shown if WebGL is unavailable.

Use **Portrait** on a clothing preview to inspect the face and **Full look** to return to the outfit. Toggle **Clay** to inspect the shapes under studio lighting. The head, eyes and hair carry vertex pigment. No portrait image is projected onto either face.

## Blender studio

Open [Palani.blend](atelier/Palani.blend) in Blender 5.3. The file opens on the Garnet dress. Keep collection 01 visible for the camera, cyclorama and four area lights. Use collection 02 with one of the dress collections 10–18. To show the Merlot outfit, hide collection 02 and the dress, then enable collection 03. Toggle both viewport and render visibility in the Outliner.

Select the Portrait object to edit the sculpt. Each character has a Multiresolution modifier with sculpt and render levels set to 1, plus shape keys to relax the facial and upper-body forms. The hair, brows, beard and eyes are separate geometry. Compare the [Anika](atelier/Anika-clay.png) and [Arjun](atelier/Arjun-clay.png) clay turnarounds.

The store uses prebuilt exports. Blender is only needed to regenerate them. Run the command below from the project root with Blender on your path. Save manual scene edits under another name first. The generator replaces the scene and mesh exports. The optional product numbers after `--` select Cycles stills to render.

```sh
blender -b --factory-startup --python-exit-code 1 -P atelier/build.py -- 10 12 16 55
blender -b atelier/Palani.blend -P atelier/inspect_sculpt.py
```

The generator reads the base geometry and WebP maps in `static/`. It saves the editable scene with packed textures and writes mesh buffers to `static/atelier/`. Each starts with a 32-bit vertex count followed by signed 16-bit XYZ coordinates in hundredths of a centimetre, signed 16-bit UVs scaled by 30000, an extra four bytes per vertex on the figure, iris, groom and coiffure meshes for linear RGBA pigment, and unsigned 16-bit triangle indices. The web cloth solver expects 49 rows of 145 vertices per skirt, including the duplicate UV seam.

The live showroom uses Three.js lighting and its own cloth solver. The Blender scene is a posed catalogue setup. To edit the web renderer, change the source under `studio/`, install the dependencies with `npm install`, then run `npm run build`.

## Checks

```powershell
python manage.py check
python manage.py test
node studio/cloth.test.mjs
```

The Django tests cover starter assets, dashboard image upload, visibility and pricing. The cloth test compares slow and rapid motion, fixed waist vertices and settling.

## Assets and implementation references

Campaign photos, products, and fabric texture sources were made with built-in ImageGen. The output lives in `static/images`, `static/looks` and `static/*.webp`.

The head control mesh in `atelier/head-cage.npz` comes from `GEO-head_sculpting_realistic` in [Blender Human Base Meshes 1.1](https://download.blender.org/demo/asset-bundles/human-base-meshes/), by Blender Studio and community contributors. The bundle README places its assets under CC0. This project uses the topology and vertex positions, aligned to the store’s coordinate system. The Blender scripts reshape the anatomy, bridge the neck, add multiresolution relief and create the eyes and hair. See [Blender Studio’s realistic base mesh workflow](https://studio.blender.org/training/realistic-human-research/use-of-base-meshes/).

The posed body uses [MakeHuman geometry](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data/3dobjs) and its [adult shape data](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data/targets/macrodetails). The menswear meshes and sneakers are adapted from the [MakeHuman system pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). These assets are CC0. The Three.js license and font licenses are kept under `static/`.

The simulation draws on [Position Based Dynamics](https://www.cs.toronto.edu/~jacobson/seminar/mueller-et-al-2007.pdf) and [Small Steps in Physics Simulation](https://matthias-research.github.io/pages/publications/smallsteps.pdf). The fabric uses the [Three.js physical material](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) and environment lighting.

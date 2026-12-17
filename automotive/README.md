# Wheel, caliper and rotor

[Portfolio](https://maryamkameli.github.io/projects.html#unreal) · [Download the Unreal project](https://maryamkameli.github.io/automotive/Studio-UE55.zip) · [Package inventory](inventory.json) · [Build record](build.txt)

![Exploded CAD diagram showing the carrier, mounting holes and perforated ring](exploded.svg)

I spaced the forked spokes to frame the red caliper. The studio uses narrow rectangular lights to describe the silver edges. The overcast and dusk maps keep the camera in the same place so the reflections can be compared directly. The drawing above uses the profiles of a separate two-part STEP rotor. It illustrates the geometry and is independent of the Unreal level.

## Inspect the existing Unreal work

1. Extract the archive to a short writable path. Open Studio.uproject with Unreal Engine 5.5.4. The startup level is /Game/Studies/Maps/Studio. Allow the shaders to compile. The project requests Lumen and Substrate.
2. In the Outliner, pilot **hero**. Compare the **still-caliper** and **still-rotor** cameras. Scrub **LS_Studio_camera_move** under Studies/Sequences. Open **Overcast** or **Dusk** for the alternate lighting rigs.
3. Inspect **M_Studio_Slot002** (silver) and **M_Studio_Slot006** (enamel) under Studies/Surfaces. The original build logged two warnings about coat inputs hidden from Python. Check those inputs before using them for a close-up.
4. Run `python3 tools/check.py` from the extracted directory to compare the package bytes with the manifest. The supplied Windows build log records the original build_levels.py invocation and saves for all 67 packages, including eight maps and 21 sequences. [Studio mesh thumbnail](studio-asset.jpg) is an embedded Content Browser preview. The project includes editable packages, with the [finished films available separately](https://maryamkameli.github.io/automotive/files.html).

The original Scripts/build_levels.py requires the source FBX, HDR and JSON files in SourceArt in an empty project. It stops on an existing Studies directory. The included project already has the saved levels. Do not rebuild over them.

## Vehicle and lighting setup scripts

The [finished showroom demo](https://maryamkameli.github.io/projects.html#reel) shows a 24-second turntable and three paint finishes rendered in Unreal Engine 5.5.4 on macOS. The steps below describe the original project archive. The sports car mesh, original texture maps and UV layout belong to Epic's Vehicle template. The archive excludes Epic template content.

1. With the project closed, run `python3 tools/install_vehicle.py "/Users/Shared/Epic Games/UE_5.5"` or supply your local 5.5 installation root. This copies the SportsCar and shared physics resources from the installed template. The installer refuses to overwrite an existing Vehicles directory.
2. Open a fresh working copy. Save any other work first. Run **Scripts/stage.py** via File → Execute Python Script. It changes levels. Review **MotorStudio/Showroom** and **Materials/M_CoatedFlake**. The graph uses the green coverage channel of the body mask, a tiled linear flake map, normal map and a Substrate simple clear coat. Check mask alignment, roughness, wheel contact and shadows before rendering. The stage uses the template glazing, without a separate glass shader.
3. Open the **Paint** Level Variant Sets asset. Inspect Carmine, Fjord and Pearl. Check **Front**, **Side** and **Rear**, then scrub the 24-second **Turntable**. Check manual exposure, contrast and saturation on the post-process volume.
4. Run **Scripts/queue_studio.py** with an empty Movie Render Queue. Render Front and Original first. The queue targets three UHD car stills, a 576-frame HD orbit of the body on its vertical axis and four wheel images. Compare Original with Caliper (brake fill and tire edge), Evening (warm strip against cool fill) and Daylight (large window and bounce). The camera stays fixed between wheel passes.
5. After inspecting the complete PNG sequences, run `python3 tools/film.py Renders` with Pillow, FFmpeg and FFprobe installed. The utility checks image sizes, frame numbers, duration and frame count. The grade is applied in the scene.

## From STEP to a smaller scene graph

[STEP assembly](cad/Rotor.step) · [Optimized GLB](cad/Rotor.glb) · [Assembled drawing](assembled.svg)

The carrier and ring use circular profiles with matching mounting holes. This is a visualization model. KiCad 10 and Open CASCADE 7.9 export the analytic solids. The assembly contains 184 cylindrical surfaces. The tessellated export has 188 face primitives. Grouping them by part reduces that to two while preserving positions and normals for all 19,324 triangles. The CAD rotor is separate from the original wheel mesh.

To reproduce, run `python3 cad/rotor.py` with NumPy and KiCad 10.0.3. Set KICAD_CLI to the installed executable if needed. The script regenerates the STEP and GLB files. Run `python3 tools/drawing.py` for the diagrams and `python3 tools/flake.py` for the paint mask with Pillow and NumPy.

**Optional CAD import.** Scripts/import_rotor.py targets a host with the Datasmith CAD translator. It compares 0.05 mm and 0.25 mm chord tolerances at 7.5° and 15°, requests Nanite on imported meshes and checks the setting. This path has not been run on the Mac. Inspect the circular edges and record the actual imported counts before comparing the two profiles.

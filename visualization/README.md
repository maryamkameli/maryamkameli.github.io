# Arc and Pace

[Watch the 24-second reel](https://raw.githubusercontent.com/maryamkameli/maryamkameli.github.io/visualization/visualization/reel.mp4) · [Download both interactive models in one offline viewer](Arc-Pace-3D.zip)

Open the extracted HTML file in a browser with WebGL 2. Select **Explore in 3D**, drag the model and rotate the light. No installation or local server is needed for this viewer.

## Arc / split-spoke wheel

[![Arc under a narrow strip of light](bronze-web.jpg)](bronze.jpg)

[Silver](arc.jpg) · [Bronze detail](bronze-detail.jpg) · [Caliper](caliper.jpg) · [Sidewall](shoulder.jpg) · [12-second camera move](wheel.mp4) · [GLB](wheel.glb)

A second pass darkens the rotor and narrows the key light to keep the edges of the spokes visible. The two images use the same camera. The silver render finished at 21:59:36 CST and the bronze revision at 22:25:07 CST on December 15, 2026.

## Pace / pocket timer

[![Pace under a studio key light](pace-web.jpg)](pace.jpg)

[Midnight](midnight.jpg) · [Dial](dial.jpg) · [Crown](crown.jpg) · [12-second camera move](timer.mp4) · [GLB](timer.glb)

The seven-shot reel switches from the wheel to the timer at 14 seconds. The center hand completes a rotation in 60 seconds and the small register in 30 minutes.

## Geometry and verification

| Model | Dense triangles | Interactive triangles | Raw GLB | Packed GLB | Draw calls per frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arc | 211,024 | 83,088 | 42.04 MB | 4.16 MB | 9 |
| Pace | 52,500 | 19,092 | 9.68 MB | 1.34 MB | 9 |

The parametric profiles produce two tessellations. The lower-detail models were exported as faceted STEP solids and read back with KiCad's Open CASCADE importer. The packing step checks every imported corner, transfers surface normals and material IDs, and groups the triangles by finish. The raw and packed files have the same triangle counts. Geometry is for visualization only. Some parts overlap.

- [Faceted STEP files and texture maps](exchange.zip) · [Conversion measurements](roundtrip.json) · [Source and reproduction instructions](source.zip)
- [Unreal Editor 5.6 staging template](ArcPace-UE56.zip) with both models and four editor scripts. This template has not been run in Unreal.
- For the full page, serve the repository root with `python3 -m http.server 8000` and open [the local page](http://localhost:8000/visualization/).

OpenAI Codex generated the models, materials, lighting, renderer and page. The films and stills use a custom C++ rasterizer. The interactive views use WebGL 2. The shaders were tested offscreen using Mesa OpenGL ES. These are not Unreal captures.

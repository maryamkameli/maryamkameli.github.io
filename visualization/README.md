# Arc and Pace

Two AI-assisted concept studies in automotive and product visualization. The geometry, lighting, rendering code and page were generated with OpenAI Codex. The stills and camera moves use a custom C++ rasterizer. The interactive views use WebGL 2. No Unreal Engine capture, Fusion 360 assembly or production engineering validation is implied.

![Arc wheel](arc-web.jpg)

![Pace timer](pace-web.jpg)

## Review locally

Serve the repository root with `python3 -m http.server 8000` and open [the visualization page](http://localhost:8000/visualization/). The interactive viewers fetch local GLB files over HTTP. The stills and MP4 clips also work offline.

## Assets

- [Wheel](wheel.glb) and [timer](timer.glb) in glTF 2.0, with embedded material textures.
- [Faceted STEP solids and maps](exchange.zip). Units are millimeters in STEP and meters in glTF. These are independent, sometimes overlapping visual parts. They are unsuitable for manufacturing.
- [Source and build instructions](source.zip). The Python profiles are the editable design source. Dense and reduced surfaces are sampled independently from those profiles. STEP is a parallel export, not an input to the renderer.

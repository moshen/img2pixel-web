# img2pixel web

SLK_img2pixel's processing core compiled to WebAssembly, plus a single-page batch converter
(drag and drop images or folders, ZIP download). Output is pixel-identical to the native
`SLK_img2pix_cmd` with the same preset.

## Files

- `slk_web.c` – wasm entry point; runs the same pipeline as `main/main_cmd.c` on an RGBA buffer
- `stub/HLH_gui.h` – empty stand-in so `shared/color.c` and `shared/png.c` build without SDL
- `build.sh` – builds `dist/img2pixel.wasm` with wasi-sdk (no Emscripten needed)
- `core.js` – tiny JS wrapper with WASI stubs (browser, worker, Node)
- `job.js` – decode → convert → PNG encode, used by Web Workers
- `index.src.html` + `assemble.py` – page template; `assemble.py` inlines the wasm, JS and palettes into `dist/index.html`
- `test/smoke.js` – dependency-free Node test run by CI (sizes, palette membership, transparency, k-means)
- `.github/workflows/pages.yml` – builds, tests and deploys to GitHub Pages

## Build

```sh
# wasi-sdk: https://github.com/WebAssembly/wasi-sdk/releases (tested with 25 and 35)
WASI_SDK=/path/to/wasi-sdk SRC=/path/to/SoftLK-tools sh build.sh
python3 assemble.py
node test/smoke.js
cd dist && python3 -m http.server   # then open http://localhost:8000
```

## Deploy with GitHub Actions

1. Put these files at the root of a new GitHub repository (default branch `main`) and push.
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow runs on every push to `main`: it checks out SoftLK-tools at a pinned commit, builds the
   wasm with wasi-sdk (cached), runs the smoke test, assembles the page and deploys it. The site URL
   appears on the run's `deploy` job and under Settings → Pages.

- **Pull requests** build and test only; the built page is attached to the run as an artifact.
- **Newer SoftLK-tools:** change `SOFTLK_REF` in the workflow, or use *Run workflow* and enter a branch,
  tag or commit in `softlk_ref` (deploys only when run on `main`).
- **Inside a fork of SoftLK-tools instead:** put these files in a folder such as `SLK_img2pixel/web/`,
  drop the second checkout, set `SRC: ${{ github.workspace }}` and add `working-directory: SLK_img2pixel/web`
  to the run steps (and point the upload `path` there).

## Notes

- Lua scripting and GIF animation export are not included; animated GIFs convert their first frame.
- Browsers decode images, so colour profiles are ignored (`colorSpaceConversion: "none"`), which matches stb_image.
- "Keep aspect ratio" and "Upscale saved PNGs" are web-only conveniences; everything else maps 1:1 to desktop preset keys.

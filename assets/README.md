# Assets

- `bunny/`: the lantern bunny of the discussion box. Seven 64 px frames (`step-a`, `step-b`, `jump`, `glow`, `run-a`,
  `run-b`, `sleep`), `lantern.svg`, and `lamp-mark.svg` (the small lantern of 灯痕, a simplified outline of the same
  lantern, 12 × 16). These are the only pictures the plugin ships: `npm run build` puts them
  inside `main.js`, so a release is still just `main.js`, `manifest.json` and `styles.css`.
- `source/`: the original drawings in full size. Kept for later changes; never built into the plugin and never
  part of a release. To change a frame, export it at 64 × 64 px with a transparent background, save it over the
  file in `bunny/` and keep it small (256 colours are plenty).

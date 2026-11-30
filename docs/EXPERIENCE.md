# Experience and 3D architecture

## Story

The page has five pinned chapters, one interactive section and four static sections (engine, scope, limits and close):

| s   | Chapter          | Camera                              | Scene state                                                                                                                                                |
| --- | ---------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Surface (hero)   | Above the glass                     | The 30 source files as a ream on the glass, `Model/Catalog.php` on top.                                                                                    |
| 1   | Read, never run  | Above, near top-down                | The ream is dealt onto a plan grouped by module; a scan sweeps across and marks every declaring line in amber.                                             |
| 2   | The twin         | **Dives below the glass**           | Nodes drop from their lines on threads, in a wave that follows the scan direction; relations grow along their direction. The paper becomes a dark ceiling. |
| 3   | Potential impact | Below, framed on the trace          | A wavefront walks the witness relations from `Catalog` (depth ≤ 3); the hit lines turn orange; the sheet holding the disabled plugin declaration darkens.  |
| 4   | Unknowns         | Back above, on the unresolved lines | 13 dashed amber threads fall from unresolved lines and end without a node; reasons are captioned in place.                                                 |
| 5   | Explore          | Below, centred on the selected node | A one-viewport workbench; see below.                                                                                                                       |

The camera rule is simple: **above the glass when the subject is code, below it when the subject is structure.** It crosses the plane only during a travel window, while the nodes are dropping, so the dive itself explains where the twin comes from. Seen from below, reflections and contact shadows fade out, and the paper backs render dark so they do not read as a second layer. Impact highlights are gated by the impact chapter and do not leak into later chapters. `tests/twin-model.test.ts` asserts that the twin, impact and explore cameras sit below the glass on both desktop and mobile.

`s` is a continuous story position: `(scrollY − storyTop) / chapterHeight`. Each chapter is `170svh` tall and its copy is sticky, so the copy for chapter _i_ is readable for `s ∈ [i, i + 0.41]`. The camera holds its shot in that window and travels during `[i + 0.45, i + 1]`; every content ramp completes before its copy leaves. This contract is unit-tested in `tests/twin-model.test.ts`.

## Explore

Explore is one viewport: the scene on the right (on top on tall screens) and a docked inspector whose body scrolls on its own.

- **Scene.** Dragging turns the twin. With a mouse or pen it also tilts it; on touch only horizontal drag turns it, so vertical swipes still scroll. Hovering a node shows a card with its name, kind, file and line, and up to six direct relations. The node's neighbours and relations stay lit while the rest recedes. Clicking selects it. Leaving Explore eases the camera back to the story.
- **Inspector.** It shows the symbol, ±2 lines of real source, _Uses_ and _Used by_ grouped by relation and neighbour with every occurrence's line, and a _Back to …_ history. Pointing at a row previews that node in the scene. Selecting a node moves the camera to it and pins a label on it.
- **Trace potential impact** runs the same policy and budget as the story (`IMPACT_OPTIONS`) from the selected node, lists the hits with their witness relations and lights the trace in the scene. Leaving Explore restores the story's trace from `Catalog`.
- **Pointer routing.** The scene is fixed under the page. `main` does not take the pointer, and only real controls and static sections do, so the canvas receives hover and drag wherever the copy and inspector leave it free.

## Languages

English is the default; Italian is available from the **EN / IT** switch in the navigation. The choice order is an explicit `?lang=it` / `?lang=en` link, then the choice stored on the device (`localStorage['twin.lang']`), then English. The browser locale is deliberately ignored. Switching updates `<html lang>`, the title and the meta description, and the scene's own labels, without rebuilding the stage. All copy lives in `src/content.ts` as one typed `Copy` per language, so a missing key is a type error. `tests/i18n.test.tsx` also checks structural parity and that both languages carry the same numbers. Code vocabulary (relation types, symbol kinds, file names) stays as Twin emits it. Open Graph metadata is English only, because the page is a single static document.

## Modules

```text
src/content.ts               all page copy, English and Italian, typed
src/i18n.tsx                 language choice, persistence and <html lang>
src/scene/twin/model.ts      pure: world from specimen + sources, layout, anchors, impact plans,
                             camera fitting, story ramps (no three.js, unit-tested)
src/scene/twin/atlas.ts      draws every real source file on one canvas atlas
src/scene/twin/shaders.ts    GLSL: sheets, glass, scan curtain, nodes, relation ribbons
src/scene/twin/TwinStage.ts  the only WebGL owner: build once, pose per frame, dispose
src/App.tsx                  page, scroll → story position, lazy stage, fallback, overlays
src/components/Inspector.tsx symbol workbench, works with or without WebGL
src/lib/graph.ts             Twin payload projection and the potential-impact policy
```

## Rendering

- **One context, one lazy chunk.** `TwinStage` with three.js and postprocessing loads through a dynamic import (≈158 kB gzip) after first paint. The page shell is ≈138 kB gzip, most of it React and the bundled specimen and sources that the inspector needs even without WebGL. Both chunks are above Vite's 500 kB default before gzip; `vite.config.ts` sets the warning limit just above them, with the reason.
- **Draw calls are flat:** one instanced mesh for 30 sheets, one for their reflections, one for shadows, one for 88 nodes and one ribbon mesh for 66 relations, 79 threads and 13 unresolved threads. The glass and the scan curtain add one draw each.
- **Text is real.** The atlas renders the 286 source lines with Geist Mono after the font has loaded. Line highlights read a 24×30 `DataTexture` (declared, impact depth, unresolved, selected), so marking a line never redraws the atlas.
- **Ribbons are screen-space.** Each relation is a 24-segment quadratic curve widened in the vertex shader to a constant pixel width. The material is double-sided, because widening fixes the winding per segment.
- **Post-processing** (`postprocessing`): bloom above 1.0 luminance, vignette and film grain. The constrained tier renders without a composer and uses native antialiasing.
- **Camera framing is computed, not tuned.** `fitPose` solves the camera distance so that a chapter's bounding box fits the region the copy leaves free. A view offset moves the scene to the right on wide screens and to the top on tall screens, and the offset interpolates between shots.
- **Labels are DOM.** They are projected each frame and placed greedily, so a label that would overlap an earlier one waits for its turn.

## Quality and resilience

- Tiers come from `recommendedQuality`: high (DPR ≤ 2, MSAA 4, bloom), balanced (DPR ≤ 1.5, MSAA 2) and constrained (DPR ≤ 1.75, no composer). A CPU rasterizer behind WebGL (SwiftShader, llvmpipe, Microsoft Basic Render Driver, read from the renderer string) always gets the constrained tier. A sticky downgrade lowers the pixel ratio after sustained slow frames and never upgrades automatically.
- The render loop stops when the scene is scrolled past or the tab is hidden. Overlay label loops run only while their label is shown.
- If WebGL2 is unavailable, the context is lost or the stage fails to build, `data-scene="fallback"` shows stills of the real scene from `public/stills/`. The copy and the inspector keep working.
- Reduced motion: no smooth scroll, no camera damping, no drift and no relation pulses; CSS transitions are zeroed. Scroll position still drives every state.

## Acceptance probes

All probes run against `pnpm preview` on a real GPU (`--use-angle=metal` on macOS).

- `scripts/capture.mjs`: screenshots at any story positions and viewports, with the WebGL renderer string, overflow and console errors recorded.
- `scripts/probe.mjs`: dumps `window.__twin.debug()` (camera, layout, selection) at story positions; needs `?debug`.
- `scripts/probe-explore.mjs`: hover and drag screenshots of Explore.
- `scripts/probe-inspector.mjs`: walks the inspector (arrive, wheel, search, select, trace) and records panel geometry.
- `scripts/axe-contrast.mjs`: lists colour-contrast violations with their selectors.
- `scripts/stills.mjs`: regenerates the fallback stills (page copy hidden) and `public/share.jpg`.
- `tests/e2e/experience.spec.ts`: six viewports, overflow and console errors, explore hover and drag, docked inspector, languages, forced WebGL failure, keyboard and axe. It serves `dist/` under `/twin-landing/` through `scripts/serve-dist.mjs`.

Headless CI uses SwiftShader: it proves the scene builds and the page works, not GPU quality. Visual sign-off uses `capture.mjs` on a real GPU.

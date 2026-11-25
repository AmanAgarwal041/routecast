---
id: ADR-004
title: Heatmap rendering and slider strategy
status: proposed
product: routecast
owner: AmanAgarwal041
updated: 2026-11-25
sources: [SPEC-001]
---
## Context
40% of the grade is UI, map and **heatmap smoothness and performance**. The slider spans 49 hours over 400 or fewer corridor points. A naive approach re-renders or re-uploads data on every hour change, which causes jank while dragging.

## Options considered (≥2)
1. **Native MapLibre `heatmap` layer, data uploaded once, hour switched by paint property.**
   - Each point carries `r0…r48`.
   - An hour change calls `map.setPaintProperty('heat', 'heatmap-weight', ['/', ['get', 'r'+h], 4])`, throttled with requestAnimationFrame.
   - The GPU re-evaluates the expression: no React render, no source update, no network.
   - One map library.
2. **deck.gl `HeatmapLayer` / `GridCellLayer` overlay.**
   - Powerful, but adds a second large WebGL library (about 300 KB+).
   - Typically re-creates layer props per hour, which triggers attribute recomputation unless `updateTriggers` are hand-tuned.
3. **Server-rendered raster tiles per hour.** Smooth on the client, but needs tile generation and storage, so it is heavy for an MVP.

## Decision and trade-offs
**Option 1, with one change made during implementation (2026-11-25):** the field is drawn with a
MapLibre **circle layer with blur**, not the `heatmap` layer type.
- A density heatmap colours by accumulated weight, so the colour shown cannot be guaranteed to equal a
  risk level. With soft circles, each colour maps exactly to a level (Low and Unknown are transparent),
  which keeps the map consistent with the route colours and the legend.
- Circle radius is derived from the grid spacing (`spacing_km` in the response) with an exponential(2)
  zoom interpolation, so neighbouring points merge into a continuous field at every zoom.
- The hour switch is unchanged: `setPaintProperty` on `circle-color` / `circle-opacity` reading `r<h>`.

Original reasoning for option 1:
- Smallest bundle and best slider performance; it fits AC-7.
- Trade-off (resolved by the change above): a density heatmap blends density with weight.

## Consequences
- The heatmap payload is columnar and converted to GeoJSON once on the client.
- Map colours come from the CSS token variables (S1).
- The truck marker position is precomputed and interpolated, not fetched.

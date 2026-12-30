# Bouwnummer 55 · Wonen aan de Hulk

An interactive Three.js model of the semi-detached house in Scharwoude, its garden, berging and the main volume of neighbour 56. One scene unit is one metre. The model combines drawing dimensions, buyer options, owner plans and estimates.

Open [house-visualiser.html](./house-visualiser.html) directly for offline use. Scroll through the plot, three storeys and roof. Drag to orbit. Hover over doors and windows to open them, then click to keep them open. Click curtains and the front screen to move them. Dining chairs move on hover. The viewer also includes seasons and day/night lighting.

## Lighting

Press **N** to switch between day and evening. Click a wall switch in the model or in **Binnenkijken**. Each half of a double rocker operates a separate group. On desktop, pause over a switch to see its room and drawing letter. Click the two floor lamps and the garden lantern directly. The eight path lights follow dusk. Indoor lights start on in both modes. Outdoor lights start off by day and on in the evening. Each mode remembers its settings until reload.

The viewer precomputes each circuit's contribution to a shared 3D light field. Architectural surfaces sample it at their assembled positions. Moving objects use their current positions. Window reveals blend indoor light and sky across the depth of the wall. Soft floor shadows and spill through open doors update separately.

In cutaway views the ceiling fixtures disappear with the slab above, but their light remains. The open storey gets direct sunlight and diffuse skylight from above. As the next floor or roof descends, it gradually shades the rooms below. In Binnenkijken the building is fully assembled. Exposed wall sections have a uniform matte finish. Beam angles, colour temperatures and brightness are illustrative.

## Loading

The viewer prepares materials for both views in short idle intervals. A status indicator appears during construction and the first switch to Binnenkijken. The browser Performance panel records `Huis opbouwen`, `Huis tot eerste frame` and `Binnenkijken tot eerste frame`. These measure elapsed time through JavaScript render submission. They exclude the time the GPU and display need to present that frame.

## Build and check

With Node.js and npm installed, run the following in a fresh checkout.

```sh
npm ci
npm run verify && npm run build
```

Verification constructs the scene in Node and checks selected dimensions, clearances, interactions and mobile batching. The build type-checks TypeScript and generates the same single-file viewer at `dist/index.html` and `house-visualiser.html`. Neither command compares PDFs or judges the rendered image.

## Project guides

- [Review and unresolved measurements](./REVIEW.md) covers the drawing comparison, collision checks and limits of the model.
- [Project instructions](./AGENTS.md) cover coordinates, architectural constraints, source documents and the Git workflow.
- [Asset workflow](./ASSET_WORKFLOW.md) covers placement coordinates, materials and the separate asset preview.

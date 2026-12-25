# Bouwnummer 55 · Wonen aan de Hulk

An interactive Three.js model of the semi-detached house in Scharwoude, its garden, berging and the main volume of neighbour 56. One scene unit is one metre. The model combines drawing dimensions, buyer options, owner plans and estimates.

Open [house-visualiser.html](./house-visualiser.html) directly for offline use. Scroll through the plot, three storeys and roof. Drag to orbit. Hover over doors and windows to open them, then click to keep them open. Click curtains and the front screen to move them. Dining chairs move on hover. The viewer also includes seasons and day/night lighting.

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

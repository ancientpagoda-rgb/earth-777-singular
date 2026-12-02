# Earth 777 — Singular World

A deliberately small restart of Earth 777.

## Architecture

- One WorldSimulation owns time, seed, focus, camera distance, terrain sampling, and detail policy.
- One Three.js scene, one camera, and one persistent world surface.
- Detail is a continuous camera-distance policy; there is no globe mode, surface mode, handoff, or second navigation owner.
- The surface uses Blue Marble imagery, ETOPO-derived relief sampling, NASA cloud/night layers, a Natural Earth river centerline overlay, and a toggleable NASA GIBS Anthropogenic Biomes of the World (2001–2006) overlay. The heliocentric background includes the D3 star catalog, a subtle NASA-referenced Milky Way galactic-plane layer, true-scale orbital guides, and projected planet labels for readable system framing. These layers remain children of the same scene owner.

## Commands

npm install
npm test
npm run dev
npm run build

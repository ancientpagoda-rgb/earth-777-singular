# Earth 777 — Singular World

A deliberately small restart of Earth 777.

## Architecture

- One WorldSimulation owns time, seed, focus, camera distance, terrain sampling, and detail policy.
- One Three.js scene, one camera, and one persistent world surface.
- Detail is a continuous camera-distance policy; there is no globe mode, surface mode, handoff, or second navigation owner.
- The current terrain is a deterministic prototype field. Scientific datasets and higher fidelity belong in the same simulation owner later, not in a parallel renderer.

## Commands

npm install
npm test
npm run dev
npm run build

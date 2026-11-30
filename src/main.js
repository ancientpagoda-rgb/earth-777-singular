import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EARTH_RADIUS_KM, WorldSimulation } from "./simulation.js";
import "./style.css";
const simulation = new WorldSimulation();
const canvasWrap = document.querySelector("#canvas-wrap");
const yearReadout = document.querySelector("#year");
const detailReadout = document.querySelector("#detail");
const scene = new THREE.Scene();
scene.background = new THREE.Color("#06101c");
const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 500);
camera.position.set(0, 0, 38);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
canvasWrap.appendChild(renderer.domElement);
const world = new THREE.Group();
scene.add(world);
scene.add(new THREE.HemisphereLight("#d8edff", "#102338", 2.1));
const sun = new THREE.DirectionalLight("#fff4d6", 3.4);
sun.position.set(7, 5, 10);
scene.add(sun);
function buildWorldSurface() {
  const geometry = new THREE.SphereGeometry(10, 128, 80);
  const position = geometry.attributes.position;
  const colors = [];
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const point = new THREE.Vector3().fromBufferAttribute(position, i).normalize();
    const latitude = Math.asin(point.y) * 180 / Math.PI;
    const longitude = Math.atan2(point.z, point.x) * 180 / Math.PI;
    const height = simulation.terrainHeightMeters(latitude, longitude);
    const normalized = THREE.MathUtils.clamp((height + 2600) / 5200, 0, 1);
    color.setHSL(0.55 - normalized * 0.43, 0.64, 0.22 + normalized * 0.28);
    colors.push(color.r, color.g, color.b);
    position.setY(i, position.getY(i) + height / 4200);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const surface = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 }));
  surface.name = "singular-world-surface";
  world.add(surface);
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(10.28, 64, 40), new THREE.MeshBasicMaterial({ color: "#5ab6ff", transparent: true, opacity: 0.075, side: THREE.BackSide }));
  atmosphere.name = "shared-world-atmosphere";
  world.add(atmosphere);
}
buildWorldSurface();
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 11.2;
controls.maxDistance = 315;
controls.target.set(0, 0, 0);
controls.addEventListener("change", () => simulation.setCameraDistance((camera.position.length() - 10) * EARTH_RADIUS_KM / 10));
simulation.setCameraDistance((camera.position.length() - 10) * EARTH_RADIUS_KM / 10);
function resize() { const rect = canvasWrap.getBoundingClientRect(); camera.aspect = rect.width / Math.max(rect.height, 1); camera.updateProjectionMatrix(); renderer.setSize(rect.width, rect.height, false); }
window.addEventListener("resize", resize);
resize();
for (const button of document.querySelectorAll("[data-speed]")) button.addEventListener("click", () => { simulation.setSpeed(button.dataset.speed); document.querySelectorAll("[data-speed]").forEach((candidate) => candidate.classList.toggle("active", candidate === button)); });
let previous = performance.now();
function frame(now) { const deltaSeconds = Math.min((now - previous) / 1000, 0.1); previous = now; simulation.advance(deltaSeconds); controls.update(); const snapshot = simulation.snapshot(); yearReadout.textContent = Math.round(snapshot.yearBP).toLocaleString() + " years BP"; detailReadout.textContent = simulation.detailBand().label; renderer.render(scene, camera); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
export { scene, camera, simulation };

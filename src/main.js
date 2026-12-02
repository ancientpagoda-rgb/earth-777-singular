import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Body, GeoVector, HelioVector, SiderealTime } from "astronomy-engine";
import { ASTRONOMICAL_UNIT_KM, EARTH_RADIUS_KM, OPEN_DATA_LAYERS, SCENE_UNITS_PER_AU, WorldSimulation } from "./simulation.js";
import "./style.css";

const simulation = new WorldSimulation();
const canvasWrap = document.querySelector("#canvas-wrap");
const systemAnnotations = document.querySelector("#system-annotations");
const yearReadout = document.querySelector("#year");
const speedReadout = document.querySelector("#speed");
const scaleReadout = document.querySelector("#scale");
const celestialReadout = document.querySelector("#celestial");
const scene = new THREE.Scene();
const EARTH_SCENE_RADIUS = EARTH_RADIUS_KM / ASTRONOMICAL_UNIT_KM * SCENE_UNITS_PER_AU;
const STAR_CATALOG_RADIUS = 12000;
const earthRadiusScale = (radiusKm) => radiusKm / ASTRONOMICAL_UNIT_KM * SCENE_UNITS_PER_AU;
const camera = new THREE.PerspectiveCamera(42, 1, 0.000001, 30000);
camera.position.set(0, 0, 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
canvasWrap.appendChild(renderer.domElement);

const earthGroup = new THREE.Group();
const spaceGroup = new THREE.Group();
scene.add(earthGroup, spaceGroup);
const ambient = new THREE.HemisphereLight("#587797", "#02040b", 0.08);
scene.add(ambient);
const sunLight = new THREE.PointLight("#fff4d6", 250000, 0, 2);
scene.add(sunLight);

const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin("anonymous");
const imageryDate = new Date().toISOString().slice(0, 10);
const gibsMap = (layers, format = "image/jpeg", transparent = "false", time = imageryDate) => "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&layers=" + layers + "&styles=&format=" + format + "&transparent=" + transparent + "&version=1.1.1&height=1024&width=2048&srs=EPSG:4326&bbox=-180,-90,180,90&time=" + time;
const textureSources = {
  day: "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg",
  night: "https://unpkg.com/three-globe/example/img/earth-night.jpg",
  clouds: "https://unpkg.com/three-globe/example/img/earth-clouds.png",
  topography: "https://unpkg.com/three-globe/example/img/earth-topology.png"
};
const fallbackTextureSources = {
  day: gibsMap("MODIS_Terra_CorrectedReflectance_TrueColor"),
  night: gibsMap("VIIRS_CityLights_2012"),
  clouds: gibsMap("MODIS_Terra_Cloud_Fraction_Day", "image/png", "true")
};
const biomeTextureSource = gibsMap("Anthropogenic_Biomes_of_the_World_2001-2006", "image/png", "true", "2005-01-01");
const loadTexture = (url, onLoad, fallbackUrl) => textureLoader.load(url, (texture) => { texture.colorSpace = THREE.SRGBColorSpace; onLoad(texture); }, undefined, () => { if (fallbackUrl) loadTexture(fallbackUrl, onLoad); });

let surface;
let nightSurface;
let cloudSurface;
let biomeSurface;
let riverLayer;
let topologySampler;
let lastTerrainYear = Number.NaN;
let biomeVisible = true;
const scratchPoint = new THREE.Vector3();
const scratchNormal = new THREE.Vector3();

function updateWorldSurface() {
  if (!surface) return;
  const geometry = surface.geometry;
  const position = geometry.attributes.position;
  const base = surface.userData.basePositions;
  for (let i = 0; i < position.count; i += 1) {
    const offset = i * 3;
    scratchPoint.set(base[offset], base[offset + 1], base[offset + 2]);
    scratchNormal.copy(scratchPoint).normalize();
    const latitude = Math.asin(scratchNormal.y) * 180 / Math.PI;
    const longitude = Math.atan2(scratchNormal.z, scratchNormal.x) * 180 / Math.PI;
    const height = topologySampler ? topologySampler(latitude, longitude) : simulation.terrainHeightMeters(latitude, longitude);
    const elevation = earthRadiusScale(height / 1000);
    position.setXYZ(i, base[offset] + scratchNormal.x * elevation, base[offset + 1] + scratchNormal.y * elevation, base[offset + 2] + scratchNormal.z * elevation);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  lastTerrainYear = simulation.year;
}

function buildEarth() {
  const geometry = new THREE.SphereGeometry(EARTH_SCENE_RADIUS, 128, 80);
  surface = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#2b6281", roughness: 0.9, metalness: 0.02 }));
  surface.name = "open-data-earth-surface";
  surface.userData.basePositions = geometry.attributes.position.array.slice();
  earthGroup.add(surface);
  loadTexture(textureSources.day, (texture) => { surface.material.map = texture; surface.material.color.set("#ffffff"); surface.material.needsUpdate = true; }, fallbackTextureSources.day);

  nightSurface = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_SCENE_RADIUS * 1.002, 128, 80),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, sunDirection: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: `varying vec2 vUv; varying vec3 vWorldNormal; void main() { vUv = uv; vWorldNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sunDirection; varying vec2 vUv; varying vec3 vWorldNormal; void main() { float sunFacing = dot(normalize(vWorldNormal), normalize(sunDirection)); float night = 1.0 - smoothstep(-0.18, 0.04, sunFacing); vec3 lights = texture2D(map, vUv).rgb; float brightness = dot(lights, vec3(0.299, 0.587, 0.114)); float alpha = brightness * night * 0.9; if (alpha < 0.01) discard; gl_FragColor = vec4(lights * vec3(1.0, 0.4, 0.09) * night * 2.0, alpha); }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  nightSurface.name = "open-data-night-lights";
  earthGroup.add(nightSurface);
  loadTexture(textureSources.night, (texture) => { nightSurface.material.uniforms.map.value = texture; nightSurface.material.needsUpdate = true; }, fallbackTextureSources.night);

  cloudSurface = new THREE.Mesh(new THREE.SphereGeometry(EARTH_SCENE_RADIUS * 1.016, 96, 64), new THREE.MeshPhongMaterial({ color: "#ffffff", transparent: true, opacity: 0.24, depthWrite: false }));
  cloudSurface.name = "open-data-cloud-layer";
  earthGroup.add(cloudSurface);
  loadTexture(textureSources.clouds, (texture) => { cloudSurface.material.map = texture; cloudSurface.material.alphaMap = texture; cloudSurface.material.needsUpdate = true; }, fallbackTextureSources.clouds);

  biomeSurface = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_SCENE_RADIUS * 1.008, 96, 64),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.34, alphaTest: 0.01, depthWrite: false })
  );
  biomeSurface.name = "open-data-biome-overlay";
  biomeSurface.visible = biomeVisible;
  earthGroup.add(biomeSurface);
  loadTexture(biomeTextureSource, (texture) => { biomeSurface.material.map = texture; biomeSurface.material.alphaMap = texture; biomeSurface.material.needsUpdate = true; });

  loadTexture(textureSources.topography, (texture) => {
    const source = texture.image;
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = source.naturalWidth || source.width;
    sampleCanvas.height = source.naturalHeight || source.height;
    const context = sampleCanvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    topologySampler = (latitude, longitude) => {
      const x = Math.min(sampleCanvas.width - 1, Math.max(0, Math.floor((longitude + 180) / 360 * sampleCanvas.width)));
      const y = Math.min(sampleCanvas.height - 1, Math.max(0, Math.floor((90 - latitude) / 180 * sampleCanvas.height)));
      const index = (y * sampleCanvas.width + x) * 4;
      const luminance = (pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722) / 255;
      return Math.round((luminance - 0.5) * 6200);
    };
    updateWorldSurface();
  });

  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(EARTH_SCENE_RADIUS * 1.02, 64, 40), new THREE.MeshBasicMaterial({ color: "#58b8ff", transparent: true, opacity: 0.095, side: THREE.BackSide, depthWrite: false }));
  atmosphere.name = "open-data-atmosphere-shell";
  earthGroup.add(atmosphere);
  updateWorldSurface();
}

function geographicPoint(latitude, longitude, radius, target = new THREE.Vector3()) {
  const lat = latitude * Math.PI / 180;
  const lon = longitude * Math.PI / 180;
  const cosLatitude = Math.cos(lat);
  // SphereGeometry's UV seam starts at -180° and advances with a negative
  // geographic longitude on its Z axis. Match that handedness so rivers sit
  // on the same coastlines as the equirectangular Blue Marble texture.
  return target.set(cosLatitude * Math.cos(lon) * radius, Math.sin(lat) * radius, -cosLatitude * Math.sin(lon) * radius);
}

function addRiverCoordinates(coordinates, positions, radius) {
  for (let index = 1; index < coordinates.length; index += 1) {
    const start = geographicPoint(coordinates[index - 1][1], coordinates[index - 1][0], radius);
    const end = geographicPoint(coordinates[index][1], coordinates[index][0], radius);
    positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
  }
}

function loadRiverLayer() {
  fetch("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson")
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("river data unavailable")))
    .then((data) => {
      const positions = [];
      const radius = EARTH_SCENE_RADIUS * 1.012;
      for (const feature of data.features || []) {
        const geometry = feature.geometry;
        if (!geometry) continue;
        if (geometry.type === "LineString") addRiverCoordinates(geometry.coordinates, positions, radius);
        if (geometry.type === "MultiLineString") for (const line of geometry.coordinates) addRiverCoordinates(line, positions, radius);
      }
      if (!positions.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      riverLayer = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: "#42b9e8", transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }));
      riverLayer.name = "open-data-river-network";
      earthGroup.add(riverLayer);
    })
    .catch(() => {});
}

function buildStarCatalogFallback() {
  const positions = new Float32Array(4800 * 3);
  let state = 0x777777;
  for (let i = 0; i < 4800; i += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const u = state / 4294967296;
    state = (state * 1664525 + 1013904223) >>> 0;
    const v = state / 4294967296;
    const y = 2 * u - 1;
    const radius = Math.sqrt(1 - y * y);
    const angle = v * Math.PI * 2;
    positions[i * 3] = radius * Math.cos(angle) * STAR_CATALOG_RADIUS;
    positions[i * 3 + 1] = y * STAR_CATALOG_RADIUS;
    positions[i * 3 + 2] = radius * Math.sin(angle) * STAR_CATALOG_RADIUS;
  }
  return positions;
}

function addStars(positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ color: "#d9edff", size: 1.05, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
  stars.name = "open-data-star-catalog";
  spaceGroup.add(stars);
}

function addMilkyWay() {
  const count = 28000;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  let state = 0x777777;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = 0; index < count; index += 1) {
    const longitude = random() * Math.PI * 2;
    const latitude = (random() - 0.5) * (0.12 + random() * 0.22);
    const radius = 6400 + random() * 3300;
    const cosLatitude = Math.cos(latitude);
    const offset = index * 3;
    positions[offset] = cosLatitude * Math.cos(longitude) * radius;
    positions[offset + 1] = Math.sin(latitude) * radius;
    positions[offset + 2] = cosLatitude * Math.sin(longitude) * radius;
    const galacticCore = Math.pow(Math.max(0, Math.cos(longitude)), 8);
    const warm = random() * 0.22 + galacticCore * 0.16;
    colors[offset] = 0.45 + warm;
    colors[offset + 1] = 0.56 + warm * 0.65;
    colors[offset + 2] = 0.78 + warm * 0.35;
    sizes[index] = 1.2 + random() * 3.4 + galacticCore * 2.4;
    alphas[index] = 0.035 + random() * 0.16 + galacticCore * 0.08;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  const galaxy = new THREE.Points(geometry, new THREE.ShaderMaterial({
    vertexShader: "attribute vec3 aColor; attribute float aSize; attribute float aAlpha; varying vec3 vColor; varying float vAlpha; void main() { vColor = aColor; vAlpha = aAlpha; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; gl_Position = projectionMatrix * mvPosition; }",
    fragmentShader: "varying vec3 vColor; varying float vAlpha; void main() { float distanceFromCenter = distance(gl_PointCoord, vec2(0.5)); if (distanceFromCenter > 0.5) discard; float glow = 1.0 - smoothstep(0.0, 0.5, distanceFromCenter); gl_FragColor = vec4(vColor, vAlpha * glow); }",
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false
  }));
  galaxy.name = "open-data-milky-way";
  galaxy.rotation.set(0.44, -0.82, 0.18);
  spaceGroup.add(galaxy);
}

function loadOpenStarCatalog() {
  fetch("https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/stars.6.json")
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("star catalog unavailable")))
    .then((data) => {
      const features = Array.isArray(data.features) ? data.features : [];
      const positions = new Float32Array(Math.min(features.length, 12000) * 3);
      features.slice(0, 12000).forEach((feature, index) => {
        const [rightAscension, declination] = feature.geometry.coordinates;
        const ra = rightAscension * Math.PI / 180;
        const dec = declination * Math.PI / 180;
        const radius = Math.cos(dec);
        positions[index * 3] = radius * Math.cos(ra) * STAR_CATALOG_RADIUS;
        positions[index * 3 + 1] = Math.sin(dec) * STAR_CATALOG_RADIUS;
        positions[index * 3 + 2] = radius * Math.sin(ra) * STAR_CATALOG_RADIUS;
      });
      addStars(positions);
    })
    .catch(() => addStars(buildStarCatalogFallback()));
}

const planetSpecs = [
  [Body.Mercury, 2439.7, "#a99683"], [Body.Venus, 6051.8, "#d9b37e"], [Body.Mars, 3389.5, "#c35c45"],
  [Body.Jupiter, 69911, "#d1b18b"], [Body.Saturn, 58232, "#d8c28f"], [Body.Uranus, 25362, "#91c9d6"], [Body.Neptune, 24622, "#5c85db"]
];
const planets = planetSpecs.map(([body, radius, tint]) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadiusScale(radius), 24, 16), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.76, emissive: tint, emissiveIntensity: 0.035 }));
  mesh.name = "open-data-" + body.toLowerCase();
  mesh.userData = { body, radius, label: body.toUpperCase(), annotationClass: body === Body.Earth ? "earth" : "" };
  spaceGroup.add(mesh);
  return mesh;
});
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadiusScale(695700), 32, 20), new THREE.MeshBasicMaterial({ color: "#ffd27a" }));
sunMesh.name = "open-data-sun";
spaceGroup.add(sunMesh);
const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadiusScale(1737.4), 24, 16), new THREE.MeshStandardMaterial({ color: "#aeb6c1", roughness: 0.96 }));
moonMesh.name = "open-data-moon";
moonMesh.userData = { label: "MOON", annotationClass: "moon" };
spaceGroup.add(moonMesh);

const annotationObjects = [
  { object: sunMesh, label: "SUN", className: "sun", color: "#ffd27a", offset: [10, -26] },
  { object: earthGroup, label: "EARTH", className: "earth", color: "#72c8ff", offset: [10, 14] },
  ...planets.map((planet) => ({
    object: planet,
    label: planet.userData.label,
    className: planet.userData.annotationClass,
    color: planet.material.color.getHexString(),
    offset: { MERCURY: [10, -48], VENUS: [10, -30], MARS: [10, 30] }[planet.userData.label] || [10, -50]
  })),
  { object: moonMesh, label: "MOON", className: "moon", color: "#aeb6c1", offset: [10, 34] }
];
const annotationElements = annotationObjects.map(({ label, className, color, offset }) => {
  const element = document.createElement("span");
  element.className = "system-annotation " + className;
  element.textContent = label;
  element.style.setProperty("--annotation-color", color);
  element.style.setProperty("--annotation-dx", offset[0] + "px");
  element.style.setProperty("--annotation-dy", offset[1] + "px");
  systemAnnotations?.appendChild(element);
  return element;
});

function updateSystemAnnotations() {
  const visible = viewMode === "system";
  systemAnnotations?.classList.toggle("visible", visible);
  if (!visible) return;
  annotationObjects.forEach(({ object }, index) => {
    const element = annotationElements[index];
    const screenPoint = object.getWorldPosition(new THREE.Vector3()).project(camera);
    const onScreen = screenPoint.z > -1 && screenPoint.z < 1 && screenPoint.x > -1.05 && screenPoint.x < 1.05 && screenPoint.y > -1.05 && screenPoint.y < 1.05;
    element.hidden = !onScreen;
    if (onScreen) {
      element.style.left = ((screenPoint.x * 0.5 + 0.5) * 100) + "%";
      element.style.top = ((-screenPoint.y * 0.5 + 0.5) * 100) + "%";
    }
  });
}

let orbitGuides;
function addOrbitGuides() {
  orbitGuides = new THREE.Group();
  orbitGuides.name = "true-scale-orbit-guides";
  const radiiAu = [0.387, 0.723, 1, 1.524, 5.203, 9.537, 19.191, 30.07];
  const material = new THREE.LineBasicMaterial({ color: "#6e9bb8", transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false });
  for (const radiusAu of radiiAu) {
    const points = [];
    for (let index = 0; index < 256; index += 1) {
      const angle = index / 256 * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * radiusAu * SCENE_UNITS_PER_AU, 0, Math.sin(angle) * radiusAu * SCENE_UNITS_PER_AU));
    }
    const orbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
    orbit.name = "true-scale-orbit-guide-" + radiusAu;
    orbitGuides.add(orbit);
  }
  orbitGuides.visible = false;
  spaceGroup.add(orbitGuides);
}

function updateSpaceLayer() {
  const simulationDate = simulation.simulationDate();
  const toSceneVector = (vector) => new THREE.Vector3(vector.x, vector.z, vector.y).multiplyScalar(SCENE_UNITS_PER_AU);
  const earthPosition = toSceneVector(HelioVector(Body.Earth, simulationDate));
  earthGroup.position.copy(earthPosition);
  sunMesh.position.set(0, 0, 0);
  sunLight.position.set(0, 0, 0);
  if (nightSurface) nightSurface.material.uniforms.sunDirection.value.copy(earthPosition).multiplyScalar(-1).normalize();
  for (const planet of planets) {
    planet.position.copy(toSceneVector(HelioVector(planet.userData.body, simulationDate)));
    planet.scale.setScalar(1);
  }
  const moonVector = GeoVector(Body.Moon, simulationDate, true);
  moonMesh.position.copy(earthPosition).add(toSceneVector(moonVector));
  earthGroup.rotation.y = SiderealTime(simulationDate) * Math.PI * 2 / 24;
  if (cloudSurface) cloudSurface.rotation.y = earthGroup.rotation.y * 1.015;
}

buildEarth();
loadRiverLayer();
addMilkyWay();
loadOpenStarCatalog();
addOrbitGuides();

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = EARTH_SCENE_RADIUS * 1.15;
controls.maxDistance = 20000;
controls.target.set(0, 0, 0);
let viewMode = "local";
const viewButtons = [...document.querySelectorAll("[data-view]")];
const biomeButton = document.querySelector("[data-biomes]");
function cameraDistanceKm() { return camera.position.distanceTo(controls.target) / SCENE_UNITS_PER_AU * ASTRONOMICAL_UNIT_KM; }
function setView(mode) {
  viewMode = mode === "system" ? "system" : "local";
  controls.enableDamping = viewMode === "system";
  if (viewMode === "system") {
    controls.target.set(0, 0, 0);
    if (orbitGuides) orbitGuides.visible = true;
    camera.position.set(0, 1800, 4200);
  } else {
    if (orbitGuides) orbitGuides.visible = false;
    controls.target.copy(earthGroup.position);
    const sunDirection = earthGroup.position.clone().multiplyScalar(-1).normalize();
    const reference = Math.abs(sunDirection.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(sunDirection, reference).normalize();
    const viewDirection = sunDirection.multiplyScalar(0.55).add(tangent.multiplyScalar(0.835).normalize()).normalize();
    camera.position.copy(earthGroup.position).add(viewDirection.multiplyScalar(EARTH_SCENE_RADIUS * 3.4));
  }
  simulation.setCameraDistance(cameraDistanceKm());
  setActive(viewButtons, viewButtons.find((button) => button.dataset.view === viewMode));
  controls.update();
}
function setBiomeVisible(visible) {
  biomeVisible = Boolean(visible);
  if (biomeSurface) biomeSurface.visible = biomeVisible;
  if (biomeButton) {
    biomeButton.classList.toggle("active", biomeVisible);
    biomeButton.setAttribute("aria-pressed", String(biomeVisible));
  }
}
controls.addEventListener("change", () => simulation.setCameraDistance(cameraDistanceKm()));

function formatDistance(distanceKm) {
  if (distanceKm >= 1_000_000) return (distanceKm / 1_000_000).toFixed(1) + "M KM";
  if (distanceKm >= 1_000) return Math.round(distanceKm).toLocaleString() + " KM";
  return Math.round(distanceKm) + " KM";
}
function updateHud(snapshot) {
  yearReadout.textContent = snapshot.timeLabel;
  speedReadout.textContent = snapshot.speed === 0 ? "PAUSED" : snapshot.speed + "× " + (snapshot.speed === 1 ? "REAL TIME" : "ACCELERATED");
  scaleReadout.textContent = viewMode === "system" ? "TRUE SCALE · 1 AU = 149,597,870 KM" : "TRUE EARTH RADIUS · 6,371 KM · " + formatDistance(snapshot.cameraDistanceKm) + " VIEW DISTANCE";
  celestialReadout.textContent = snapshot.speed === 0 ? "HELIOCENTRIC · EPHEMERIS PAUSED" : snapshot.speed === 1 ? "HELIOCENTRIC · REAL-TIME EPHEMERIS" : "HELIOCENTRIC · " + snapshot.speed + "× EPHEMERIS";
}

function resize() { const rect = canvasWrap.getBoundingClientRect(); camera.aspect = rect.width / Math.max(rect.height, 1); camera.updateProjectionMatrix(); renderer.setSize(rect.width, rect.height, false); }
window.addEventListener("resize", resize);
resize();

const speedButtons = [...document.querySelectorAll("[data-speed]")];
const directionButtons = [...document.querySelectorAll("[data-direction]")];
function setActive(buttons, active) { buttons.forEach((candidate) => candidate.classList.toggle("active", candidate === active)); }
for (const button of viewButtons) button.addEventListener("click", () => setView(button.dataset.view));
biomeButton?.addEventListener("click", () => setBiomeVisible(!biomeVisible));
for (const button of speedButtons) button.addEventListener("click", () => { simulation.setSpeed(button.dataset.speed); setActive(speedButtons, button); });
for (const button of directionButtons) button.addEventListener("click", () => { simulation.setDirection(button.dataset.direction); simulation.setSpeed(1); setActive(directionButtons, button); setActive(speedButtons, speedButtons.find((candidate) => candidate.dataset.speed === "1")); });
document.querySelector("[data-present]").addEventListener("click", () => { simulation.setPresent(); setActive(directionButtons, document.querySelector("[data-present]")); setActive(speedButtons, speedButtons.find((candidate) => candidate.dataset.speed === "1")); updateWorldSurface(); updateSpaceLayer(); });

let previous = performance.now();
function frame(now) {
  const deltaSeconds = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  simulation.advance(deltaSeconds);
  updateSpaceLayer();
  updateSystemAnnotations();
  if (viewMode === "local") {
    const offset = camera.position.clone().sub(controls.target);
    controls.target.copy(earthGroup.position);
    camera.position.copy(earthGroup.position).add(offset);
  }
  controls.update();
  updateHud(simulation.snapshot());
  if (Math.abs(simulation.year - lastTerrainYear) >= 0.5) updateWorldSurface();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
updateSpaceLayer();
setView("local");
requestAnimationFrame(frame);

export { scene, camera, simulation, OPEN_DATA_LAYERS };

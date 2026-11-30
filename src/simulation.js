export const EARTH_RADIUS_KM = 6371;
const DETAIL_BANDS = Object.freeze([
  { id: "orbital", label: "ORBITAL DETAIL", maxDistanceKm: 2_000_000 },
  { id: "regional", label: "REGIONAL DETAIL", maxDistanceKm: 250_000 },
  { id: "landscape", label: "LANDSCAPE DETAIL", maxDistanceKm: 25_000 },
  { id: "ground", label: "GROUND DETAIL", maxDistanceKm: Infinity }
]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrapLongitude = (longitude) => ((longitude + 180) % 360 + 360) % 360 - 180;
export class WorldSimulation {
  constructor({ yearBP = 777_000, seed = 777 } = {}) { this.yearBP = yearBP; this.seed = seed; this.speed = 1; this.cameraDistanceKm = 2_000_000; this.focus = { latitude: 0, longitude: 0 }; this.elapsedSeconds = 0; }
  setSpeed(speed) { this.speed = clamp(Number(speed) || 0, 0, 100); }
  setCameraDistance(distanceKm) { this.cameraDistanceKm = clamp(Number(distanceKm) || EARTH_RADIUS_KM, EARTH_RADIUS_KM, 2_000_000); return this.detailBand(); }
  setFocus(latitude, longitude) { this.focus = { latitude: clamp(Number(latitude) || 0, -90, 90), longitude: wrapLongitude(Number(longitude) || 0) }; return { ...this.focus }; }
  advance(realSeconds) { const seconds = Math.max(0, Number(realSeconds) || 0); this.elapsedSeconds += seconds; this.yearBP = Math.max(0, this.yearBP - seconds * this.speed * 10); return this.snapshot(); }
  detailBand() {
    if (this.cameraDistanceKm > 250_000) return DETAIL_BANDS[0];
    if (this.cameraDistanceKm > 25_000) return DETAIL_BANDS[1];
    if (this.cameraDistanceKm > EARTH_RADIUS_KM) return DETAIL_BANDS[2];
    return DETAIL_BANDS[3];
  }
  terrainHeightMeters(latitude, longitude) { const lat = latitude * Math.PI / 180; const lon = longitude * Math.PI / 180; const phase = this.yearBP / 100_000 + this.seed * 0.013; return Math.round(1800 * Math.sin(lat * 3.1 + phase * 0.17) * Math.cos(lon * 2.2 - phase * 0.11) + 700 * Math.sin(lon * 5.7 + lat * 1.4) + 180 * Math.cos(lat * 9 - lon * 3 + phase)); }
  snapshot() { return { yearBP: this.yearBP, speed: this.speed, elapsedSeconds: this.elapsedSeconds, cameraDistanceKm: this.cameraDistanceKm, detail: this.detailBand().id, focus: { ...this.focus } }; }
}
export { DETAIL_BANDS, wrapLongitude };

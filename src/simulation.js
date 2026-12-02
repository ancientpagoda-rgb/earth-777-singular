import * as Astronomy from "astronomy-engine";

export const EARTH_RADIUS_KM = 6371;
export const ASTRONOMICAL_UNIT_KM = 149597870.7;
export const SCENE_UNITS_PER_AU = 100;
const DAYS_PER_YEAR = 365.2425;
export const ACTUAL_TIME_SCALE = 1;
export const REAL_TIME_YEARS_PER_SECOND = 1 / (DAYS_PER_YEAR * 86400);
export const OPEN_DATA_LAYERS = Object.freeze({
  orbitalEphemeris: {
    name: "Astronomy Engine",
    url: "https://github.com/cosinekitty/astronomy",
    license: "MIT"
  },
  earthDay: {
    name: "NASA Visible Earth Blue Marble",
    url: "https://gibs.earthdata.nasa.gov/",
    license: "NASA public domain"
  },
  earthNight: {
    name: "NASA Black Marble",
    url: "https://gibs.earthdata.nasa.gov/",
    license: "NASA public domain"
  },
  cloudLayer: {
    name: "NASA Earth Observatory cloud imagery",
    url: "https://gibs.earthdata.nasa.gov/",
    license: "NASA public domain"
  },
  terrain: {
    name: "ETOPO global relief model",
    url: "https://www.ncei.noaa.gov/products/etopo-global-relief-model",
    license: "NOAA public domain"
  },
  rivers: {
    name: "Natural Earth river and lake centerlines",
    url: "https://github.com/nvkelso/natural-earth-vector",
    license: "Public domain"
  },
  biomes: {
    name: "NASA GIBS Anthropogenic Biomes of the World 2001-2006",
    url: "https://gibs.earthdata.nasa.gov/",
    license: "NASA public domain"
  },
  starCatalog: {
    name: "D3 Celestial / OpenNGC star data",
    url: "https://github.com/ofrohn/d3-celestial",
    license: "BSD-3-Clause"
  },
  milkyWay: {
    name: "NASA Milky Way galactic reference",
    url: "https://science.nasa.gov/universe/galaxies/milky-way/",
    license: "NASA public information"
  }
});

const DETAIL_BANDS = Object.freeze([
  { id: "orbital", label: "ORBITAL DETAIL", maxDistanceKm: 2_000_000 },
  { id: "regional", label: "REGIONAL DETAIL", maxDistanceKm: 250_000 },
  { id: "landscape", label: "LANDSCAPE DETAIL", maxDistanceKm: 25_000 },
  { id: "ground", label: "GROUND DETAIL", maxDistanceKm: Infinity }
]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrapLongitude = (longitude) => ((longitude + 180) % 360 + 360) % 360 - 180;

export class WorldSimulation {
  constructor({ year = 0, seed = 777 } = {}) {
    this.year = year;
    this.seed = seed;
    this.presentDate = new Date();
    this.speed = ACTUAL_TIME_SCALE;
    this.direction = 1;
    this.cameraDistanceKm = 2_000_000;
    this.focus = { latitude: 0, longitude: 0 };
    this.elapsedSeconds = 0;
  }
  setSpeed(speed) { this.speed = clamp(Number(speed) || 0, 0, 100); return this.speed; }
  setDirection(direction) { this.direction = Number(direction) < 0 ? -1 : 1; return this.direction; }
  setPresent() { this.presentDate = new Date(); this.year = 0; this.speed = ACTUAL_TIME_SCALE; this.direction = 1; return this.snapshot(); }
  setCameraDistance(distanceKm) { this.cameraDistanceKm = clamp(Number(distanceKm) || EARTH_RADIUS_KM, EARTH_RADIUS_KM, 2_000_000); return this.detailBand(); }
  setFocus(latitude, longitude) { this.focus = { latitude: clamp(Number(latitude) || 0, -90, 90), longitude: wrapLongitude(Number(longitude) || 0) }; return { ...this.focus }; }
  advance(realSeconds) { const seconds = Math.max(0, Number(realSeconds) || 0); this.elapsedSeconds += seconds; this.year += seconds * REAL_TIME_YEARS_PER_SECOND * this.speed * this.direction; return this.snapshot(); }
  simulationDate(now = this.presentDate) { return new Date(new Date(now).getTime() + this.year * DAYS_PER_YEAR * 86400000); }
  timeLabel() { const amount = Math.round(Math.abs(this.year)); if (amount === 0) return "PRESENT DAY"; return amount.toLocaleString() + (this.year < 0 ? " years BP" : " years ahead"); }
  detailBand() {
    if (this.cameraDistanceKm > 250_000) return DETAIL_BANDS[0];
    if (this.cameraDistanceKm > 25_000) return DETAIL_BANDS[1];
    if (this.cameraDistanceKm > EARTH_RADIUS_KM) return DETAIL_BANDS[2];
    return DETAIL_BANDS[3];
  }
  terrainHeightMeters(latitude, longitude) { const lat = latitude * Math.PI / 180; const lon = longitude * Math.PI / 180; const phase = this.year / 100_000 + this.seed * 0.013; return Math.round(1800 * Math.sin(lat * 3.1 + phase * 0.17) * Math.cos(lon * 2.2 - phase * 0.11) + 700 * Math.sin(lon * 5.7 + lat * 1.4) + 180 * Math.cos(lat * 9 - lon * 3 + phase)); }
  ephemeris(body, now = this.presentDate) { return Astronomy.GeoVector(body, this.simulationDate(now), true); }
  snapshot() { return { year: this.year, speed: this.speed, direction: this.direction, elapsedSeconds: this.elapsedSeconds, cameraDistanceKm: this.cameraDistanceKm, detail: this.detailBand().id, focus: { ...this.focus }, timeLabel: this.timeLabel() }; }
}

export { DETAIL_BANDS, wrapLongitude, DAYS_PER_YEAR };

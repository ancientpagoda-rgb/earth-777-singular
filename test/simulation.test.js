import test from "node:test";
import assert from "node:assert/strict";
import { Body } from "astronomy-engine";
import { ACTUAL_TIME_SCALE, DAYS_PER_YEAR, DETAIL_BANDS, OPEN_DATA_LAYERS, WorldSimulation, wrapLongitude } from "../src/simulation.js";

test("simulation opens running at actual speed and moves in both time directions", () => {
  const simulation = new WorldSimulation({ seed: 7 });
  assert.equal(simulation.year, 0);
  assert.equal(simulation.speed, ACTUAL_TIME_SCALE);
  assert.equal(simulation.timeLabel(), "PRESENT DAY");
  simulation.setDirection(-1);
  simulation.advance(2);
  assert.equal(simulation.year, -2);
  assert.equal(simulation.timeLabel(), "2 years BP");
  simulation.setDirection(1);
  simulation.advance(1);
  assert.equal(simulation.year, -1);
  simulation.setPresent();
  assert.equal(simulation.timeLabel(), "PRESENT DAY");
  assert.equal(simulation.speed, ACTUAL_TIME_SCALE);
});

test("detail bands, source registry, and terrain sampling are deterministic", () => {
  assert.deepEqual(DETAIL_BANDS.map(({ id }) => id), ["orbital", "regional", "landscape", "ground"]);
  const a = new WorldSimulation({ seed: 99 });
  const b = new WorldSimulation({ seed: 99 });
  assert.equal(a.terrainHeightMeters(42, -71), b.terrainHeightMeters(42, -71));
  assert.notEqual(a.terrainHeightMeters(42, -71), a.terrainHeightMeters(-42, 71));
  assert.equal(wrapLongitude(540), -180);
  assert.equal(a.simulationDate(new Date("2026-01-01T00:00:00Z")).getUTCFullYear(), 2026);
  assert.ok(Math.abs(a.simulationDate(new Date("2026-01-01T00:00:00Z"),).getTime() - new Date("2026-01-01T00:00:00Z").getTime()) < DAYS_PER_YEAR * 86400000);
  assert.ok(Object.values(OPEN_DATA_LAYERS).every(({ url, license }) => url.startsWith("https://") && license));
  assert.ok(OPEN_DATA_LAYERS.terrain && OPEN_DATA_LAYERS.cloudLayer);
  assert.ok(a.ephemeris(Body.Mars).x !== undefined);
});

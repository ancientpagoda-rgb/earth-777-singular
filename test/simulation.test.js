import test from "node:test";
import assert from "node:assert/strict";
import { Body } from "astronomy-engine";
import { ACTUAL_TIME_SCALE, DAYS_PER_YEAR, DETAIL_BANDS, OPEN_DATA_LAYERS, REAL_TIME_YEARS_PER_SECOND, WorldSimulation, wrapLongitude } from "../src/simulation.js";

test("simulation opens running at actual speed and moves in both time directions", () => {
  const simulation = new WorldSimulation({ seed: 7 });
  assert.equal(simulation.year, 0);
  assert.equal(simulation.speed, ACTUAL_TIME_SCALE);
  assert.equal(simulation.timeLabel(), "PRESENT DAY");
  simulation.setDirection(-1);
  simulation.advance(DAYS_PER_YEAR * 86400 * 2);
  assert.ok(Math.abs(simulation.year + 2) < 1e-9);
  assert.equal(simulation.timeLabel(), "2 years BP");
  simulation.setDirection(1);
  simulation.advance(DAYS_PER_YEAR * 86400);
  assert.ok(Math.abs(simulation.year + 1) < 1e-9);
  simulation.setPresent();
  assert.equal(simulation.timeLabel(), "PRESENT DAY");
  assert.equal(simulation.speed, ACTUAL_TIME_SCALE);
  assert.equal(REAL_TIME_YEARS_PER_SECOND, 1 / (DAYS_PER_YEAR * 86400));
});

test("real-time date advancement preserves sub-day precision", () => {
  const simulation = new WorldSimulation();
  const before = simulation.simulationDate();
  simulation.advance(1);
  const after = simulation.simulationDate();
  assert.equal(after.getTime() - before.getTime(), 1000);
  simulation.setSpeed(0);
  const paused = simulation.simulationDate();
  simulation.advance(10);
  assert.equal(simulation.simulationDate().getTime(), paused.getTime());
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
  assert.ok(OPEN_DATA_LAYERS.terrain && OPEN_DATA_LAYERS.cloudLayer && OPEN_DATA_LAYERS.rivers && OPEN_DATA_LAYERS.biomes && OPEN_DATA_LAYERS.milkyWay);
  assert.ok(a.ephemeris(Body.Mars).x !== undefined);
});

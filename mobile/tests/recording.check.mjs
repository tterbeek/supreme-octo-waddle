import test from "node:test";
import assert from "node:assert/strict";
import { defaultRecordingGps, elapsedRecordingTime, makeGpx, previewRoute } from "../src/recording-service.ts";
import { decodeRoute } from "../../supabase/functions/_shared/activityRoute.ts";

const points = [[50, 4, 1000, 1], [50.001, 4, 2000, 1], [51, 5, 8000, 2]];
test("Only common outdoor activity types default to GPS", () => {
  for (const type of ["run", "ride", "walk", "hike"]) assert.equal(defaultRecordingGps(type), true, type);
  for (const type of ["strength", "yoga", "dance", "swim", "meditation", "other", "restore"]) {
    assert.equal(defaultRecordingGps(type), false, type);
  }
});
test("GPX keeps paused segments separate and preserves sample times", () => {
  const gpx = makeGpx(points);
  assert.match(gpx, /<\/trkseg><trkseg><trkpt lat="51" lon="5">/);
  assert.match(gpx, /1970-01-01T00:00:08.000Z/);
});
test("Journal preview uses the existing route format without a line across a pause", () => {
  assert.deepEqual(decodeRoute(previewRoute(points)), [[50, 4], [50.001, 4]]);
  assert.equal(previewRoute([points[0], points[2]]), null);
});


test("stopwatch shows completed seconds, rolls over minutes and supports long sessions", () => {
  assert.equal(elapsedRecordingTime(999), "00:00");
  assert.equal(elapsedRecordingTime(61000), "01:01");
  assert.equal(elapsedRecordingTime(3661999), "01:01:01");
});

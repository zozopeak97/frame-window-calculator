import test from "node:test";
import assert from "node:assert/strict";
import { frameWindow } from "./frame-window.mjs";

test("integer rate and half-open interval", () => {
  assert.deepEqual(frameWindow(24, 48, 120), { frames: 72, seconds: 3, nonDropFrame: "00:00:03:00" });
});
test("fractional rate separates real duration from NDF timecode", () => {
  const r = frameWindow("30000/1001", 0, 1800);
  assert.equal(r.frames, 1800);
  assert.ok(Math.abs(r.seconds - 60.06) < 1e-9);
  assert.equal(r.nonDropFrame, "00:01:00:00");
});
test("reversed range and malformed values are rejected", () => {
  for (const args of [[25, 500, 450], ["24/0", 0, 2], [24, "", 2], [24, 0, 2.3]]) {
    assert.throws(() => frameWindow(...args), RangeError);
  }
});
test("same frame gives zero duration and frame patterns allow 3 digits", () => {
  assert.deepEqual(frameWindow(24, 2, 2), { frames: 0, seconds: 0, nonDropFrame: "00:00:00:00" });
  assert.equal(frameWindow(120, 0, 101).nonDropFrame, "00:00:00:101");
});

test("zero denominator gets its own message and is never treated as a normal rate", () => {
  assert.throws(() => frameWindow("30/0", 0, 100), /denominator cannot be zero/);
  assert.throws(() => frameWindow("30/1", 500, 400), /End frame/);
});
test("decimal FPS is distinct from the exact broadcast fraction", () => {
  const broadcast = frameWindow("30000/1001", 0, 1800);
  const literal = frameWindow("29.97", 0, 1800);
  assert.equal(broadcast.seconds.toFixed(6), "60.060000");
  assert.equal(literal.seconds.toFixed(6), "60.060060");
  assert.equal(frameWindow("60000/1001", 0, 1800).seconds.toFixed(6), "30.030000");
});


test("field errors identify the first input that needs correction", () => {
  for (const [fps, start, end, field] of [
    ["30/0", "bad", "bad", "fps"],
    [24, "bad", "bad", "start"],
    [24, 10, "bad", "end"],
    [24, 10, 9, "end"],
  ]) {
    assert.throws(() => frameWindow(fps, start, end), { name: "RangeError", field });
  }
});

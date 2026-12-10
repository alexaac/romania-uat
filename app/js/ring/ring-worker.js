// Runs buildRing off the main thread (module worker), so the bands never block scrolling on a slow phone.
// The page falls back to the main thread when module workers are not available.
import { buildRing } from "./ring.js";

let ready = import("../../vendor/d3-7.9.0/d3.min.js").then(() => self.d3.contours);
self.onmessage = async (e) => {
  const { id, input } = e.data;
  try {
    const contours = await ready;
    self.postMessage({ id, out: buildRing(input, contours) });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};

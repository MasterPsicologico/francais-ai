import assert from "node:assert/strict";
import { createSilenceFinalizer } from "../src/lib/live-speech-timing.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  let finalized = 0;
  const detector = createSilenceFinalizer(() => finalized++, 80);

  detector.activity();
  await wait(45);
  detector.activity();
  await wait(45);
  assert.equal(finalized, 0, "speech activity must reset the silence timer");
  await wait(50);
  assert.equal(finalized, 1, "simulated silence must finalize exactly once");
  await wait(90);
  assert.equal(finalized, 1, "a finalized session must not finalize repeatedly");
  detector.close();

  let cancelled = 0;
  const cancelledDetector = createSilenceFinalizer(() => cancelled++, 40);
  cancelledDetector.activity();
  cancelledDetector.cancel();
  await wait(60);
  assert.equal(cancelled, 0, "manual stop must cancel the silence timer");
  cancelledDetector.close();

  console.log("OK: silence timer resets on speech, finalizes once, and cancels on manual stop.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

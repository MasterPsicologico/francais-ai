import assert from "node:assert/strict";
import { createSilenceFinalizer } from "../src/lib/live-speech-timing.mjs";
import { getTranslationLanguagePair } from "../src/lib/translation-language-pair.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  assert.equal(getTranslationLanguagePair("es-fr"), "es-us-en>en-fr", "Spanish to French must use supported English pivot pairs");
  assert.equal(getTranslationLanguagePair("fr-es"), "fr-en>en-es-us", "French to Spanish must use supported English pivot pairs");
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

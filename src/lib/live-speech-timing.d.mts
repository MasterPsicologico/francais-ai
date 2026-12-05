export function createSilenceFinalizer(onSilence: () => void, delayMs?: number): {
  activity: () => void;
  cancel: () => void;
  close: () => void;
};

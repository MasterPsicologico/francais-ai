export function createSilenceFinalizer(onSilence, delayMs = 2000) {
  let timer = null;
  let closed = false;
  return {
    activity() {
      if (closed) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (!closed) onSilence();
      }, delayMs);
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
    close() {
      closed = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }
  };
}

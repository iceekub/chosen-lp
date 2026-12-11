let yieldChannel: MessageChannel | null | undefined;
const yieldQueue: Array<() => void> = [];

function getYieldChannel(): MessageChannel | null {
  if (yieldChannel !== undefined) return yieldChannel;
  if (typeof MessageChannel !== 'undefined') {
    yieldChannel = new MessageChannel();
    yieldChannel.port1.onmessage = () => {
      const next = yieldQueue.shift();
      if (next) next();
    };
  } else {
    yieldChannel = null;
  }
  return yieldChannel;
}

/** Yield cleanly to the browser event loop between boot work slices so main thread stays responsive (<50ms). */
export function yieldToMain(): Promise<void> {
  const ch = getYieldChannel();
  if (ch) {
    return new Promise((resolve) => {
      yieldQueue.push(resolve);
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

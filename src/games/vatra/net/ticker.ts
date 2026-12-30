/** Ticks in a thread of its own: the timers of a hidden page run only once a second, and later once a minute. */
const here = globalThis as unknown as { onmessage: (e: MessageEvent<number>) => void; postMessage(data: unknown): void };
here.onmessage = ({ data }) => void setInterval(() => here.postMessage(0), data);

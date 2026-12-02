import type { ResourceEvent } from "@buntu-commons/contracts";
export type Options = {
  getTicket: () => Promise<{ ticket: string; expiresAt: string }>;
  onInvalidation: (event: ResourceEvent) => void;
  onState: (state: "connecting" | "live" | "disconnected") => void;
};
export function connectBoard(options: Options) {
  let stopped = false,
    socket: WebSocket | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    deadline: ReturnType<typeof setTimeout> | undefined,
    attempt = 0;
  function retry() {
    if (stopped) return;
    options.onState("disconnected");
    clearTimeout(deadline);
    clearTimeout(timer);
    timer = setTimeout(
      () => void connect(),
      Math.min(15000, 1000 * 2 ** Math.min(attempt++, 4)) + Math.random() * 250,
    );
  }
  async function connect() {
    if (stopped) return;
    options.onState("connecting");
    try {
      const { ticket } = await options.getTicket();
      if (stopped) return;
      const url =
        import.meta.env.VITE_WS_URL ??
        (location.protocol === "https:" ? "wss:" : "ws:") +
          "//" +
          location.hostname +
          ":3002/ws";
      const ws = new WebSocket(url);
      socket = ws;
      deadline = setTimeout(() => ws.close(), 8000);
      ws.onopen = () =>
        ws.send(JSON.stringify({ type: "authenticate", ticket }));
      ws.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data);
          if (m.type === "ready") {
            clearTimeout(deadline);
            attempt = 0;
            options.onState("live");
          } else if (
            m.type === "resource.changed" &&
            m.event?.schemaVersion === 1
          )
            options.onInvalidation(m.event);
        } catch {
          ws.close();
        }
      };
      ws.onclose = retry;
      ws.onerror = () => ws.close();
    } catch {
      retry();
    }
  }
  void connect();
  return {
    close() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      socket?.close();
    },
  };
}
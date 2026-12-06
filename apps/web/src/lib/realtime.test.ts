// @vitest-environment jsdom
import { test, expect, vi } from "vitest";
import { connectBoard } from "./realtime";

class Socket {
  static instances: Socket[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  sent: string[] = [];

  constructor(public url: string) {
    Socket.instances.push(this);
  }

  send(value: string) {
    this.sent.push(value);
  }

  close() {
    this.onclose?.();
  }
}

test("authenticates in the first frame and closes cleanly on disposal", async () => {
  vi.useFakeTimers();
  Socket.instances = [];
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("location", { hostname: "localhost", protocol: "http:" });
  const states: string[] = [];
  const handle = connectBoard({
    getTicket: async () => ({
      ticket: "opaque-ticket",
      expiresAt: "2027-01-01T00:00Z",
    }),
    onState: (state) => states.push(state),
    onInvalidation: () => {},
  });

  await Promise.resolve();
  await Promise.resolve();
  expect(Socket.instances.length).toBe(1);
  const socket = Socket.instances[0];
  socket.onopen?.();
  expect(JSON.parse(socket.sent[0]).ticket).toBe("opaque-ticket");
  socket.onmessage?.({ data: '{"type":"ready"}' });
  expect(states.at(-1)).toBe("live");

  handle.close();
  await vi.advanceTimersByTimeAsync(20000);
  expect(Socket.instances.length).toBe(1);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

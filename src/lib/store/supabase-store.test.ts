import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, rpcMock, tableRowsMock } = vi.hoisted(() => {
  const rpcMock = vi.fn().mockResolvedValue({ data: null, error: null });
  const tableRowsMock = {
    teams: [] as unknown[],
    players: [] as unknown[],
    rounds: [] as unknown[],
    bets: [] as unknown[],
  };
  const createClientMock = vi.fn();
  return { createClientMock, rpcMock, tableRowsMock };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

import { SupabaseGameStore } from "./supabase-store";

function makeChannelMock() {
  const ch = {
    on: vi.fn(),
    subscribe: vi.fn(),
    send: vi.fn().mockResolvedValue("ok"),
  };
  ch.on.mockReturnValue(ch);
  ch.subscribe.mockReturnValue(ch);
  return ch;
}

function setupSupabaseClientMock(options?: { failSnapshot?: boolean }) {
  const removeChannel = vi.fn();
  const channelMock = makeChannelMock();
  const from = vi.fn((table: string) => {
    const emptyResult = Promise.resolve({
      data:
        table === "teams"
          ? tableRowsMock.teams
          : table === "players"
            ? tableRowsMock.players
            : table === "rounds"
              ? tableRowsMock.rounds
              : tableRowsMock.bets,
      error: null,
    });
    const order = vi.fn(() =>
      options?.failSnapshot
        ? Promise.reject(new Error("network offline"))
        : emptyResult
    );
    const select = vi.fn(() => {
      if (options?.failSnapshot) {
        const p = Promise.reject(new Error("network offline")) as Promise<unknown> & {
          order: typeof order;
        };
        p.order = order;
        return p;
      }
      const p = emptyResult as Promise<unknown> & { order: typeof order };
      p.order = order;
      return p;
    });
    const update = vi.fn(() => ({
      eq: vi.fn().mockResolvedValue({ data: null, error: null }),
      in: vi.fn().mockResolvedValue({ data: null, error: null }),
    }));
    const del = vi.fn(() => ({
      neq: vi.fn().mockResolvedValue({ data: null, error: null }),
    }));
    return { select, update, delete: del };
  });

  const client = {
    from,
    rpc: rpcMock,
    channel: vi.fn(() => channelMock),
    removeChannel,
  };
  createClientMock.mockReturnValue(client);
  return { client, removeChannel, channelMock };
}

describe("SupabaseGameStore lifecycle & timer cleanup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    rpcMock.mockClear();
    rpcMock.mockResolvedValue({ data: null, error: null });
    createClientMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("handles initial getSnapshot rejection gracefully and skips unsubscribed listeners", async () => {
    setupSupabaseClientMock({ failSnapshot: true });
    const store = new SupabaseGameStore("https://example.supabase.co", "anon");
    const listener = vi.fn();

    const unsub = store.subscribe(listener);
    await vi.runAllTimersAsync();
    expect(listener).not.toHaveBeenCalled();
    unsub();

    // Now test late-resolving snapshot after immediate unsubscribe
    let resolveDelayed!: (val: { data: unknown[]; error: null }) => void;
    const delayedChannel = makeChannelMock();
    const delayedClient = {
      from: vi.fn(() => ({
        select: vi.fn(() => {
          const p = new Promise<{ data: unknown[]; error: null }>((resolve) => {
            resolveDelayed = resolve;
          }) as Promise<{ data: unknown[]; error: null }> & {
            order: () => Promise<{ data: unknown[]; error: null }>;
          };
          p.order = () =>
            new Promise((resolve) => {
              resolveDelayed = resolve;
            });
          return p;
        }),
      })),
      rpc: rpcMock,
      channel: vi.fn(() => delayedChannel),
      removeChannel: vi.fn(),
    };
    createClientMock.mockReturnValue(delayedClient);

    const store2 = new SupabaseGameStore("https://example.supabase.co", "anon");
    const lateListener = vi.fn();
    const unsub2 = store2.subscribe(lateListener);
    unsub2();
    resolveDelayed?.({ data: [], error: null });
    await Promise.resolve();
    await Promise.resolve();
    expect(lateListener).not.toHaveBeenCalled();
  });

  it("clears pending debounceTimer when the final subscriber unsubscribes", async () => {
    const { removeChannel } = setupSupabaseClientMock();
    const store = new SupabaseGameStore("https://example.supabase.co", "anon");
    const getSnapshotSpy = vi.spyOn(store, "getSnapshot");

    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    expect(getSnapshotSpy).toHaveBeenCalledTimes(1);

    await store.lockSet(["rnd-1"]);
    expect(getSnapshotSpy).toHaveBeenCalledTimes(1);

    unsub();
    expect(removeChannel).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(getSnapshotSpy).toHaveBeenCalledTimes(1);
  });

  it("cancels pending revealAndSettleSet timers when resetEvent is called", async () => {
    setupSupabaseClientMock();
    const store = new SupabaseGameStore("https://example.supabase.co", "anon");

    await store.revealAndSettleSet([{ roundId: "rnd-1", judgeScore: 91 }]);
    expect(rpcMock).not.toHaveBeenCalled();

    await store.resetEvent();
    await vi.advanceTimersByTimeAsync(3000);

    expect(rpcMock).not.toHaveBeenCalled();
  });
});

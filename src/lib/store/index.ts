"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheerEvent,
  CountdownEvent,
  CrowdState,
  GameSnapshot,
  Team,
  TrackId,
} from "@/types/game";
import { LocalGameStore } from "./local-store";
import { SupabaseGameStore } from "./supabase-store";
import { createEmptySnapshot, GameStore } from "./types";

let singletonStore: GameStore | null = null;

export function getGameStore(): GameStore {
  if (singletonStore) return singletonStore;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey) {
    singletonStore = new SupabaseGameStore(supabaseUrl, supabaseAnonKey);
  } else {
    singletonStore = new LocalGameStore();
  }
  return singletonStore;
}

const PLAYER_SESSION_KEY = "hamsterhub_player_id";

function seededCoord(id: string, min: number, max: number, salt: number): number {
  let hash = salt;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 10000;
  }
  return min + ((hash % 1000) / 1000) * (max - min);
}

export function useGameStore() {
  const store = useMemo(() => getGameStore(), []);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() =>
    createEmptySnapshot()
  );
  const [cheers, setCheers] = useState<CheerEvent[]>([]);
  const [crowdMap, setCrowdMap] = useState<Record<string, CrowdState>>({});
  const [countdown, setCountdown] = useState<CountdownEvent | null>(null);
  const [countdownSecondsLeft, setCountdownSecondsLeft] = useState<number | null>(
    null
  );
  const [playerId, setPlayerIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        setPlayerIdState(window.localStorage.getItem(PLAYER_SESSION_KEY));
      } catch {
        // Ignore restricted storage access
      }
    }

    const cheerTimers = new Set<ReturnType<typeof setTimeout>>();

    const unsub = store.subscribe(
      (nextSnap) => {
        setSnapshot(nextSnap);
        setReady(true);

        setCrowdMap((prev) => {
          const next = { ...prev };
          for (const p of nextSnap.players) {
            if (!next[p.id]) {
              next[p.id] = {
                playerId: p.id,
                nickname: p.nickname,
                trackId: p.trackId,
                avatarIndex: p.avatarIndex ?? 1,
                x: seededCoord(p.id, 8, 92, 17),
                y: seededCoord(p.id, 24, 80, 53),
                jumping: false,
                facing: "right",
                updatedAt: new Date(p.createdAt).getTime() || Date.now(),
              };
            } else if (next[p.id].nickname !== p.nickname) {
              next[p.id] = { ...next[p.id], nickname: p.nickname };
            }
          }
          return next;
        });
      },
      (cheer) => {
        setCheers((prev) => [...prev.slice(-24), cheer]);
        const timer = setTimeout(() => {
          cheerTimers.delete(timer);
          setCheers((prev) => prev.filter((c) => c.id !== cheer.id));
        }, 2000);
        cheerTimers.add(timer);
      },
      (crowd) => {
        setCrowdMap((prev) => ({
          ...prev,
          [crowd.playerId]: crowd,
        }));
      },
      (cd) => {
        setCountdown(cd);
      }
    );

    return () => {
      unsub();
      for (const timer of cheerTimers) {
        clearTimeout(timer);
      }
      cheerTimers.clear();
    };
  }, [store]);

  const setPlayerId = useCallback((id: string | null) => {
    setPlayerIdState(id);
    if (typeof window !== "undefined") {
      if (id) window.localStorage.setItem(PLAYER_SESSION_KEY, id);
      else window.localStorage.removeItem(PLAYER_SESSION_KEY);
    }
  }, []);

  const broadcastCrowd = useCallback(
    (state: CrowdState) => {
      setCrowdMap((prev) => ({
        ...prev,
        [state.playerId]: state,
      }));
      store.broadcastCrowdMove(state);
    },
    [store]
  );

  const currentPlayer = useMemo(
    () => snapshot.players.find((p) => p.id === playerId) ?? null,
    [snapshot.players, playerId]
  );

  const activeRound = useMemo(() => {
    if (!snapshot.activeRoundId) {
      return [...snapshot.rounds].reverse()[0] ?? null;
    }
    return (
      snapshot.rounds.find((r) => r.id === snapshot.activeRoundId) ??
      [...snapshot.rounds].reverse()[0] ??
      null
    );
  }, [snapshot.rounds, snapshot.activeRoundId]);

  // All rounds belonging to the currently active Set (all 4 tracks together!)
  const activeRounds = useMemo(() => {
    if (!activeRound) return [];
    const targetSet = activeRound.setNumber;
    const sameSet = snapshot.rounds.filter((r) => r.setNumber === targetSet);
    // Keep only the latest batch if setNumber was reused after reset
    const nonIdle = sameSet.filter((r) => r.status !== "idle");
    if (nonIdle.length > 0) return nonIdle;
    return [activeRound];
  }, [snapshot.rounds, activeRound]);

  const activeTeamsByTrack = useMemo(() => {
    const map: Partial<Record<TrackId, Team>> = {};
    for (const r of activeRounds) {
      const team = snapshot.teams.find((t) => t.id === r.teamId);
      if (team) {
        map[team.trackId] = team;
      }
    }
    return map;
  }, [activeRounds, snapshot.teams]);

  const activeTeam = useMemo(
    () =>
      activeRound
        ? snapshot.teams.find((t) => t.id === activeRound.teamId) ?? null
        : null,
    [snapshot.teams, activeRound]
  );

  useEffect(() => {
    const hasOpen = activeRounds.some((r) => r.status === "open");
    const matchesSet =
      countdown &&
      (activeRounds.some((r) => r.id === countdown.roundId) ||
        (activeRound && countdown.roundId === `set_${activeRound.setNumber}`));

    if (!countdown || !hasOpen || !matchesSet) {
      setCountdownSecondsLeft(null);
      return;
    }

    const update = () => {
      const msLeft = countdown.endsAt - Date.now();
      if (msLeft <= 0) {
        setCountdownSecondsLeft(null);
        setCountdown(null);
      } else {
        setCountdownSecondsLeft(Math.ceil(msLeft / 1000));
      }
    };

    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [countdown, activeRounds, activeRound]);

  return {
    store,
    snapshot,
    cheers,
    crowdMap,
    broadcastCrowd,
    countdownSecondsLeft,
    ready,
    playerId,
    setPlayerId,
    currentPlayer,
    activeRound,
    activeRounds,
    activeTeam,
    activeTeamsByTrack,
  };
}

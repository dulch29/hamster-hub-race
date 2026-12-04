"use client";

import * as React from "react";
import { Radio } from "lucide-react";
import { calculateTrackPositions } from "@/lib/game-engine";
import {
  Bet,
  CheerEvent,
  Player,
  Round,
  Team,
  TRACKS,
  TRACK_MAP,
  TrackId,
  TrackRacePosition,
} from "@/types/game";

export const LiveTicker = React.memo(function LiveTicker({
  teams,
  players,
  rounds,
  bets,
  cheers,
  activeTeam,
  activeRound,
  positions,
}: {
  teams: Team[];
  players: Player[];
  rounds: Round[];
  bets: Bet[];
  cheers: CheerEvent[];
  activeTeam: Team | null;
  activeRound: Round | null;
  positions?: Record<TrackId, TrackRacePosition>;
}) {
  const items = React.useMemo(() => {
    const pos = positions ?? calculateTrackPositions(teams, players, rounds, bets);
    let leaderName = "WAITING FOR RACE";
    let bestSeg = 0;
    for (const t of TRACKS) {
      if (pos[t.id].segment > bestSeg) {
        bestSeg = pos[t.id].segment;
        leaderName = `${t.name.toUpperCase()} LEADING`;
      }
    }

    const list: string[] = [
      activeTeam
        ? `NOW PITCHING: ${activeTeam.name.toUpperCase()} (${TRACK_MAP[activeTeam.trackId].name.toUpperCase()})`
        : "NEXT ROUND LOADING",
      leaderName,
      `${players.length} PLAYERS IN ARENA`,
      activeRound
        ? `${bets.filter((b) => b.roundId === activeRound.id).length} BETS LOCKED THIS ROUND`
        : "JACKPOT MULTIPLIER UP TO 8X",
      "TOP 15 TEAMS WIN HAMVILLAGE TICKET",
    ];

    const latestCheer = cheers[cheers.length - 1];
    if (latestCheer) {
      list.unshift(
        `CHEER: ${latestCheer.nickname.toUpperCase()} BOOSTED ${TRACK_MAP[latestCheer.trackId].name.toUpperCase()}`
      );
    }

    return list;
  }, [positions, teams, players, rounds, bets, cheers, activeTeam, activeRound]);

  const trackLine = items.join("   ///   ");

  return (
    <div className="rounded-b-xl border-2 border-t-0 border-[#2e3140] bg-[#0a0b0f] px-3 py-1.5 flex items-center gap-3 overflow-hidden shadow-[5px_5px_0px_#0a0b0f]">
      <div className="shrink-0 inline-flex items-center gap-1.5 rounded bg-primary px-2 py-0.5 text-[10px] font-black italic text-primary-foreground">
        <Radio className="h-3 w-3" />
        <span>LIVE</span>
      </div>

      <div className="relative flex-1 overflow-hidden whitespace-nowrap">
        <div className="animate-marquee-scroll inline-flex items-center gap-8 text-[11px] font-extrabold tracking-wide text-muted-foreground">
          <span>{trackLine}</span>
          <span aria-hidden="true">{trackLine}</span>
        </div>
      </div>
    </div>
  );
});

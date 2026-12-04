import { Player, Round, Team } from "@/types/game";

export function clampPredictionScore(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(100, Math.round(value)));
}

export function computeProgressScaleX(value: number, max = 100): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(1, value / max));
}

export function resolveDefaultRoundId(
  activeRounds: Round[],
  selectedRoundId: string | null,
  player: Player | null,
  teamById: ReadonlyMap<string, Team>
): string | null {
  if (activeRounds.length === 0) {
    return null;
  }
  if (selectedRoundId && activeRounds.some((r) => r.id === selectedRoundId)) {
    return selectedRoundId;
  }
  if (player) {
    const ownTrackRound = activeRounds.find((r) => {
      const tm = teamById.get(r.teamId);
      return tm?.trackId === player.trackId;
    });
    if (ownTrackRound) {
      return ownTrackRound.id;
    }
  }
  return activeRounds[0].id;
}

export function calculateHypeLevel(
  cheersCount: number,
  setBetsCount: number
): number {
  const safeCheers = Number.isFinite(cheersCount) ? Math.max(0, cheersCount) : 0;
  const safeBets = Number.isFinite(setBetsCount) ? Math.max(0, setBetsCount) : 0;
  return Math.min(100, safeCheers * 14 + safeBets * 4);
}

"use client";

import * as React from "react";
import { Flame, Ticket, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rankGamblers, rankOfficialTeams } from "@/lib/game-engine";
import { playUiSnap } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { Player, Team, TRACK_MAP } from "@/types/game";

export const LeaderboardTabs = React.memo(function LeaderboardTabs({
  teams,
  players,
  currentPlayerId,
}: {
  teams: Team[];
  players: Player[];
  currentPlayerId?: string | null;
}) {
  const [tab, setTab] = React.useState("official");

  const rankedTeams = React.useMemo(() => rankOfficialTeams(teams), [teams]);
  const rankedPlayers = React.useMemo(
    () => rankGamblers(players).slice(0, 20),
    [players]
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-primary" />
          <span>Leaderboard</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs
          value={tab}
          onValueChange={(nextTab) => {
            playUiSnap();
            setTab(nextTab);
          }}
        >
          <TabsList>
            <TabsTrigger value="official">
              คะแนนกรรมการ (Top 15)
            </TabsTrigger>
            <TabsTrigger value="gamblers">
              เจ้าพ่อบ่อนแฮมสเตอร์
            </TabsTrigger>
          </TabsList>

          <TabsContent value="official" className="flex flex-col gap-2">
            {rankedTeams.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                ยังไม่มีรายชื่อทีมในระบบ
              </p>
            ) : (
              rankedTeams.map((team, idx) => {
                const track = TRACK_MAP[team.trackId];
                const showCutoffDivider =
                  idx === 15 && rankedTeams[14]?.isTop15;

                return (
                  <React.Fragment key={team.id}>
                    {showCutoffDivider && (
                      <div className="flex items-center gap-2 py-2 text-xs font-bold text-primary">
                        <div className="h-0.5 flex-1 bg-primary/40" />
                        <span>เส้นแบ่ง Top 15 (Free Ticket HamVillage)</span>
                        <div className="h-0.5 flex-1 bg-primary/40" />
                      </div>
                    )}
                    <div
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-lg border-2 px-3 py-2.5 text-sm transition-colors duration-100",
                        team.isTop15
                          ? "border-[#0b0d14] border-l-4 border-l-primary bg-primary/10 shadow-[2px_2px_0px_#0b0d14]"
                          : "border-[#2c3246] bg-background"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            "w-8 text-center font-black tabular-nums shrink-0",
                            team.isTop15 ? "text-primary" : "text-muted-foreground"
                          )}
                        >
                          {team.rank !== null ? `#${team.rank}` : "-"}
                        </span>
                        <img
                          src={track.logo}
                          alt={track.name}
                          loading="lazy"
                          decoding="async"
                          className="h-7 w-7 rounded-md border border-[#0b0d14] object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-foreground truncate">
                            {team.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {track.name}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {team.isTop15 && (
                          <Badge variant="gold" className="hidden sm:inline-flex">
                            <Ticket className="h-3 w-3" />
                            HamVillage Ticket
                          </Badge>
                        )}
                        <span className="font-black text-base tabular-nums min-w-[3ch] text-right">
                          {team.judgeScore !== null ? team.judgeScore : "รอผล"}
                        </span>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </TabsContent>

          <TabsContent value="gamblers" className="flex flex-col gap-2">
            {rankedPlayers.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                ยังไม่มีผู้เล่นเข้าร่วม
              </p>
            ) : (
              rankedPlayers.map((p, idx) => {
                const track = TRACK_MAP[p.trackId];
                const isMe = p.id === currentPlayerId;
                const avatarSrc = `/sprites/avatars/${p.trackId}_${p.avatarIndex || 1}.png?v=3`;
                return (
                  <div
                    key={p.id}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-lg border-2 px-3 py-2 text-sm",
                      isMe
                        ? "border-primary bg-primary/10 shadow-[2px_2px_0px_#0b0d14]"
                        : "border-[#0b0d14] bg-background"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          "w-7 text-center font-black tabular-nums shrink-0",
                          idx === 0 ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        #{idx + 1}
                      </span>
                      <img
                        src={avatarSrc}
                        alt={p.nickname}
                        loading="lazy"
                        decoding="async"
                        className="h-8 w-8 object-contain shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-foreground truncate flex items-center gap-1.5">
                          <span>{p.nickname}</span>
                          {isMe && <Badge variant="gold">คุณ</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {track.name}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.streak > 0 && (
                        <Badge variant="gold">
                          <Flame className="h-3 w-3" />
                          x{p.streak}
                        </Badge>
                      )}
                      <span className="font-black tabular-nums text-primary">
                        {p.coins} Coin
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
});

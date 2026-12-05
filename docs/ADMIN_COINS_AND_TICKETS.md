# Admin: Coin Adjust + HamVillage Ticket (Visual)

## Implementation and deployment

- Implemented local and Supabase reward controls, ticket overrides, player ticket counts, private admin history, and ticket artwork/animations.
- Apply `supabase/migrations/004_admin_coins_tickets.sql` after migrations 001–003. Existing IDs are `text`, so this migration intentionally uses `text` foreign keys instead of the draft UUID examples below.
- Supabase mode requires server-only `ADMIN_PIN`, `ADMIN_SESSION_SECRET` (at least 32 random characters), and `SUPABASE_SERVICE_ROLE_KEY`. Restart the server after configuring them. The public `NEXT_PUBLIC_ADMIN_PIN` is for local demo mode only.
- The new RPCs are executable only by `service_role`. Browser requests use `/api/admin/session` and `/api/admin/adjustments`; the service key and audit reasons are never included in public snapshots. Admin sessions expire after eight hours; reload `/admin` and sign in again if a session expires.
- Audit history shows the most recent 100 entries. Team coins appear beside leaderboard tickets and in the stage's presenting-team strip. Removing a Top 15 ticket requires confirmation; Reset restores rank-based eligibility.
- Reset retains the existing destructive event-reset behavior: it removes players, teams, rounds and bets. Adjustment logs cascade with their targets; new players/teams start with zero tickets/team coins and no overrides.
- Local mode is a same-browser demo, not a security boundary: its persisted data can be inspected in developer tools. The legacy public gameplay write policies remain; this feature restricts its new RPCs, logs, team rewards and player ticket fields, but does not redesign authentication for pre-existing gameplay operations.
- Regenerate the transparent artwork with `python scripts/prepare-ticket.py` (Pillow required).

### Manual acceptance check

1. Open `/admin` and a player tab on the same origin. Add and remove player/team coins, including a removal greater than the balance; verify the actual deduction and zero floor.
2. Add an optional reason; verify it appears in admin history and never in the player UI or public snapshot.
3. Add/remove player tickets and verify the counter and brief award animation. Reloading or removing tickets must not replay an award. Check reduced-motion mode.
4. Grant an unscored/outside-Top-15 team, revoke a Top 15 team with confirmation, then Reset both. Ranking and the Top 15 divider must remain unchanged.
5. In Supabase mode, verify anonymous calls to all three new RPCs and audit tables are denied. Apply the migration only to the intended database.

---

> สเปกฟีเจอร์ 2 ส่วน: (1) Admin เพิ่ม/ลด Coin ให้ **ผู้เล่นรายคน** และ **ทีมที่นำเสนอ** (2) Ticket แบบมีภาพ: Top 15 ได้อัตโนมัติ และ Admin เพิ่ม/ลดได้อิสระ

![Ticket reference](./ticket-reference.jpg)

## ข้อตกลงที่ยืนยันแล้ว

| # | เรื่อง | ข้อสรุป |
|---|---|---|
| 1 | "ทีม" ใน Coin Adjust | **ทีมที่นำเสนอ** (`Team`) → เพิ่ม field `Team.coins` เป็นกระเป๋าของทีมเอง |
| 2 | Ticket แบบ manual | มอบ/ถอนให้ **ผู้เล่นรายคน** ได้ (และปรับของทีมได้ด้วย ดูข้อ 3) |
| 3 | จำนวนตั๋ว | ไม่จำกัด. ฐานคือ Top 15 ได้อัตโนมัติ, Admin **Add/Remove** ได้ทั้งหมด (รวมถึงถอนตั๋วของทีม Top 15 หรือให้ทีมนอก Top 15) |
| 4 | ผู้เล่นเห็นเหตุผลการปรับ Coin | **ไม่ต้อง** → เก็บ `reason` ไว้ใน log ฝั่ง Admin เท่านั้น (optional) |

---

## 0. สถานะปัจจุบัน

| เรื่อง | ตอนนี้ | ไฟล์ |
|---|---|---|
| Coin | มีแค่ `Player.coins` (เริ่ม `INITIAL_COINS = 100`) | `src/types/game.ts`, `src/lib/game-engine.ts` |
| Team | ไม่มี coin | `src/types/game.ts` |
| Ticket | คิดจาก `RankedTeam.isTop15` อย่างเดียว แสดงเป็น Badge + ไอคอน lucide | `src/components/leaderboard/LeaderboardTabs.tsx` |
| Store | `GameStore` มีแบบ local + supabase | `src/lib/store/*` |

---

## 1. Admin Coin Adjust

### 1.1 ความต้องการ
- เป้าหมาย 2 แบบ: **ผู้เล่น** (`Player.coins`) หรือ **ทีมที่นำเสนอ** (`Team.coins`)
- ใส่ `amount` (จำนวนเต็ม > 0) แล้วกด **Add** หรือ **Remove**
- Remove ไม่ให้ติดลบ → หยุดที่ 0, toast บอกจำนวนที่หักได้จริง
- `reason` ใส่หรือไม่ใส่ก็ได้, เห็นเฉพาะ Admin
- ฝั่งผู้เล่นเห็นแค่ตัวเลขเปลี่ยน (`+50` / `-20` ลอยขึ้นสั้นๆ) ไม่มีข้อความเหตุผล

### 1.2 Data model
```ts
// src/types/game.ts
export interface Team {
  // ...field เดิม
  coins: number;            // ใหม่, ค่าเริ่ม 0
}

export type AdjustTarget =
  | { kind: "player"; playerId: string }
  | { kind: "team"; teamId: string };

export interface CoinAdjustment {
  id: string;
  target: AdjustTarget;
  delta: number;            // ค่าที่ขอ (+/-)
  applied: number;          // ค่าที่ใช้จริงหลัง clamp
  reason: string | null;    // เฉพาะ admin
  createdAt: string;
}

// GameSnapshot เพิ่ม
coinAdjustments: CoinAdjustment[];
```

### 1.3 Store API
```ts
adjustCoins(target: AdjustTarget, delta: number, reason?: string): Promise<{ applied: number }>;
```
- pure function ใน `game-engine.ts`: `applyCoinDelta(coins, delta) => Math.max(0, coins + delta)`

### 1.4 Migration (ส่วน coin) — `004_admin_coins_tickets.sql`
```sql
alter table teams add column coins int not null default 0;

create table coin_adjustments (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('player','team')),
  player_id uuid references players(id) on delete cascade,
  team_id uuid references teams(id) on delete cascade,
  delta int not null,
  applied int not null,
  reason text,
  created_at timestamptz not null default now(),
  check ((target_kind = 'player') = (player_id is not null)),
  check ((target_kind = 'team')   = (team_id   is not null))
);

create or replace function admin_adjust_coins(
  p_kind text, p_id uuid, p_delta int, p_reason text
) returns int language plpgsql as $$
declare v_old int; v_new int;
begin
  if p_kind = 'player' then
    select coins into v_old from players where id = p_id for update;
    v_new := greatest(0, v_old + p_delta);
    update players set coins = v_new where id = p_id;
  else
    select coins into v_old from teams where id = p_id for update;
    v_new := greatest(0, v_old + p_delta);
    update teams set coins = v_new where id = p_id;
  end if;

  insert into coin_adjustments(target_kind, player_id, team_id, delta, applied, reason)
  values (p_kind,
          case when p_kind = 'player' then p_id end,
          case when p_kind = 'team'   then p_id end,
          p_delta, v_new - v_old, p_reason);
  return v_new - v_old;
end $$;
```
> [!WARNING]
> RPC นี้ต้องให้ Admin เรียกได้เท่านั้น (ใช้สิทธิ์แบบเดียวกับ RPC admin ใน `002_settle_rpc.sql`) ห้าม anon เรียกได้

### 1.5 UI (`/admin`) — Card "Coin Adjust"
```
┌ Coin Adjust ─────────────────────────────────┐
│ [ ผู้เล่น | ทีมนำเสนอ ]           (Tabs)        │
│ ค้นหา… → แถวที่เลือก: ชื่อ · coin ปัจจุบัน     │
│ จำนวน [  50 ]   เหตุผล (admin) [ ........ ]     │
│ [ Remove ]                          [ Add ]    │
├──────────────────────────────────────────────┤
│ ประวัติ: +50 · CyberHamster (ทีม) · 09:31      │
└──────────────────────────────────────────────┘
```
- ใช้ `Card`, `Tabs`, `Input`, `Button`, `Badge` จาก `@/components/ui/*`
- ปุ่มกดไม่ได้ระหว่างส่ง และกดไม่ได้ถ้า amount ไม่ถูกต้อง
- แสดง `Team.coins` ในหน้า leaderboard/stage ด้วย (ตำแหน่งให้ตกลงตอน implement)

---

## 2. HamVillage Ticket (Visual + Admin Add/Remove)

### 2.1 กติกา
- **ทีม:** ฐานคือ Top 15 ได้อัตโนมัติ. Admin override ได้ 2 แบบ
  - `grant` → ทีมนอก Top 15 ได้ตั๋ว
  - `revoke` → ทีมใน Top 15 ไม่ได้ตั๋ว
- **ผู้เล่นรายคน:** นับเป็นจำนวนใบ (`ticketCount`) Admin Add/Remove ทีละ N ใบ ไม่จำกัด ต่ำสุด 0
- จำนวนตั๋วรวมทั้งงานไม่จำกัด

### 2.2 Data model
```ts
export interface Player {
  // ...field เดิม
  tickets: number;               // ใหม่, ค่าเริ่ม 0
}

export type TeamTicketOverride = "grant" | "revoke";

export interface Team {
  // ...field เดิม
  ticketOverride: TeamTicketOverride | null;   // null = ใช้ผล Top 15
}

export interface TicketAdjustment {
  id: string;
  target: AdjustTarget;
  action: "add" | "remove" | "grant" | "revoke" | "clear_override";
  amount: number;                // ใช้กับ player เท่านั้น
  createdAt: string;
}

// RankedTeam (คำนวณใน engine)
hasTicket: boolean;   // override ?? isTop15
ticketSource: "top15" | "admin" | null;
```
ตรรกะ:
```ts
hasTicket = team.ticketOverride === "grant"  ? true
          : team.ticketOverride === "revoke" ? false
          : isTop15;
```

### 2.3 Store API
```ts
adjustPlayerTickets(playerId: string, delta: number): Promise<{ tickets: number }>;
setTeamTicketOverride(teamId: string, override: TeamTicketOverride | null): Promise<void>;
```

### 2.4 Migration (ส่วน ticket)
```sql
alter table players add column tickets int not null default 0 check (tickets >= 0);
alter table teams   add column ticket_override text check (ticket_override in ('grant','revoke'));

create table ticket_adjustments (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('player','team')),
  player_id uuid references players(id) on delete cascade,
  team_id uuid references teams(id) on delete cascade,
  action text not null,
  amount int not null default 0,
  created_at timestamptz not null default now()
);
-- RPC: admin_adjust_player_tickets(p_player, p_delta) ใช้ greatest(0, ...) เหมือน coin
-- RPC: admin_set_team_ticket_override(p_team, p_override)
```

### 2.5 Asset
| ไฟล์ | ใช้ที่ |
|---|---|
| `public/sprites/tickets/ticket_gold.png` (พื้นใส, กว้าง ~512px) | overlay ตอนได้ตั๋ว, โปรไฟล์ผู้เล่น |
| `public/sprites/tickets/ticket_gold_sm.png` (~96px) | แถว leaderboard, ตัวนับในแถบด้านบน |

- ตัดพื้นดำออกจาก `docs/ticket-reference.jpg` ให้เป็น PNG โปร่งใส
- แสงทองใส่เฉพาะตัวตั๋ว ไม่ใส่ที่กรอบ UI อื่น

### 2.6 Component
`src/components/tickets/TicketBadge.tsx`
```ts
interface TicketBadgeProps {
  source?: "top15" | "admin";
  count?: number;        // ผู้เล่น: แสดง ×N ถ้า > 1
  size?: "sm" | "lg";
}
```
- ทีม: แทนบล็อก `team.isTop15 && (<Badge><Ticket/>…)` ใน `LeaderboardTabs.tsx` (~บรรทัด 110) ด้วย `team.hasTicket && <TicketBadge source={team.ticketSource} />`
- เส้นแบ่ง Top 15 ยังอยู่ตามอันดับเดิม; ทีมที่โดน override แสดงป้าย "Admin" เล็กๆ
- ผู้เล่น: แสดงตั๋ว + `×N` ข้าง coin ในแถบผู้เล่น (ซ่อนถ้า 0)
- `alt="HamVillage Ticket"`, มี `title` บอกที่มา

### 2.7 Animation ตอนได้ตั๋ว
- ผู้เล่นได้ตั๋วเพิ่ม / ทีมเปลี่ยนเป็นมีตั๋ว: ตั๋วเลื่อนขึ้น + เอียง (`-8deg → -4deg`), แสงกวาดผ่าน 1 ครั้ง, เล่นเสียงจาก `src/lib/sound.ts`
- ไม่เกิน ~1.2s; ถ้า `prefers-reduced-motion` ให้แสดงภาพนิ่ง
- ถูกถอนตั๋ว: ตัวนับลดลงเฉยๆ ไม่มี overlay

### 2.8 UI Admin — Card "Tickets"
```
┌ Tickets ─────────────────────────────────────┐
│ [ ผู้เล่น | ทีมนำเสนอ ]                         │
│ ผู้เล่น:  ชื่อ        ตั๋ว   [ - ] [ N ] [ + ]   │
│ ทีม:     ชื่อ   อันดับ  สถานะ        การจัดการ   │
│          Cyber   #3    Top 15       [ Remove ] │
│          Blox    #21   Admin ให้     [ Reset ]  │
│          Retro   #18   —            [ Add ]    │
└──────────────────────────────────────────────┘
```
- ทีม: `Add` = grant, `Remove` = revoke, `Reset` = clear override (กลับไปใช้ผล Top 15)
- Remove ตั๋วทีม Top 15 → `Dialog` ยืนยัน

---

## 3. ไฟล์ที่ต้องแก้/เพิ่ม

| ไฟล์ | งาน |
|---|---|
| `src/types/game.ts` | `Team.coins`, `Team.ticketOverride`, `Player.tickets`, types ใหม่ |
| `src/lib/game-engine.ts` | `applyCoinDelta`, `hasTicket` / `ticketSource` ใน ranking |
| `src/lib/store/types.ts` | `adjustCoins`, `adjustPlayerTickets`, `setTeamTicketOverride`, ค่าเริ่มใน snapshot |
| `src/lib/store/local-store.ts` | implement |
| `src/lib/store/supabase-store.ts` | implement + subscribe คอลัมน์/ตารางใหม่ |
| `supabase/migrations/004_admin_coins_tickets.sql` | คอลัมน์ + ตาราง + RPC |
| `src/app/admin/page.tsx` | Card "Coin Adjust", "Tickets" |
| `src/components/tickets/TicketBadge.tsx` | ใหม่ |
| `src/components/leaderboard/LeaderboardTabs.tsx` | ใช้ `TicketBadge` + `hasTicket` |
| แถบผู้เล่น (`BettingPanel.tsx` / `ArcadeNav.tsx`) | ตัวนับตั๋ว + ตัวเลข coin ลอย |
| `public/sprites/tickets/*` | asset |
| `resetEvent()` | ล้าง log, `tickets`, `coins` ของทีม, `ticket_override` |

## 4. Tests
- engine: coin หยุดที่ 0 (ทั้งผู้เล่นและทีม), ตั๋วผู้เล่นไม่ติดลบ, `hasTicket`: grant ทีมนอก Top 15 → true, revoke ทีม Top 15 → false, reset → กลับไปใช้ผล Top 15
- supabase-store: เรียก RPC ด้วย args ถูกต้อง
- Manual: เปิดแท็บ admin + ผู้เล่นพร้อมกัน แล้วเช็กว่า coin/ตั๋วอัปเดตทันที และผู้เล่นไม่เห็น reason

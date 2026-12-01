import { DEFAULT_SQUAD, type SquadConfig } from '../lib/types';
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d = (iso: string) => new Date(iso + 'T00:00:00Z');
export const fmtDate = (iso: string) => `${DOW[d(iso).getUTCDay()]} ${MO[d(iso).getUTCMonth()]} ${d(iso).getUTCDate()}`;
export const fmtShort = (iso: string) => `${MO[d(iso).getUTCMonth()]} ${d(iso).getUTCDate()}`;
export const fmtM = (usd: number | null) => {
  if (usd === null) return 'n/a';
  const v = usd / 1e6;
  return v >= 1000 ? `$${(v / 1000).toFixed(2)}B` : v >= 10 ? `$${Math.round(v)}M` : `$${v.toFixed(1)}M`;
};
export const f1 = (v: number | null | undefined) => (v ?? 0).toFixed(1);
export const posn = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
export const catLabel = (c: string) => c;
export const fmtGross = (usd: number | null | undefined) => {
  if (usd === null || usd === undefined) return '';
  const v = usd / 1e6;
  return v >= 1000 ? `$${(v / 1000).toFixed(2)}B` : `$${v.toFixed(1)}M`;
};
export const delta = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

/** The active slots are the studio's screens; the bench is the backlot. The squad shape comes from league rules, set once per render by the app. */
let squad: SquadConfig = DEFAULT_SQUAD;
export const setSquad = (s: SquadConfig) => { squad = s; };
export const currentSquad = () => squad;
export const activeSlots = () => squad.slots.map((s) => s.key);
export const slotLabel = (slot: string) => (slot === 'bench' ? 'Bench' : squad.slots.find((s) => s.key === slot)?.label ?? slot);
export const screenLabel = (slot: string, benchOrder?: number | null) => (slot === 'bench' ? `Backlot ${benchOrder ?? ''}`.trim() : `Screen ${squad.slots.findIndex((s) => s.key === slot) + 1}`);
export const fmtClock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

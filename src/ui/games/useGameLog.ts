'use client';
// Daily results live in this browser's localStorage, one log per game. Accounts would sync these later.
import { useCallback, useEffect, useState } from 'react';
import type { DayResult, GameLog } from '../../lib/games/daily';

const key = (game: string) => `studiohead.games.${game}.v1`;
export function useGameLog(game: string) {
  const [log, setLog] = useState<GameLog>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(key(game)); if (raw) { const o = JSON.parse(raw); if (o && typeof o === 'object') setLog(o as GameLog); } } catch { /* start empty */ }
    setReady(true);
  }, [game]);
  const record = useCallback((day: string, r: DayResult) => {
    setLog((prev) => {
      if (prev[day]) return prev; // first finished attempt of the day counts
      const next = { ...prev, [day]: r };
      try { localStorage.setItem(key(game), JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  }, [game]);
  return { log, ready, record };
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import { sanitizeProfile, type Profile } from '../lib/profile';

const KEY = 'studiohead.profile.v1';
const NAME_KEY = 'studiohead.myname.v1'; // Compare reads this, so the profile name flows through
const EVT = 'studiohead:profile';

const read = (): Profile | null => {
  try { const raw = localStorage.getItem(KEY); return raw ? sanitizeProfile(JSON.parse(raw)) : null; } catch { return null; }
};

/** Your profile, stored in this browser. Every component using it stays in sync, including across tabs. */
export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setProfile(read()); setReady(true);
    const on = () => setProfile(read());
    window.addEventListener(EVT, on); window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVT, on); window.removeEventListener('storage', on); };
  }, []);
  const save = useCallback((p: Omit<Profile, 'createdAt' | 'updatedAt'>): Profile | null => {
    const prev = read();
    const next = sanitizeProfile({ ...p, createdAt: prev?.createdAt ?? Date.now(), updatedAt: Date.now() });
    if (!next) return null;
    try { localStorage.setItem(KEY, JSON.stringify(next)); localStorage.setItem(NAME_KEY, next.displayName); } catch { return null; }
    setProfile(next); window.dispatchEvent(new Event(EVT));
    return next;
  }, []);
  const remove = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    setProfile(null); window.dispatchEvent(new Event(EVT));
  }, []);
  return { profile, ready, save, remove };
}

'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BIO_MAX, NAME_MAX, buildShare, decodeShare, encodeShare, normalizeUsername, usernameError, type SharedProfile } from '../../lib/profile';
import { Avatar } from '../Avatar';
import { Btn } from '../Atoms';
import { Shell } from '../Shell';
import type { Route } from '../Shell';
import { ShareDialog, type ShareCard } from '../club/ShareDialog';
import { useDiary } from '../club/useDiary';
import { useTop10 } from '../club/useTop10';
import { useProfile } from '../useProfile';
import { processPhoto, tinyFrom } from './photo';

const shareUrl = (payload: string) => `${window.location.origin}${window.location.pathname}#p=${payload}`;

/** Your profile, or a profile someone shared with you (read-only) when `payload` is set. */
export function ProfileApp({ go, payload }: { go: (r: Route) => void; payload: string | null }) {
  const mine = useProfile();
  const diary = useDiary();
  const top = useTop10();
  const shared = useMemo(() => (payload ? decodeShare(payload) : null), [payload]);
  const [editing, setEditing] = useState(false);
  const [card, setCard] = useState<ShareCard | null>(null);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const me = mine.profile;
  const myShare = useMemo<SharedProfile | null>(() => (me ? buildShare(me, diary.entries, top.items) : null), [me, diary.entries, top.items]);

  // Build the link (with a tiny avatar) whenever the profile or diary changes.
  useEffect(() => {
    let live = true;
    if (!me || !myShare) { setLink(''); return; }
    (async () => {
      const tiny = me.photo ? await tinyFrom(me.photo) : null;
      const s = buildShare(me, diary.entries, top.items, tiny);
      if (live) setLink(shareUrl(encodeShare(s)));
    })();
    return () => { live = false; };
  }, [me, myShare, diary.entries, top.items]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied('ok'); } catch { setCopied('fail'); document.getElementById('profile-link')?.focus(); (document.getElementById('profile-link') as HTMLInputElement | null)?.select(); }
    setTimeout(() => setCopied(null), 2500);
  };

  const title = shared ? `@${shared.u}` : payload ? 'Profile link' : 'Your profile';
  return (
    <Shell route="profile" go={go} title={title}
      footer={<footer className="text-xs text-mute leading-relaxed border-t border-line pt-3 max-w-3xl">Profiles are stored in this browser and shared as a link that carries the profile itself. There are no accounts yet, so usernames are not reserved: anyone can pick any handle. Film data: TMDB.</footer>}>
      {payload && !shared && (
        <div className="card p-6 flex flex-col gap-3 items-start"><p>This profile link looks damaged or incomplete, so it cannot be shown.</p><Btn onClick={() => go('profile')}>Go to my profile</Btn></div>
      )}
      {shared && <SharedView s={shared} hasMine={!!me} go={go} />}
      {!payload && mine.ready && (!me || editing) && (
        <ProfileForm key={me ? 'edit' : 'new'} initial={me} onCancel={me ? () => setEditing(false) : undefined}
          onSave={(p) => { const ok = mine.save(p); if (ok) setEditing(false); return !!ok; }} />
      )}
      {!payload && me && !editing && myShare && (
        <>
          <ProfileCard s={{ ...myShare, ph: undefined }} photo={me.photo} actions={<Btn small onClick={() => setEditing(true)}>Edit profile</Btn>} />
          <section className="card p-3 sm:p-4 flex flex-col gap-3" aria-labelledby="sh">
            <h3 id="sh" className="font-display font-semibold text-xl">Share your profile</h3>
            <p className="text-sm text-mute">Send this link to a friend. It opens a read-only copy of your profile card: name, bio, photo, Top 10 and a few diary stats. It is a snapshot, so copy a fresh link after you change something.</p>
            <div className="flex flex-wrap gap-2">
              <input id="profile-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Profile link" className="flex-1 min-w-[200px] rounded-md border border-line bg-panel2 px-3 py-1.5 num text-xs" />
              <Btn kind="gold" disabled={!link} onClick={copy}>{copied === 'ok' ? 'Copied ✓' : 'Copy link'}</Btn>
              <Btn disabled={!myShare} onClick={() => setCard({ kind: 'profile', share: myShare!, photo: me.photo })}>Download card</Btn>
            </div>
            {copied === 'fail' && <p className="text-xs text-mute">Your browser blocked copying. The link is selected: press Ctrl+C (or Cmd+C).</p>}
            {link.length > 4000 && <p className="text-xs text-mute">This link is long because of your photo. Some apps may cut it off; the downloaded card always works.</p>}
          </section>
          <section className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-mute max-w-xl">Removing your profile clears it from this browser only. Your diary, watchlist and Top 10 stay.</p>
            {confirmDelete
              ? <span className="flex gap-2"><Btn small onClick={() => { mine.remove(); setConfirmDelete(false); }}>Yes, remove my profile</Btn><Btn small onClick={() => setConfirmDelete(false)}>Keep it</Btn></span>
              : <Btn small onClick={() => setConfirmDelete(true)}>Remove profile</Btn>}
          </section>
        </>
      )}
      {card && <ShareDialog card={card} onClose={() => setCard(null)} />}
    </Shell>
  );
}

function ProfileCard({ s, photo, actions }: { s: SharedProfile; photo: string | null; actions?: React.ReactNode }) {
  return (
    <section className="card awning-top pt-6 p-4 sm:p-5 flex flex-col gap-4" aria-label="Profile">
      <div className="flex items-start gap-4">
        <Avatar name={s.n} src={photo ?? s.ph ?? null} size={96} />
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-semibold text-2xl leading-tight break-words">{s.n}</h3>
          <p className="num text-sm text-gold">@{s.u}</p>
          {s.b && <p className="text-sm mt-2 whitespace-pre-line break-words">{s.b}</p>}
        </div>
        {actions}
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-line pt-3">
        <div><dt className="label">Films logged</dt><dd className="num text-xl font-semibold text-gold">{s.films}</dd></div>
        <div><dt className="label">Avg rating</dt><dd className="num text-xl font-semibold text-gold">{s.avg === null ? '–' : `${s.avg.toFixed(1)}★`}</dd></div>
        <div className="min-w-0"><dt className="label">Loves</dt><dd className="text-sm font-semibold clamp1">{s.genres.join(', ') || '–'}</dd></div>
      </dl>
      <div>
        <h4 className="label mb-1.5">Top 10</h4>
        {s.top.length === 0 ? <p className="text-sm text-mute">No Top 10 yet.</p> : (
          <ol className="grid gap-x-6 sm:grid-cols-2">
            {s.top.map((m, i) => (
              <li key={m.t + i} className="flex items-baseline gap-2 py-1 border-b border-line/60 text-sm min-w-0"><span className={`num w-5 text-right shrink-0 ${i < 3 ? 'text-gold font-semibold' : 'text-mute'}`}>{i + 1}</span><span className="font-display font-semibold clamp1">{m.t}</span>{m.y && <span className="num text-xs text-mute shrink-0">{m.y}</span>}</li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function SharedView({ s, hasMine, go }: { s: SharedProfile; hasMine: boolean; go: (r: Route) => void }) {
  return (
    <>
      <ProfileCard s={s} photo={null} />
      <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mute max-w-xl">This is a shared snapshot of @{s.u}’s profile. Want to compare tastes? Ask them for their diary file in Compare.</p>
        <span className="flex gap-2"><Btn small onClick={() => go('compare')}>Open Compare</Btn><Btn small kind="gold" onClick={() => go('profile')}>{hasMine ? 'My profile' : 'Make my own profile'}</Btn></span>
      </div>
    </>
  );
}

function ProfileForm({ initial, onSave, onCancel }: { initial: ReturnType<typeof useProfile>['profile']; onSave: (p: { username: string; displayName: string; bio: string; photo: string | null }) => boolean; onCancel?: () => void }) {
  const [username, setUsername] = useState(initial?.username ?? '');
  const [displayName, setDisplayName] = useState(initial?.displayName ?? '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [photo, setPhoto] = useState<string | null>(initial?.photo ?? null);
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const uErr = usernameError(username);
  const shownName = displayName.trim() || normalizeUsername(username) || 'You';

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    try { setPhoto((await processPhoto(f)).photo); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not use that image.'); }
    if (file.current) file.current.value = '';
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setTouched(true); setSaveErr(null);
    if (uErr) return;
    if (!onSave({ username: normalizeUsername(username), displayName, bio, photo })) setSaveErr('Could not save in this browser. Storage may be blocked or full.');
  };
  return (
    <form onSubmit={submit} className="card awning-top pt-6 p-4 sm:p-5 flex flex-col gap-4" aria-label={initial ? 'Edit profile' : 'Create profile'}>
      <div>
        <h3 className="font-display font-semibold text-xl">{initial ? 'Edit your profile' : 'Create your profile'}</h3>
        {!initial && <p className="text-sm text-mute">Pick a username and a photo. Your profile lives in this browser and you choose when to share it.</p>}
      </div>
      <div className="flex items-center gap-4">
        <Avatar name={shownName} src={photo} size={88} />
        <div className="flex flex-col gap-2">
          <input ref={file} type="file" accept="image/*" className="sr-only" id="photo" onChange={(e) => pick(e.target.files?.[0])} />
          <label htmlFor="photo" className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold cursor-pointer hover:border-mute focus-within:ring-2 ring-gold">{photo ? 'Change photo' : 'Upload a photo'}</label>
          {photo && <button type="button" onClick={() => setPhoto(null)} className="text-xs text-mute underline text-left">Remove photo</button>}
          <p className="text-xs text-mute">Cropped square and shrunk in your browser. It is never uploaded.</p>
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      <label className="flex flex-col gap-1.5 text-sm"><span className="label">Username</span>
        <span className="flex items-center rounded-md border border-line bg-panel2 px-3 focus-within:border-gold"><span className="text-mute pr-1">@</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} onBlur={() => setTouched(true)} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={touched && !!uErr} aria-describedby="uhelp"
            className="flex-1 bg-transparent py-1.5 outline-none num min-w-0" placeholder="takeo_m" /></span>
        <span id="uhelp" className={`text-xs ${touched && uErr ? 'text-bad' : 'text-mute'}`}>{touched && uErr ? uErr : '3 to 20 characters: letters, numbers, dots, underscores.'}</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="label">Display name</span>
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={NAME_MAX} placeholder="How your name appears" className="rounded-md border border-line bg-panel2 px-3 py-1.5 focus:border-gold outline-none" /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="label">Bio</span>
        <textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, BIO_MAX))} rows={3} placeholder="Favorite genres, a film you defend to the death…" className="rounded-md border border-line bg-panel2 px-3 py-1.5 focus:border-gold outline-none resize-y" />
        <span className="text-xs text-mute num self-end">{bio.length} / {BIO_MAX}</span></label>
      {saveErr && <p role="alert" className="text-sm text-bad">{saveErr}</p>}
      <div className="flex gap-2"><button type="submit" className="rounded-md px-3 py-1.5 font-semibold text-sm border bg-gold text-[color:var(--on-gold)] border-gold hover:brightness-110">{initial ? 'Save changes' : 'Create profile'}</button>{onCancel && <Btn onClick={onCancel}>Cancel</Btn>}</div>
    </form>
  );
}

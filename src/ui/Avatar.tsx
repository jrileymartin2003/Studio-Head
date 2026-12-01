import { hueOf, initials } from '../lib/profile';

/** Profile photo, or colored initials when there is none. */
export function Avatar({ name, src, size = 40, className = '' }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.38) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={style} className={`rounded-full object-cover border border-line shrink-0 ${className}`} />;
  }
  const h = hueOf(name);
  return (
    <span aria-hidden="true" style={{ ...style, background: `linear-gradient(145deg, hsl(${h} 40% 30%), hsl(${(h + 40) % 360} 44% 14%))` }}
      className={`rounded-full border border-line grid place-items-center font-display font-semibold text-ink/90 shrink-0 ${className}`}>{initials(name)}</span>
  );
}

// A name generator for the "Shuffle" button, so nobody has to stare at a blank studio-name box.
const FIRST = ['Gold', 'Midnight', 'Silver', 'Velvet', 'Crimson', 'Neon', 'Lone Star', 'Back Lot', 'Big Screen', 'Marquee', 'Final Cut', 'Wide Angle', 'Technicolor', 'Matinee', 'Blue Hour', 'Cinder', 'Sunset', 'Second Feature', 'Opening Night', 'Cold Open'];
const SECOND = ['Reel', 'Lantern', 'Projector', 'Spotlight', 'Clapper', 'Balcony', 'Curtain', 'Popcorn', 'Ticket', 'Aperture', 'Dolly', 'Gaffer', 'Skylight', 'Cutting Room', 'Premiere'];
const KIND = ['Pictures', 'Studios', 'Films', 'Productions', 'Entertainment', 'Motion Pictures', 'Features', 'Cinema Co.'];

/** `rnd` returns [0,1); pass a seeded one in tests. Every result fits the 2-40 character rule. */
export function suggestStudioName(rnd: () => number = Math.random): string {
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length) % a.length];
  const name = `${pick(FIRST)} ${pick(SECOND)} ${pick(KIND)}`;
  return name.length <= 40 ? name : `${pick(FIRST)} ${pick(KIND)}`;
}

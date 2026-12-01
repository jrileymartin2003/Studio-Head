// Turns a chosen image file into a small square JPEG data URL, entirely in the browser.
import { PHOTO_MAX_CHARS } from '../../lib/profile';

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file is not an image the browser can open.')); };
    img.src = url;
  });
}

export function squareJpeg(img: CanvasImageSource & { width: number; height: number }, size: number, quality: number): string {
  const side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2B1217'; g.fillRect(0, 0, size, size);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', quality);
}

/** Center-crops to a square. `photo` is for this browser, `tiny` is small enough to ride along in a share link. */
export async function processPhoto(file: File): Promise<{ photo: string; tiny: string }> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPG, PNG or WebP).');
  if (file.size > 12 * 1024 * 1024) throw new Error('That image is over 12 MB. Choose a smaller one.');
  const img = await load(file);
  let photo = squareJpeg(img, 256, 0.85);
  for (let q = 0.75; photo.length > PHOTO_MAX_CHARS && q > 0.3; q -= 0.15) photo = squareJpeg(img, 256, q);
  if (photo.length > PHOTO_MAX_CHARS) throw new Error('Could not shrink that image enough. Try another.');
  return { photo, tiny: squareJpeg(img, 72, 0.6) };
}

/** Tiny version of an already stored photo (for share links). */
export async function tinyFrom(dataUrl: string): Promise<string | null> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(squareJpeg(img, 72, 0.6));
    img.onerror = () => res(null);
    img.src = dataUrl;
  });
}

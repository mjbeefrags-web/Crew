import { worldOf } from "./laws";
import type { WorldId } from "./scene";

/** Each world's pictures, loaded once and shared by the world itself
 *  (artWorld.ts) and the way into it (passage.ts). */
const loading = new Map<string, Promise<HTMLImageElement>>();

function load(src: string): Promise<HTMLImageElement> {
  let image = loading.get(src);
  if (!image) {
    image = new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => {
        // Ask again next time.
        loading.delete(src);
        reject(new Error(`No art at ${src}`));
      };
      element.src = src;
    });
    loading.set(src, image);
  }
  return image;
}

/** The whole print, as it is on the garment, without its paper. */
export const printSrc = (id: WorldId) => `/images/worlds/${id}-whole.webp`;
export const printOf = (id: WorldId) => load(printSrc(id));
/** Every object in it, on one sheet. */
export const artOf = (id: WorldId) => load(`/images/worlds/${id}-cutouts.webp`);
/** Where they come out of it (red), and the inside of its doorway (green). */
export const liftOf = (id: WorldId) => load(`/images/worlds/${id}-lift.webp`);

/** Fetch a world's art ahead of time, when its button is pointed at. */
export const preloadArt = (slug: string) => {
  const id = worldOf(slug);
  if (!id) return;
  for (const of of [printOf, artOf, liftOf]) of(id).catch(() => undefined);
};

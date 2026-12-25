import { worldOf } from "./laws";
import type { WorldId } from "./scene";

/** Each world's sheet of cutouts, loaded once and shared by the world itself
 *  (artWorld.ts) and the way into it (passage.ts). */
const loading = new Map<WorldId, Promise<HTMLImageElement>>();

export function artOf(id: WorldId): Promise<HTMLImageElement> {
  let image = loading.get(id);
  if (!image) {
    image = new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => {
        // Ask again next time.
        loading.delete(id);
        reject(new Error(`No art for ${id}`));
      };
      element.src = `/images/worlds/${id}-cutouts.webp`;
    });
    loading.set(id, image);
  }
  return image;
}

/** Fetch a world's art ahead of time, when its button is pointed at. */
export const preloadArt = (slug: string) => {
  const id = worldOf(slug);
  if (id) artOf(id).catch(() => undefined);
};

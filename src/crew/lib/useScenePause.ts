import { useEffect, type RefObject } from "react";

/**
 * Motion budget: a decorative scene (solar system, Earth and Moon, marquee)
 * animates only while it is on screen. Off screen its element carries
 * data-paused, and crew.css holds every animation inside it where it is, so
 * nothing loops out of sight, burning battery and frame time.
 */
export function useScenePause(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined")
      return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) delete element.dataset.paused;
        else element.dataset.paused = "";
      },
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
}

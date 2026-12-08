import { useEffect } from "react";

export type SeoOptions = {
  title: string;
  description: string;
  path?: string;
  image?: string;
  type?: "website" | "product" | "article";
  structuredData?: Record<string, unknown>;
  /**
   * Owner key for the document's current metadata claim. Pages that have
   * data-specific metadata use the default "page"; the route fallback uses
   * "route" and defers to "page".
   */
  owner?: string;
  deferTo?: string;
};

function setMeta(attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`,
  );
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

/**
 * Build-time capture. The prerender (src/entry-ssr.tsx) resets this before
 * rendering a route and reads it after, so each static page ships its own
 * title, description and share card: link previews never run JavaScript.
 */
export const seoCapture: { current: SeoOptions | null } = { current: null };

function capture(options: SeoOptions) {
  const owner = options.owner ?? "page";
  const held = seoCapture.current;
  // Same rule as in the browser: a page's own metadata beats the route's.
  if (held && options.deferTo && (held.owner ?? "page") === options.deferTo)
    return;
  if (held && owner === "route" && (held.owner ?? "page") === "page") return;
  seoCapture.current = options;
}

/** Keeps document metadata aligned with the active route without a routing-specific dependency. */
export function useSeo(options: SeoOptions) {
  if (import.meta.env.SSR) capture(options);
  useSeoEffect(options);
}

function useSeoEffect({
  title,
  description,
  path,
  image,
  type = "website",
  structuredData,
  owner = "page",
  deferTo,
}: SeoOptions) {
  useEffect(() => {
    const root = document.documentElement;
    // A page with resolved, data-specific metadata wins over the route map.
    if (deferTo && root.dataset.seoOwner === deferTo) return undefined;
    root.dataset.seoOwner = owner;

    const fullTitle = title.includes("CREW") ? title : `${title} — CREW`;
    const url = new URL(
      path ?? window.location.pathname,
      window.location.origin,
    );
    document.title = fullTitle;
    setMeta("name", "description", description);
    setMeta("property", "og:title", fullTitle);
    setMeta("property", "og:description", description);
    setMeta("property", "og:type", type);
    setMeta("property", "og:url", url.toString());
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", fullTitle);
    setMeta("name", "twitter:description", description);
    if (image) {
      const absolute = new URL(image, window.location.origin).toString();
      setMeta("property", "og:image", absolute);
      setMeta("name", "twitter:image", absolute);
    }

    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = url.toString();

    const id = "crewww-structured-data";
    document.getElementById(id)?.remove();
    if (structuredData) {
      const script = document.createElement("script");
      script.id = id;
      script.type = "application/ld+json";
      script.textContent = JSON.stringify(structuredData);
      document.head.appendChild(script);
    }
    return () => {
      document.getElementById(id)?.remove();
      if (root.dataset.seoOwner === owner) delete root.dataset.seoOwner;
    };
  }, [title, description, path, image, type, structuredData, owner, deferTo]);
}

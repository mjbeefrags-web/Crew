import type { ReactNode } from "react";
import { photoAvifSet } from "../data/editorial";

/**
 * A model photo's AVIF files beside its WebP <img>: the same picture in about
 * two thirds of the bytes. Any other image is passed straight through. The
 * wrapper has no box of its own, so layout and CSS see only the <img>.
 */
export function Picture({
  src,
  sizes,
  children,
}: {
  src: string;
  sizes: string;
  children: ReactNode;
}) {
  const avif = photoAvifSet(src);
  if (!avif) return children;
  return (
    <picture style={{ display: "contents" }}>
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      {children}
    </picture>
  );
}

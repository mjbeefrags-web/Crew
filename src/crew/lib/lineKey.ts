/** Identifies one cart line (piece, colour, size) in the DOM and in code. */
export const lineKey = (productId: string, colour: string, size: string) =>
  `${productId}-${colour}-${size}`;

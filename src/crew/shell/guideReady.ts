export const loadGuide = () => import("./Guide");
/** The guide's code, as soon as its button is pointed at. */
export const readyGuide = () => void loadGuide().catch(() => undefined);

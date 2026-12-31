/**
 * Text whose letters jump when the pointer touches them (About). Screen
 * readers get the plain text; the letters are aria-hidden.
 */
export function Wobble({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span className="wobble" aria-hidden="true">
        {words.map((word, w) =>
          /^\s+$/.test(word) ? (
            " "
          ) : (
            <span key={w} className="wobble-word">
              {[...word].map((letter, i) => (
                <span key={i} className="wobble-letter">
                  {letter}
                </span>
              ))}
            </span>
          ),
        )}
      </span>
    </>
  );
}

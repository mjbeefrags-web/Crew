/**
 * Catalogue names arrive in mixed shouting ("TOO MANY TABS Hoodie", "Lost
 * In The Frequency"). One house style for reading: title case, with short
 * joining words lower case. Emails, SKUs and size codes stay as they are.
 */
const SMALL = new Set(["a", "an", "and", "in", "of", "on", "the", "to", "or"]);

export function displayName(label: string): string {
  // Emails, handles and codes are data, not names: leave them alone.
  if (/[@/_\d]/.test(label) || !/\s/.test(label)) return label;
  return label
    .split(/(\s+)/)
    .map((word, index) => {
      if (!/[a-z]/i.test(word)) return word;
      // Size codes (S, M, XL, XXL) stay upper case.
      if (/^X{0,3}[SML]$/.test(word)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && SMALL.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
}

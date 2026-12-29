/** Ignore accidental case and spacing changes. Preserve punctuation and word boundaries. */
export function guessKey(text: string): string {
  return text.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

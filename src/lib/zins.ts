/**
 * Liest einen Zinssatz wie "2,5", "2.5 %" oder "2,5 Prozent p. a.". Leer heißt zinslos (null),
 * alles andere Unklare ist "unklar" und darf nie still zu "zinslos" werden.
 */
export function leseZins(eingabe: string): number | null | 'unklar' {
  const roh = eingabe.trim();
  if (!roh) {
    return null;
  }
  const treffer = /^(\d{1,2})(?:[.,](\d{1,3}))?\s*(?:%|prozent|percent)?\s*(?:p\.?\s?a\.?)?$/i.exec(roh);
  return treffer ? Number(`${treffer[1]}.${treffer[2] ?? '0'}`) : 'unklar';
}

import { tageZwischen, type Tag } from './datum';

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

/**
 * Zinsen in Cent vom Starttag bis zur letzten Zahlung, ohne Zinseszins, weil der Vertrag sie
 * jährlich fällig stellt. Verzinst wird immer nur, was noch offen ist, das Jahr zählt 365 Tage.
 */
export function zinsenInCent(cent: number, prozent: number, start: Tag, zahlungen: { faellig: Tag; cent: number }[]): number {
  let offen = cent;
  let von = start;
  let summe = 0;
  for (const zahlung of zahlungen) {
    const tage = tageZwischen(von, zahlung.faellig);
    if (tage > 0) {
      summe += (offen * prozent * tage) / 36_500;
      von = zahlung.faellig;
    }
    offen -= zahlung.cent;
  }
  return Math.round(summe);
}

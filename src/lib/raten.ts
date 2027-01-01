import { plusMonate, vergleiche, type Tag } from './datum';

export type Rhythmus = 'einmal' | 'monatlich' | 'vierteljaehrlich';

export interface Rate {
  nummer: number;
  faellig: Tag;
  cent: number;
}

const SCHRITT: Record<Exclude<Rhythmus, 'einmal'>, number> = { monatlich: 1, vierteljaehrlich: 3 };

/** 30 Jahre monatlich. Darueber gibt es keinen Plan, statt ihn still vor dem Enddatum abzubrechen. */
export const HOECHSTZAHL_RATEN = 360;

/**
 * Verteilt einen Betrag auf Raten zwischen erster Rate und Enddatum.
 * Alle Raten sind gleich hoch, der Rundungsrest kommt auf die letzte Rate.
 * Gibt eine leere Liste zurück, wenn die Angaben keinen Plan ergeben, den Grund nennt {@link ratenEinwand}.
 */
export function ratenplan(cent: number, rhythmus: Rhythmus, erste: Tag, ende: Tag): Rate[] {
  if (rhythmus === 'einmal' || cent <= 0 || vergleiche(erste, ende) > 0) {
    return [];
  }
  const termine: Tag[] = [];
  for (let i = 0; ; i++) {
    // Immer vom ersten Termin aus rechnen, sonst wandert der 31. ueber den Februar auf den 28.
    const termin = plusMonate(erste, i * SCHRITT[rhythmus]);
    if (vergleiche(termin, ende) > 0) {
      break;
    }
    if (termine.length === HOECHSTZAHL_RATEN) {
      return [];
    }
    termine.push(termin);
  }
  if (cent < termine.length) {
    return [];
  }
  const grund = Math.floor(cent / termine.length);
  return termine.map((faellig, i) => ({
    nummer: i + 1,
    faellig,
    cent: i === termine.length - 1 ? cent - grund * (termine.length - 1) : grund,
  }));
}

/** Warum Raten so nicht gehen: kein Enddatum, falsche Reihenfolge oder zu viele Raten. */
export type RatenEinwand = 'ohne-ende' | 'reihenfolge' | 'zu-viele';

/**
 * Prüft, ob sich aus den Angaben ein Ratenplan bauen lässt. Fehlende Angaben sind kein Einwand,
 * die zählt die Leiste als fehlend.
 */
export function ratenEinwand(
  rhythmus: Rhythmus, unbefristet: boolean, cent: number | null, erste: Tag | null, ende: Tag | null,
): RatenEinwand | null {
  if (rhythmus === 'einmal') {
    return null;
  }
  if (unbefristet) {
    return 'ohne-ende';
  }
  if (!erste || !ende) {
    return null;
  }
  if (vergleiche(erste, ende) > 0) {
    return 'reihenfolge';
  }
  return cent && !ratenplan(cent, rhythmus, erste, ende).length ? 'zu-viele' : null;
}

import { plusTage, type Tag } from './datum';

export interface Termin {
  tag: Tag;
  titel: string;
  text: string;
}

function kompakt(t: Tag): string {
  return `${t.jahr}${String(t.monat).padStart(2, '0')}${String(t.tag).padStart(2, '0')}`;
}

/** Sonderzeichen nach RFC 5545, Abschnitt 3.3.11. */
function maskiere(text: string): string {
  return text.replace(/[\\;,]/g, (z) => `\\${z}`).replace(/\r?\n/g, '\\n');
}

/** Bricht Zeilen nach höchstens 75 Bytes um, ohne ein Zeichen zu zerteilen (RFC 5545, Abschnitt 3.1). */
function falte(zeile: string): string {
  const laenge = (z: string) => new TextEncoder().encode(z).length;
  let aus = '';
  let bytes = 0;
  for (const zeichen of zeile) {
    if (bytes + laenge(zeichen) > 75) {
      aus += '\r\n ';
      bytes = 1;
    }
    aus += zeichen;
    bytes += laenge(zeichen);
  }
  return aus;
}

/** Gleicher Termin, gleiche Kennung: Ein zweiter Import aktualisiert, statt alles zu verdoppeln. */
function kennung(t: Termin): string {
  let summe = 5381;
  for (const zeichen of `${t.titel}|${t.text}`) {
    summe = (summe * 33 + (zeichen.codePointAt(0) ?? 0)) % 4294967296;
  }
  return `${kompakt(t.tag)}-${summe.toString(36)}@schuldschein-generator.de`;
}

/**
 * Baut eine Kalenderdatei (iCalendar) mit ganztägigen Terminen und einer Erinnerung
 * am Vortag um 9 Uhr.
 */
export function erzeugeKalender(termine: Termin[], jetzt: Date = new Date()): string {
  const stempel = jetzt.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const zeilen = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//schuldschein-generator.de//Rueckzahlung//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...termine.flatMap((t) => [
      'BEGIN:VEVENT',
      `UID:${kennung(t)}`,
      `DTSTAMP:${stempel}`,
      `DTSTART;VALUE=DATE:${kompakt(t.tag)}`,
      `DTEND;VALUE=DATE:${kompakt(plusTage(t.tag, 1))}`,
      `SUMMARY:${maskiere(t.titel)}`,
      `DESCRIPTION:${maskiere(t.text)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${maskiere(t.titel)}`, 'TRIGGER:-PT15H', 'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${zeilen.map(falte).join('\r\n')}\r\n`;
}

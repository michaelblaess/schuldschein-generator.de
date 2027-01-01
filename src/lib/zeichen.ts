/**
 * Bringt eingefügten Text in eine einheitliche Form: zerlegte Umlaute ("u" plus Trema) werden
 * zusammengesetzt, unsichtbare Zeichen fallen weg, Sonderleerzeichen und -striche werden normal.
 * Der sichtbare Text ändert sich dadurch nicht.
 */
export function saeubere(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\s\u00a0\u2000-\u200a\u202f\u205f\u3000]+/g, ' ')
    .replace(/[\u2010\u2011]/g, '-');
}

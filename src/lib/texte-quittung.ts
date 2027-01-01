import type { Sprache } from './i18n';

/** Texte der Quittungsseite. Was Leiste und Meldungen betrifft, kommt aus texte-generator. */
export const QT: Record<Sprache, {
  titel: string; seitentitel: string; beschreibung: string; lead: string; kopf: string;
  empfaenger: string; zahler: string; name: string; betrag: string; tag: string; vom: string;
  rest: string; getilgt: string; offen: string; offenFeld: string; zurueck: string;
  vorschau: string; unterschreiben: string; datei: string; leeren: string;
  angabe: Record<string, string>;
  fehlerZukunft: string; fehlerVorher: string;
}> = {
  de: {
    titel: 'Quittung für die Rückzahlung',
    seitentitel: 'Quittung für die Rückzahlung eines Darlehens',
    beschreibung: 'Quittung für eine Rate oder die ganze Rückzahlung eines Privatdarlehens ausfüllen und als PDF speichern. Kostenlos, alles bleibt in Deinem Browser.',
    lead: 'Für eine einzelne Rate oder die ganze Summe. Nichts davon wird übertragen oder gespeichert.',
    kopf: 'Quittung',
    empfaenger: 'Wer bekommt das Geld zurück?',
    zahler: 'Wer zahlt zurück?',
    name: 'Vor- und Nachname',
    betrag: 'Gezahlter Betrag',
    tag: 'Gezahlt am',
    vom: 'Darlehen vom',
    rest: 'Ist damit alles bezahlt?',
    getilgt: 'ja, alles',
    offen: 'nein, es bleibt etwas offen',
    offenFeld: 'Noch offen',
    zurueck: 'Der Schuldschein wurde zurückgegeben',
    vorschau: 'So sieht Deine Quittung aus',
    unterschreiben: 'Wer das Geld bekommen hat, unterschreibt von Hand und gibt die Quittung weiter.',
    datei: 'Quittung',
    leeren: 'Formular leeren',
    angabe: { q_geber: 'wer das Geld bekommt', q_nehmer: 'wer zurückzahlt', q_betrag: 'Betrag', q_tag: 'Tag der Zahlung', q_vom: 'Datum des Darlehens', q_offen: 'offener Betrag' },
    fehlerZukunft: 'Das Datum liegt in der Zukunft.',
    fehlerVorher: 'Das Darlehen kann nicht jünger sein als die Zahlung.',
  },
  en: {
    titel: 'Receipt for the repayment',
    seitentitel: 'Receipt for the repayment of a loan',
    beschreibung: 'Fill in a receipt for an instalment or the full repayment of a private loan and save it as a PDF. Free, everything stays in your browser.',
    lead: 'For a single instalment or the full amount. None of it is transmitted or stored.',
    kopf: 'Receipt',
    empfaenger: 'Who gets the money back?',
    zahler: 'Who is paying it back?',
    name: 'Full name',
    betrag: 'Amount paid',
    tag: 'Paid on',
    vom: 'Loan dated',
    rest: 'Is everything paid now?',
    getilgt: 'yes, everything',
    offen: 'no, some remains',
    offenFeld: 'Still outstanding',
    zurueck: 'The promissory note has been returned',
    vorschau: 'This is your receipt',
    unterschreiben: 'The person who received the money signs by hand and passes the receipt on.',
    datei: 'Receipt',
    leeren: 'Clear the form',
    angabe: { q_geber: 'who gets the money', q_nehmer: 'who pays it back', q_betrag: 'amount', q_tag: 'date of payment', q_vom: 'date of the loan', q_offen: 'outstanding amount' },
    fehlerZukunft: 'This date is in the future.',
    fehlerVorher: 'The loan cannot be more recent than the payment.',
  },
};

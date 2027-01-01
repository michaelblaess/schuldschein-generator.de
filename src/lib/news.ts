import type { Sprache } from './i18n';

export interface Meldung {
  /** ISO-Datum, je Tag ein Abschnitt. */
  datum: string;
  version?: string;
  /** Freier Text, auch für Ankündigungen ohne neue Version. */
  text: Record<Sprache, string>;
  neu?: Record<Sprache, string[]>;
  behoben?: Record<Sprache, string[]>;
}

/** News und Updates, neueste zuerst. Nur was Besucher bemerken, Technik steht im Git-Log. */
export const NEWS: Meldung[] = [
  {
    datum: '2027-01-01',
    version: '1.0',
    text: {
      de: 'Version 1.0 ist da. Ich habe den Code optimiert und ein paar Funktionen ergänzt, die rund um die Rückzahlung helfen.',
      en: 'Version 1.0 is here. I have optimised the code and added a few features that help with the repayment.',
    },
    neu: {
      de: [
        'Quittung zum Ausfüllen, für eine einzelne Rate oder die ganze Summe',
        'Zinsen in Euro: Du siehst sofort, wie viel ungefähr zusammenkommt',
        'Termine der Rückzahlung als Datei für Deinen Kalender',
        'Mehr Hinweise zu Ratenplan, ausgefallenen Raten und Unterschrift',
        'Bis zu 360 Raten',
        'Aufgeräumtes Design, am Handy bist Du schneller beim Formular',
      ],
      en: [
        'A receipt to fill in, for a single instalment or the full amount',
        'Interest in euros: you can see right away roughly how much it adds up to',
        'Repayment dates as a file for your calendar',
        'More notes on the repayment schedule, missed instalments and signing',
        'Up to 360 instalments',
        'A tidier design that gets you to the form faster on your phone',
      ],
    },
    behoben: {
      de: [
        'Ein Zinssatz wie "5,5 Prozent" wird jetzt erkannt, vorher stand im Vertrag "zinslos"',
        'Eine falsche IBAN wird deutlich gemeldet, statt im Vertrag zu fehlen',
        'Raten ohne festes Enddatum ergeben keinen Satz mit Lücken mehr',
        'Namen wie Şahin, Łukasz oder GROẞMANN stehen richtig in der PDF-Datei',
        'Der Verzugszins ist auf dem Stand vom 01.01.2027',
        'Auf kleinen Handys läuft nichts mehr über den Rand',
      ],
      en: [
        'An interest rate such as "5.5 percent" is now recognised, before that the agreement said "interest-free"',
        'A wrong IBAN is clearly reported instead of missing from the agreement',
        'Instalments without a fixed end date no longer produce a sentence with gaps',
        'Names such as Şahin, Łukasz or GROẞMANN are correct in the PDF',
        'Amounts written as "2,500.50" are accepted',
        'The default interest rate is up to date as of 1 January 2027',
        'On small phones nothing runs over the edge any more',
      ],
    },
  },
];

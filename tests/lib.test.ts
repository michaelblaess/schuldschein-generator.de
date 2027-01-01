import { readFileSync } from 'node:fs';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { formatiereBetrag, leseBetrag } from '../src/lib/betrag';
import { formatiereTag, heute, leseIso, plusMonate } from '../src/lib/datum';
import { formatiereIban, istGueltigeIban } from '../src/lib/iban';
import { erzeugePdf, istWinAnsi, ZeichenFehlen } from '../src/lib/pdf';
import { HOECHSTZAHL_RATEN, ratenEinwand, ratenplan } from '../src/lib/raten';
import { alsText, erzeugeVertrag, leereAngaben, type Angaben } from '../src/lib/vertrag';
import { betragInWorten } from '../src/lib/zahlwort';
import { saeubere } from '../src/lib/zeichen';
import { leseZins, zinsenInCent } from '../src/lib/zins';
import { erzeugeKalender } from '../src/lib/kalender';
import { erzeugeQuittung, leereQuittung } from '../src/lib/vertrag';

describe('leseBetrag', () => {
  it.each([
    ['2500', 250000],
    ['2.500', 250000],
    ['2.500,50', 250050],
    ['2500,5', 250050],
    ['2500.50', 250050],
    ['1.234.567,89', 123456789],
    ['2.500 €', 250000],
    ['0,50', 50],
  ])('%s ergibt %i Cent', (eingabe, cent) => {
    expect(leseBetrag(eingabe)).toBe(cent);
  });

  it.each(['', 'abc', '2,5,0', '2.50.0', '1,234'])('%s ist kein Betrag', (eingabe) => {
    expect(leseBetrag(eingabe)).toBeNull();
  });

  // Die Meldung nannte "2,500.50" als Beispiel, abgelehnt wurde es trotzdem
  it.each([
    ['2,500', 250000],
    ['2,500.50', 250050],
    ['1,234,567.89', 123456789],
    ['2500.50', 250050],
    ['2.500,50', 250050],
  ])('%s auf der englischen Seite ergibt %i Cent', (eingabe, cent) => {
    expect(leseBetrag(eingabe, 'en')).toBe(cent);
  });

  it('ab einer Milliarde gibt es keinen Betrag in Worten und damit keinen Betrag', () => {
    expect(leseBetrag('999.999.999,99')).toBe(99_999_999_999);
    expect(leseBetrag('1000000000')).toBeNull();
  });

  it('formatiert je Sprache', () => {
    expect(formatiereBetrag(250050, 'de')).toBe('2.500,50');
    expect(formatiereBetrag(250050, 'en')).toBe('2,500.50');
  });
});

describe('betragInWorten', () => {
  // Die alte Fassung liess die Cent weg und schrieb "ein Million Euro"
  it.each([
    [100, 'ein Euro'],
    [250000, 'zweitausendfünfhundert Euro'],
    [123456, 'eintausendzweihundertvierunddreißig Euro und sechsundfünfzig Cent'],
    [100000000, 'eine Million Euro'],
    [230000000, 'zwei Millionen dreihunderttausend Euro'],
    [50, 'fünfzig Cent'],
    [2100, 'einundzwanzig Euro'],
    [1700000, 'siebzehntausend Euro'],
  ])('%i Cent auf Deutsch', (cent, text) => {
    expect(betragInWorten(cent, 'de')).toBe(text);
  });

  it.each([
    [100, 'one euro'],
    [250050, 'two thousand five hundred euros and fifty cents'],
    [10500, 'one hundred and five euros'],
    [101, 'one euro and one cent'],
  ])('%i Cent auf Englisch', (cent, text) => {
    expect(betragInWorten(cent, 'en')).toBe(text);
  });

  it('gibt ausserhalb des Bereichs nichts aus', () => {
    expect(betragInWorten(0, 'de')).toBe('');
    expect(betragInWorten(100_000_000_000, 'de')).toBe('');
  });
});

describe('plusMonate nach § 188 BGB', () => {
  // Die alte Fassung machte aus dem 31.01. plus ein Monat den 03.03.
  it('31.01. plus ein Monat ist der 28.02.', () => {
    expect(plusMonate({ jahr: 2026, monat: 1, tag: 31 }, 1)).toEqual({ jahr: 2026, monat: 2, tag: 28 });
  });
  it('im Schaltjahr der 29.02.', () => {
    expect(plusMonate({ jahr: 2028, monat: 1, tag: 31 }, 1)).toEqual({ jahr: 2028, monat: 2, tag: 29 });
  });
  it('über den Jahreswechsel', () => {
    expect(plusMonate({ jahr: 2026, monat: 11, tag: 15 }, 3)).toEqual({ jahr: 2027, monat: 2, tag: 15 });
  });
});

describe('Datum', () => {
  it('liest nur existierende Tage', () => {
    expect(leseIso('2027-12-31')).toEqual({ jahr: 2027, monat: 12, tag: 31 });
    expect(leseIso('2027-02-30')).toBeNull();
    expect(leseIso('')).toBeNull();
    expect(leseIso('0002-01-01')).toBeNull();
  });
  it('heute folgt der Geräteuhr, nicht UTC', () => {
    // 01:30 Uhr am 1. Januar lokal, in UTC waere das je nach Zone noch der 31.12.
    expect(heute(new Date(2027, 0, 1, 1, 30))).toEqual({ jahr: 2027, monat: 1, tag: 1 });
  });
  it('formatiert je Sprache', () => {
    expect(formatiereTag({ jahr: 2027, monat: 3, tag: 5 }, 'de')).toBe('05.03.2027');
    expect(formatiereTag({ jahr: 2027, monat: 3, tag: 5 }, 'en')).toBe('5 March 2027');
  });
});

describe('IBAN', () => {
  it('erkennt eine gültige IBAN auch klein und mit Leerzeichen', () => {
    expect(istGueltigeIban('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(istGueltigeIban('de89370400440532013000')).toBe(true);
  });
  it('lehnt falsche Prüfziffer und Länge ab', () => {
    expect(istGueltigeIban('DE88370400440532013000')).toBe(false);
    expect(istGueltigeIban('DE8937040044053201300')).toBe(false);
  });
  it('schreibt Vierergruppen', () => {
    expect(formatiereIban('de89370400440532013000')).toBe('DE89 3704 0044 0532 0130 00');
  });
});

describe('leseZins', () => {
  it.each([['2,5', 2.5], ['2.5', 2.5], ['3', 3], ['5,5 %', 5.5], ['5,5 Prozent', 5.5], ['4 % p. a.', 4], ['0', 0]])('%s', (eingabe, zahl) => {
    expect(leseZins(eingabe)).toBe(zahl);
  });
  it('leer ist zinslos, Unklares nie', () => {
    expect(leseZins('  ')).toBeNull();
    for (const e of ['zwei', '5,5,5', '100', '-1', '1e1', '0x10', '0,0001', '2-3']) {
      expect(leseZins(e)).toBe('unklar');
    }
  });
});

describe('zinsenInCent', () => {
  const tag = (jahr: number, monat = 1) => ({ jahr, monat, tag: 1 });
  it('ein Jahr 5 % auf 10.000 EUR sind 500 EUR', () => {
    expect(zinsenInCent(1_000_000, 5, tag(2027), [{ faellig: tag(2028), cent: 1_000_000 }])).toBe(50_000);
  });
  it('verzinst bei Raten nur den offenen Rest und ohne Zinseszins', () => {
    // 10.000 EUR im ersten, 5.000 EUR im zweiten Jahr (366 Tage)
    const plan = [{ faellig: tag(2028), cent: 500_000 }, { faellig: tag(2029), cent: 500_000 }];
    expect(zinsenInCent(1_000_000, 5, tag(2027), plan)).toBe(50_000 + Math.round((500_000 * 5 * 366) / 36_500));
    expect(zinsenInCent(1_000_000, 10, tag(2026), [{ faellig: tag(2028), cent: 1_000_000 }])).toBe(200_000);
  });
});

describe('erzeugeKalender', () => {
  const ics = erzeugeKalender([
    { tag: { jahr: 2027, monat: 12, tag: 31 }, titel: 'Rate 1 von 2: 1.250,00 EUR', text: 'M\u00fcller, Jonas; zahlt\\\nan Anna' + ' \u00e4'.repeat(60) },
  ], new Date('2027-01-01T10:00:00Z'));
  it('ganzt\u00e4gig, Ende am Folgetag auch \u00fcber den Jahreswechsel', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n');
    expect(ics).toContain('DTSTAMP:20270101T100000Z');
  });
  it('maskiert und faltet nach h\u00f6chstens 75 Bytes', () => {
    expect(ics).toContain('SUMMARY:Rate 1 von 2: 1.250\\,00 EUR');
    expect(ics.replace(/\r\n /g, '')).toContain('M\u00fcller\\, Jonas\\; zahlt\\\\\\nan Anna');
    for (const zeile of ics.split('\r\n')) {
      expect(new TextEncoder().encode(zeile).length).toBeLessThanOrEqual(75);
    }
  });
});

describe('erzeugeQuittung', () => {
  const basis = { ...leereQuittung(), empfaenger: 'Anna Berger', zahler: 'Jonas Kern', cent: 25_000, gezahltAm: { jahr: 2027, monat: 3, tag: 1 }, darlehenVom: { jahr: 2026, monat: 9, tag: 18 } };
  it('alles bezahlt', () => {
    const text = alsText(erzeugeQuittung({ ...basis, scheinZurueck: true }, 'de'));
    expect(text).toContain('Ich, Anna Berger, best\u00e4tige, von Jonas Kern am 01.03.2027 den Betrag von 250,00 EUR (in Worten: zweihundertf\u00fcnfzig Euro) als R\u00fcckzahlung des Darlehens vom 18.09.2026 erhalten zu haben.');
    expect(text).toContain('vollst\u00e4ndig getilgt.\nDer Schuldschein wurde zur\u00fcckgegeben.');
    expect(text).not.toContain('offen');
  });
  it('ein Rest bleibt offen, der Schuldschein gilt dann nie als zur\u00fcckgegeben', () => {
    const text = alsText(erzeugeQuittung({ ...basis, getilgt: false, offen: 75_000, scheinZurueck: true }, 'de'));
    expect(text).toContain('Es bleiben 750,00 EUR offen.');
    expect(text).not.toContain('getilgt.');
    expect(text).not.toContain('wurde zur\u00fcckgegeben');
  });
  it('Englisch und leere Vorlage', () => {
    expect(alsText(erzeugeQuittung({ ...basis, getilgt: false, offen: 75_000 }, 'en'))).toContain('An amount of 750.00 EUR remains outstanding.');
    expect(alsText(erzeugeVertrag(leereAngaben(), 'quittung', 'de', true))).toContain('wurde zur\u00fcckgegeben / wird bei');
  });
});

describe('saeubere', () => {
  it('setzt zerlegte Umlaute zusammen und entfernt Unsichtbares', () => {
    expect(saeubere('Mu\u0308ller')).toBe('M\u00fcller');
    expect(saeubere('Wei\u00adss\u200b\u202fA\u2011B')).toBe('Weiss A-B');
  });
});

describe('PDF', () => {
  const schrift = (datei: string) => readFileSync(new URL(`../src/assets/schrift/${datei}`, import.meta.url));
  const lade = async () => ({ fontkit, normal: schrift('NotoSans_400Regular.ttf'), fett: schrift('NotoSans_700Bold.ttf') });
  const mitName = (name: string) => {
    const a = beispiel();
    a.nehmer.name = name;
    return erzeugeVertrag(a, 'kompakt', 'de');
  };

  it('lädt für gewöhnliche Namen keine Schrift nach', async () => {
    let geladen = false;
    await erzeugePdf(mitName('J\u00f6rg Wei\u00df'), 't', async () => { geladen = true; return lade(); });
    expect(geladen).toBe(false);
  });
  // Frueher wurde daraus "GRO?MANN", "Sahin" und "????"
  it.each(['GRO\u1e9eMANN', '\u015eahin', '\u0141ukasz', '\u0418\u0432\u0430\u043d', 'Nguy\u1ec5n'])('bettet für %s die Schrift ein', async (name) => {
    expect(istWinAnsi(name)).toBe(false);
    const bytes = await erzeugePdf(mitName(name), 't', lade);
    // Ganze Schrift eingebettet: Mit subset fehlten im Ausdruck die meisten Buchstaben (rund 19 KB)
    expect(bytes.length).toBeGreaterThan(80_000);
  });
  it('bricht ab, statt ein Zeichen zu ersetzen', async () => {
    await expect(erzeugePdf(mitName('\u5f20\u4f1f'), 't', lade)).rejects.toThrow(ZeichenFehlen);
    await expect(erzeugePdf(mitName('\u015eahin'), 't')).rejects.toThrow(ZeichenFehlen);
  });
});

describe('ratenplan', () => {
  const tag = (jahr: number, monat = 1) => ({ jahr, monat, tag: 1 });
  // Frueher brach der Plan nach 120 Raten still ab
  it('15 Jahre monatlich reichen bis zum Enddatum', () => {
    const plan = ratenplan(3_000_000, 'monatlich', tag(2027, 2), tag(2042));
    expect(plan.length).toBe(180);
    expect(plan[179].faellig).toEqual(tag(2042));
  });
  it('zu viele oder leere Raten ergeben keinen Plan', () => {
    expect(ratenplan(3_000_000, 'monatlich', tag(2027, 2), tag(2057)).length).toBe(HOECHSTZAHL_RATEN);
    expect(ratenplan(3_000_000, 'monatlich', tag(2027), tag(2057))).toEqual([]);
    expect(ratenplan(5, 'monatlich', tag(2027), tag(2028))).toEqual([]);
  });
  it('nennt den Einwand', () => {
    expect(ratenEinwand('einmal', true, 100, null, null)).toBeNull();
    expect(ratenEinwand('monatlich', true, 100, tag(2027), null)).toBe('ohne-ende');
    expect(ratenEinwand('monatlich', false, 100, tag(2029), tag(2028))).toBe('reihenfolge');
    expect(ratenEinwand('monatlich', false, 300_000, tag(2027), tag(2060))).toBe('zu-viele');
    expect(ratenEinwand('monatlich', false, 300_000, tag(2027), tag(2028))).toBeNull();
    expect(ratenEinwand('monatlich', false, 300_000, null, tag(2028))).toBeNull();
  });
  it('verteilt den Rest auf die letzte Rate', () => {
    const plan = ratenplan(100000, 'monatlich', { jahr: 2026, monat: 10, tag: 1 }, { jahr: 2026, monat: 12, tag: 1 });
    expect(plan.map((r) => r.cent)).toEqual([33333, 33333, 33334]);
    expect(plan.reduce((s, r) => s + r.cent, 0)).toBe(100000);
  });
  it('bleibt beim 31. und rutscht nicht dauerhaft auf den 28.', () => {
    const plan = ratenplan(40000, 'monatlich', { jahr: 2027, monat: 1, tag: 31 }, { jahr: 2027, monat: 4, tag: 30 });
    expect(plan.map((r) => r.faellig.tag)).toEqual([31, 28, 31, 30]);
  });
  it('vierteljährlich', () => {
    const plan = ratenplan(120000, 'vierteljaehrlich', { jahr: 2027, monat: 1, tag: 15 }, { jahr: 2027, monat: 12, tag: 31 });
    expect(plan.map((r) => r.faellig.monat)).toEqual([1, 4, 7, 10]);
  });
  it('liefert nichts, wenn der Beginn nach dem Ende liegt', () => {
    expect(ratenplan(1000, 'monatlich', { jahr: 2028, monat: 1, tag: 1 }, { jahr: 2027, monat: 1, tag: 1 })).toEqual([]);
  });
});

function beispiel(): Angaben {
  const a = leereAngaben();
  a.geber.name = 'Anna Berger';
  a.geber.adresse = 'Lindenweg 12, 04109 Leipzig';
  a.nehmer.name = 'Jonas Keller';
  a.nehmer.adresse = 'Am Markt 3, 04109 Leipzig';
  a.nehmer.geburt = { jahr: 1986, monat: 11, tag: 2 };
  a.nehmer.ausweis = 'L01X00T47';
  a.cent = 250000;
  a.zurueck = { jahr: 2027, monat: 12, tag: 31 };
  return a;
}

describe('erzeugeVertrag', () => {
  it('bestätigt den Empfang und nennt Betrag in Worten', () => {
    const text = alsText(erzeugeVertrag(beispiel(), 'kompakt', 'de'));
    expect(text).toContain('Jonas Keller, wohnhaft Am Markt 3, 04109 Leipzig, geboren am 02.11.1986, Ausweisnummer L01X00T47 (Darlehensnehmer/in), bestätigt, von Anna Berger');
    expect(text).toContain('Bei verspäteter Zahlung gelten die gesetzlichen Verzugszinsen (§ 288 BGB).');
    expect(text).toMatch(/Vorlage © \d{4} Michael Blaess\.$/);
    expect(text).toContain('ein Darlehen über 2.500,00 EUR (in Worten: zweitausendfünfhundert Euro) in bar erhalten zu haben.');
    expect(text).toContain('Das Darlehen ist bis zum 31.12.2027 in einer Summe zurückzuzahlen.');
    expect(text).toContain('Das Darlehen ist zinslos.');
  });

  it('Geburtsdatum und Ausweis des Schuldners stehen auch leer als Lücke im Text', () => {
    const a = beispiel();
    a.nehmer.geburt = null;
    a.nehmer.ausweis = '';
    const text = alsText(erzeugeVertrag(a, 'kompakt', 'de'));
    expect(text).toContain('geboren am ____, Ausweisnummer ____ (Darlehensnehmer/in)');
    // beim Geber nur, wenn angegeben
    expect(text).not.toContain('Leipzig, geboren am ____, Ausweisnummer ____ (Darlehensgeber/in)');
  });

  it('nennt Zeugin mit Anschrift, Geburtsdatum und Ausweis', () => {
    const a = beispiel();
    a.zeuge = { name: 'Eva Lang', adresse: 'Ring 1, 04109 Leipzig', geburt: { jahr: 1970, monat: 5, tag: 1 }, ausweis: 'T22000129' };
    expect(alsText(erzeugeVertrag(a, 'kompakt', 'de'))).toContain('Zeuge/Zeugin: Eva Lang, wohnhaft Ring 1, 04109 Leipzig, geboren am 01.05.1970, Ausweisnummer T22000129');
  });

  it('enthält keine Gerichtsstandsklausel', () => {
    for (const fassung of ['kompakt', 'ausfuehrlich'] as const) {
      expect(alsText(erzeugeVertrag(beispiel(), fassung, 'de'))).not.toMatch(/Gerichtsstand/);
    }
  });

  it('nummeriert die Paragrafen der ausführlichen Fassung ohne Lücke und Doppel', () => {
    const nummern = erzeugeVertrag(beispiel(), 'ausfuehrlich', 'de')
      .filter((b) => b.art === 'ueberschrift')
      .map((b) => Number((b as { text: string }).text.match(/§ (\d+)/)?.[1]));
    expect(nummern).toEqual(nummern.map((_, i) => i + 1));
  });

  it('schreibt Zinsen mit Verb und Komma', () => {
    const a = beispiel();
    a.zinssatz = 3.5;
    expect(alsText(erzeugeVertrag(a, 'kompakt', 'de'))).toContain('Das Darlehen wird mit 3,5 % pro Jahr verzinst.');
    expect(alsText(erzeugeVertrag(a, 'kompakt', 'en'))).toContain('The loan bears interest at 3.5 % per year.');
  });

  it('ein unklarer Zinssatz wird zur Lücke, nicht zu "zinslos"', () => {
    const a = beispiel();
    a.zinssatz = 'unklar';
    const text = alsText(erzeugeVertrag(a, 'kompakt', 'de'));
    expect(text).not.toContain('zinslos');
    expect(text).toContain('wird mit ____ % pro Jahr verzinst');
  });

  it('unbefristet nennt die Kündigungsfrist', () => {
    const a = beispiel();
    a.unbefristet = true;
    a.zurueck = null;
    expect(alsText(erzeugeVertrag(a, 'kompakt', 'de'))).toContain('mit einer Frist von drei Monaten kündigt');
  });

  it('Raten erzeugen Satz und Plan', () => {
    const a = beispiel();
    a.rhythmus = 'monatlich';
    a.ersteRate = { jahr: 2027, monat: 1, tag: 1 };
    const b = erzeugeVertrag(a, 'kompakt', 'de');
    expect(alsText(b)).toContain('Das Darlehen wird in 12 monatlichen Raten zurückgezahlt, erstmals am 01.01.2027, zuletzt am 01.12.2027.');
    const tabelle = b.find((x) => x.art === 'tabelle');
    expect(tabelle && tabelle.art === 'tabelle' ? tabelle.zeilen.length : 0).toBe(12);
  });

  it('die leere Vorlage hat Schreiblinien und Alternativen', () => {
    const b = erzeugeVertrag(leereAngaben(), 'kompakt', 'de', true);
    const text = alsText(b);
    expect(text).toContain('in bar / per Überweisung');
    expect(text).toContain('zinslos / wird mit ____ % pro Jahr verzinst');
    expect(text).not.toMatch(/undefined|null|NaN/);
  });

  it('Quittung und Raten-Vorlage erzeugen sauberen Text', () => {
    for (const s of ['de', 'en'] as const) {
      for (const f of ['raten', 'quittung', 'ausfuehrlich'] as const) {
        // Tabellenzeilen haben absichtlich leere Zellen, geprueft wird der Fliesstext
        const text = alsText(erzeugeVertrag(leereAngaben(), f, s, true))
          .split('\n')
          .filter((z) => !z.includes('|'))
          .join('\n');
        expect(text).not.toMatch(/undefined|null|NaN| {2,}/);
      }
    }
  });
});

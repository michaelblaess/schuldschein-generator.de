import { formatiereBetrag, leseBetrag } from '../lib/betrag';
import { formatiereTag, heute, leseIso, vergleiche } from '../lib/datum';
import { zeichneDokument } from '../lib/dokument-dom';
import type { Sprache } from '../lib/i18n';
import { istGueltigeIban } from '../lib/iban';
import { erzeugeKalender, type Termin } from '../lib/kalender';
import { ratenEinwand, ratenplan, type Rhythmus } from '../lib/raten';
import { GT } from '../lib/texte-generator';
import { erzeugeVertrag, leereAngaben, type Angaben, type Auszahlung, type Fassung } from '../lib/vertrag';
import { betragInWorten } from '../lib/zahlwort';
import { leseZins, zinsenInCent } from '../lib/zins';
import { dateiname, feld, gewaehlt, ladeHerunter, Pruefer, verbindeAusgabe, wert } from './formular';

const SPEICHER = 'schuldschein-eingaben';

/** Namen der Analytics-Ereignisse für die beiden Ausgabewege des Generators. */
const ANALYTICS_EREIGNIS = {
  pdf: 'schuldschein_pdf',
  drucken: 'schuldschein_drucken',
} as const;

/**
 * Meldet ein Ereignis an Google Analytics, falls der Besucher der Statistik zugestimmt hat.
 * `window.gtag` gibt es schon vor der Einwilligung (Consent Mode), es allein reicht als Prüfung nicht.
 * Es gehen bewusst keine Parameter mit: Der Dateiname enthält den Namen des Darlehensnehmers.
 * @param name Name des Ereignisses aus {@link ANALYTICS_EREIGNIS}.
 */
function meldeEreignis(name: string): void {
  const fenster = window as unknown as { gtag?: (...argumente: unknown[]) => void; __einwilligung?: { statistik?: boolean } };
  if (fenster.__einwilligung?.statistik) {
    fenster.gtag?.('event', name);
  }
}

/** Alle Felder, die gemerkt werden koennen. Radios und Haekchen werden gesondert behandelt. */
const TEXTFELDER = [
  'geber_name', 'nehmer_name', 'geber_adresse', 'nehmer_adresse', 'summe', 'zurueck', 'zinssatz', 'rhythmus', 'erste',
  'geber_geburt', 'geber_ausweis', 'nehmer_geburt', 'nehmer_ausweis', 'geber_iban', 'nehmer_iban', 'zweck',
  'zeuge_name', 'zeuge_adresse', 'zeuge_geburt', 'zeuge_ausweis',
];

function sprich(s: Sprache): string {
  return s === 'de' ? 'de-DE' : 'en-GB';
}

/**
 * Verbindet Formular, Vorschau, Leiste und Speicher. Wird einmal beim Laden aufgerufen.
 */
export function starteGenerator(): void {
  const wurzel = document.getElementById('generator');
  if (!wurzel) {
    return;
  }
  const sprache = (wurzel.dataset.sprache === 'en' ? 'en' : 'de') as Sprache;
  const g = GT[sprache];
  const blatt = document.querySelector<HTMLElement>('#dokument .blatt');
  const merken = feld('merken');
  let letzteAngaben: Angaben = leereAngaben();
  let letzteFassung: Fassung = 'kompakt';
  const pruefer = new Pruefer(g);
  const pruefe = pruefer.pruefe.bind(pruefer);
  let termine: Termin[] = [];

  const lade = () => {
    try {
      const roh = localStorage.getItem(SPEICHER);
      if (!roh) {
        return;
      }
      const daten = JSON.parse(roh) as Record<string, string>;
      for (const id of TEXTFELDER) {
        if (typeof daten[id] === 'string' && feld(id)) {
          feld(id).value = daten[id];
        }
      }
      feld('unbefristet').checked = daten.unbefristet === '1';
      for (const name of ['auszahlung', 'fassung']) {
        const radio = [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)].find((r) => r.value === daten[name]);
        if (radio) {
          radio.checked = true;
        }
      }
      merken.checked = true;
    } catch {
      // Gesperrter oder kaputter Speicher: dann eben mit leerem Formular
    }
  };

  const speichere = () => {
    try {
      if (!merken.checked) {
        localStorage.removeItem(SPEICHER);
        return;
      }
      const daten: Record<string, string> = {};
      for (const id of TEXTFELDER) {
        daten[id] = feld(id)?.value ?? '';
      }
      daten.unbefristet = feld('unbefristet').checked ? '1' : '';
      daten.auszahlung = gewaehlt('auszahlung');
      daten.fassung = gewaehlt('fassung');
      localStorage.setItem(SPEICHER, JSON.stringify(daten));
    } catch {
      // Ohne Speicher geht nichts verloren ausser dem Merken
    }
  };

  const aktualisiere = () => {
    const a = leereAngaben();
    pruefer.beginne();
    const heuteTag = heute();
    a.geber.name = wert('geber_name');
    a.geber.adresse = wert('geber_adresse');
    a.nehmer.name = wert('nehmer_name');
    a.nehmer.adresse = wert('nehmer_adresse');
    a.geber.geburt = leseIso(wert('geber_geburt'));
    a.nehmer.geburt = leseIso(wert('nehmer_geburt'));
    a.geber.ausweis = wert('geber_ausweis');
    a.nehmer.ausweis = wert('nehmer_ausweis');
    a.zweck = wert('zweck');
    a.zeuge = { name: wert('zeuge_name'), adresse: wert('zeuge_adresse'), geburt: leseIso(wert('zeuge_geburt')), ausweis: wert('zeuge_ausweis') };
    a.auszahlung = (gewaehlt('auszahlung') || 'bar') as Auszahlung;
    a.rhythmus = (wert('rhythmus') || 'einmal') as Rhythmus;

    for (const [id, tag] of [['geber_geburt', a.geber.geburt], ['nehmer_geburt', a.nehmer.geburt], ['zeuge_geburt', a.zeuge.geburt]] as const) {
      pruefe(id, tag && (tag.jahr < 1900 || vergleiche(tag, heuteTag) > 0) ? g.fehlerGeburt : '');
    }

    // Betrag
    const summeText = wert('summe');
    a.cent = summeText ? leseBetrag(summeText, sprache) : null;
    feld('summe').classList.toggle('viele', feld('summe').value.length > 10);
    pruefe('summe', summeText && !a.cent ? g.fehlerBetrag : '');
    const worte = document.getElementById('summe-worte');
    if (worte) {
      worte.textContent = a.cent ? betragInWorten(a.cent, sprache) : '';
    }

    // Rueckzahlung
    a.unbefristet = feld('unbefristet').checked;
    const zurueckFeld = feld('zurueck');
    zurueckFeld.disabled = a.unbefristet;
    zurueckFeld.required = !a.unbefristet;
    a.zurueck = a.unbefristet ? null : leseIso(wert('zurueck'));
    a.ersteRate = leseIso(wert('erste'));
    const einwand = ratenEinwand(a.rhythmus, a.unbefristet, a.cent, a.ersteRate, a.zurueck);
    if (einwand === 'ohne-ende') {
      pruefe('zurueck', g.fehlerRatenOhneEnde);
    } else {
      // Nur ein Hinweis: Auch ein laengst faelliges Darlehen laesst sich noch aufschreiben
      pruefe('zurueck', a.zurueck && vergleiche(a.zurueck, heuteTag) < 0 ? g.fehlerVergangen : '', false);
    }
    pruefe('erste', einwand === 'reihenfolge' ? g.fehlerRaten : einwand === 'zu-viele' ? g.fehlerRatenZuViele : '');

    // Zinsen
    a.zinssatz = leseZins(wert('zinssatz'));
    pruefe('zinssatz', a.zinssatz === 'unklar' ? g.fehlerZins : '');

    // Zahlungen: daraus entstehen Zinsschaetzung und Kalendertermine
    const einzeln = a.rhythmus === 'einmal';
    const zahlungen = !a.cent || !a.zurueck
      ? []
      : einzeln
        ? [{ nummer: 1, faellig: a.zurueck, cent: a.cent }]
        : a.ersteRate ? ratenplan(a.cent, a.rhythmus, a.ersteRate, a.zurueck) : [];
    const summe = (cent: number) => `${formatiereBetrag(cent, sprache)} EUR`;
    const zinsBox = document.getElementById('zins-summe');
    if (zinsBox) {
      let text = '';
      if (a.cent && a.zinssatz && a.zinssatz !== 'unklar') {
        if (a.unbefristet && einzeln) {
          text = g.zinsImJahr.replace('{z}', summe(Math.round((a.cent * a.zinssatz) / 100)));
        } else if (zahlungen.length && vergleiche(zahlungen[0].faellig, heuteTag) > 0) {
          const zinsen = zinsenInCent(a.cent, a.zinssatz, heuteTag, zahlungen);
          const letzter = formatiereTag(zahlungen[zahlungen.length - 1].faellig, sprache);
          text = g.zinsGesamt.replace('{z}', summe(zinsen)).replace('{d}', letzter).replace('{s}', summe(a.cent + zinsen));
        }
      }
      zinsBox.textContent = text;
    }
    termine = zahlungen.map((z) => ({
      tag: z.faellig,
      titel: (einzeln ? g.terminEinmal : g.terminRate)
        .replace('{n}', String(z.nummer)).replace('{g}', String(zahlungen.length)).replace('{b}', summe(z.cent)),
      // Als Funktion, sonst wuerde ein "$&" im Namen als Muster gelesen
      text: [
        a.nehmer.name && a.geber.name ? g.terminText.replace('{n}', () => a.nehmer.name).replace('{g}', () => a.geber.name) : '',
        a.zinssatz ? g.terminZinsen : '',
      ].filter(Boolean).join(' '),
    }));
    const kalender = document.getElementById('kalender-block');
    if (kalender) {
      kalender.hidden = !termine.length;
    }

    // IBAN
    for (const id of ['geber_iban', 'nehmer_iban']) {
      const iban = wert(id);
      pruefe(id, iban && !istGueltigeIban(iban) ? g.fehlerIban : '');
    }
    a.geber.iban = istGueltigeIban(wert('geber_iban')) ? wert('geber_iban') : '';
    a.nehmer.iban = istGueltigeIban(wert('nehmer_iban')) ? wert('nehmer_iban') : '';

    // Zusammenfassungen der Streifen, damit man auch zugeklappt sieht, was gilt
    const setze = (schluessel: string, text: string) => {
      const el = document.querySelector(`[data-zusammenfassung="${schluessel}"]`);
      if (el) {
        const falsch = pruefer.auffaellig.some((f) => feld(f.id).closest('details') === el.closest('details'));
        el.textContent = falsch ? g.pruefenKurz : text;
        el.classList.toggle('falsch', falsch);
      }
    };
    setze('zinsen', a.zinssatz && a.zinssatz !== 'unklar' ? `${a.zinssatz.toLocaleString(sprich(sprache))}${g.proJahr}` : g.zinslos);
    setze('raten', a.rhythmus === 'monatlich' ? g.monatlich : a.rhythmus === 'vierteljaehrlich' ? g.vierteljaehrlich : g.einmal);
    setze('bank', a.geber.iban || a.nehmer.iban ? g.angegeben : g.nichtAngegeben);
    setze('zweck', a.zweck ? g.angegeben : g.nichtAngegeben);
    setze('zeuge', a.zeuge.name || g.keine);

    // Pflichtangaben: jede Pruefung ein Kaestchen in der Leiste
    const pflicht: { ok: boolean; name: string }[] = [
      { ok: !!a.geber.name, name: g.pflicht.geber_name },
      { ok: !!a.geber.adresse, name: g.pflicht.geber_adresse },
      { ok: !!a.nehmer.name, name: g.pflicht.nehmer_name },
      { ok: !!a.nehmer.adresse, name: g.pflicht.nehmer_adresse },
      { ok: !!a.nehmer.geburt, name: g.pflicht.nehmer_geburt },
      { ok: !!a.nehmer.ausweis, name: g.pflicht.nehmer_ausweis },
      { ok: !!a.cent, name: g.pflicht.summe },
      { ok: !!a.zurueck || (a.unbefristet && a.rhythmus === 'einmal'), name: g.pflicht.zurueck },
    ];
    if (a.rhythmus !== 'einmal') {
      pflicht.push({ ok: !!a.ersteRate, name: g.pflicht.erste });
    }
    pruefer.zeigeStand(pflicht);

    letzteFassung = (gewaehlt('fassung') || 'kompakt') as Fassung;
    letzteAngaben = a;
    if (blatt) {
      zeichneDokument(blatt, erzeugeVertrag(a, letzteFassung, sprache));
    }
    speichere();
  };

  lade();
  aktualisiere();
  document.addEventListener('input', aktualisiere);
  document.addEventListener('change', aktualisiere);

  document.getElementById('leeren')?.addEventListener('click', () => {
    for (const id of TEXTFELDER) {
      if (feld(id)) {
        feld(id).value = id === 'rhythmus' ? 'einmal' : '';
      }
    }
    feld('unbefristet').checked = false;
    for (const name of ['auszahlung', 'fassung']) {
      const erstes = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (erstes) {
        erstes.checked = true;
      }
    }
    aktualisiere();
    feld('geber_name').focus();
  });

  verbindeAusgabe({
    pruefer, texte: g, titel: g.datei,
    bausteine: () => erzeugeVertrag(letzteAngaben, letzteFassung, sprache),
    name: () => dateiname(g.datei, letzteAngaben.nehmer.name),
    gedruckt: () => meldeEreignis(ANALYTICS_EREIGNIS.drucken),
    gespeichert: () => meldeEreignis(ANALYTICS_EREIGNIS.pdf),
  });

  document.getElementById('kalender')?.addEventListener('click', () => {
    if (pruefer.ohneFehler() && termine.length) {
      ladeHerunter(erzeugeKalender(termine), `${dateiname(g.kalenderDatei, letzteAngaben.nehmer.name)}.ics`, 'text/calendar;charset=utf-8');
    }
  });
}

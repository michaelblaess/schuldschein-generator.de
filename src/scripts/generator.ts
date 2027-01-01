import { leseBetrag } from '../lib/betrag';
import { heute, leseIso, vergleiche } from '../lib/datum';
import { zeichneDokument } from '../lib/dokument-dom';
import type { Sprache } from '../lib/i18n';
import { istGueltigeIban } from '../lib/iban';
import { ratenEinwand, type Rhythmus } from '../lib/raten';
import { GT } from '../lib/texte-generator';
import { erzeugeVertrag, leereAngaben, type Angaben, type Auszahlung, type Fassung } from '../lib/vertrag';
import { saeubere } from '../lib/zeichen';
import { betragInWorten } from '../lib/zahlwort';
import { leseZins } from '../lib/zins';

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

function feld(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

function wert(id: string): string {
  return saeubere(feld(id)?.value ?? '').trim();
}

function gewaehlt(name: string): string {
  return (document.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? '';
}

function zeigeFehler(id: string, text: string): void {
  const f = feld(id);
  const box = document.getElementById(`${id}-fehler`);
  if (!f || !box) {
    return;
  }
  f.setAttribute('aria-invalid', text ? 'true' : 'false');
  box.textContent = text;
  box.hidden = !text;
}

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
  /** Felder mit einer Meldung. Sperrende Fehler ergaeben einen falschen Vertrag, Hinweise nicht. */
  let auffaellig: { id: string; sperrt: boolean }[] = [];
  const aktionsMeldung = document.getElementById('aktion-meldung');

  const melde = (text: string) => {
    if (aktionsMeldung) {
      aktionsMeldung.textContent = text;
      aktionsMeldung.hidden = !text;
    }
  };

  const pruefe = (id: string, text: string, sperrt = true) => {
    zeigeFehler(id, text);
    if (text) {
      auffaellig.push({ id, sperrt });
    }
  };

  /** Springt zum ersten sperrenden Fehler, auch in einen zugeklappten Streifen. Gibt zurück, ob es weitergehen darf. */
  const ohneFehler = (): boolean => {
    const erster = auffaellig.find((f) => f.sperrt);
    if (!erster) {
      melde('');
      return true;
    }
    const ziel = feld(erster.id);
    ziel.closest('details')?.setAttribute('open', '');
    ziel.focus();
    ziel.scrollIntoView({ block: 'center' });
    melde(`${g.meldungFehler}${g.angabe[erster.id]}`);
    return false;
  };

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
    auffaellig = [];
    melde('');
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
        const falsch = auffaellig.some((f) => feld(f.id).closest('details') === el.closest('details'));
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
    const erledigt = pflicht.filter((p) => p.ok).length;
    const fehlend = pflicht.filter((p) => !p.ok).map((p) => p.name);
    const kaestchen = document.getElementById('fortschritt');
    if (kaestchen) {
      kaestchen.replaceChildren(...pflicht.map((_, i) => {
        const k = document.createElement('span');
        k.className = i < erledigt ? 'voll' : '';
        return k;
      }));
      kaestchen.setAttribute('aria-valuemax', String(pflicht.length));
      kaestchen.setAttribute('aria-valuenow', String(erledigt));
    }
    const titel = document.getElementById('stand-titel');
    const text = document.getElementById('stand-text');
    if (titel && text) {
      const zuPruefen = auffaellig.map((f) => g.angabe[f.id]).join(', ');
      const zahl = `${erledigt}${g.von}${pflicht.length}${g.pflichtangaben}`;
      titel.textContent = zuPruefen ? `${g.pruefen}${zuPruefen}` : fehlend.length === 0 ? g.allesDa : zahl;
      text.textContent = fehlend.length ? `${g.fehlt}${fehlend.join(', ')}` : zuPruefen ? zahl : g.jetzt;
    }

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

  document.getElementById('drucken')?.addEventListener('click', () => {
    if (!ohneFehler()) {
      return;
    }
    // Vor print() melden: der Dialog blockiert das Skript, bis er geschlossen ist
    meldeEreignis(ANALYTICS_EREIGNIS.drucken);
    window.print();
  });

  const pdfKnopf = document.getElementById('pdf') as HTMLButtonElement | null;
  pdfKnopf?.addEventListener('click', async () => {
    if (!ohneFehler()) {
      return;
    }
    pdfKnopf.disabled = true;
    pdfKnopf.textContent = pdfKnopf.dataset.laeuft ?? '';
    try {
      // Erst beim Klick laden: pdf-lib ist gross und wird nur hier gebraucht
      const [{ erzeugePdf }, { ladeSchrift }] = await Promise.all([import('../lib/pdf'), import('../lib/pdf-schrift')]);
      const bausteine = erzeugeVertrag(letzteAngaben, letzteFassung, sprache);
      const bytes = await erzeugePdf(bausteine, g.datei, ladeSchrift);
      const name = [g.datei, letzteAngaben.nehmer.name]
        .filter(Boolean)
        .join('_')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9_.-]+/g, '-')
        .replace(/[_-]+$/, '');
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      meldeEreignis(ANALYTICS_EREIGNIS.pdf);
    } catch (fehler) {
      // Am Namen erkannt: Die Klasse steckt im nachgeladenen Teil
      const zeichen = (fehler as { zeichen?: string[] }).zeichen;
      melde(zeichen ? g.meldungZeichen.replace('{z}', zeichen.join(' ')) : g.meldungPdf);
      console.warn('PDF nicht erstellt', fehler);
    } finally {
      pdfKnopf.disabled = false;
      pdfKnopf.textContent = pdfKnopf.dataset.text ?? '';
    }
  });
}


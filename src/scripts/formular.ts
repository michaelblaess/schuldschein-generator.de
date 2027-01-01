import { saeubere } from '../lib/zeichen';
import type { Baustein } from '../lib/vertrag';

/*
 * Gemeinsames Verhalten von Generator und Quittung: Felder lesen, Fehler zeigen, Leiste,
 * PDF und Drucken.
 */

/** Texte, die Leiste und Meldungen brauchen. */
export interface FormularTexte {
  angabe: Record<string, string>;
  meldungFehler: string;
  meldungPdf: string;
  meldungZeichen: string;
  pruefen: string;
  von: string;
  pflichtangaben: string;
  allesDa: string;
  jetzt: string;
  fehlt: string;
}

export interface Pflicht {
  ok: boolean;
  name: string;
}

export function feld(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

export function wert(id: string): string {
  return saeubere(feld(id)?.value ?? '').trim();
}

export function gewaehlt(name: string): string {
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

/** Sammelt die Meldungen eines Durchgangs und zeigt den Stand in der Leiste. */
export class Pruefer {
  /** Felder mit einer Meldung. Sperrende Fehler ergaeben ein falsches Dokument, Hinweise nicht. */
  auffaellig: { id: string; sperrt: boolean }[] = [];

  constructor(private readonly texte: FormularTexte) {}

  beginne(): void {
    this.auffaellig = [];
    this.melde('');
  }

  melde(text: string): void {
    const box = document.getElementById('aktion-meldung');
    if (box) {
      box.textContent = text;
      box.hidden = !text;
    }
  }

  pruefe(id: string, text: string, sperrt = true): void {
    zeigeFehler(id, text);
    if (text) {
      this.auffaellig.push({ id, sperrt });
    }
  }

  /** Springt zum ersten sperrenden Fehler, auch in einen zugeklappten Streifen. Gibt zurück, ob es weitergehen darf. */
  ohneFehler(): boolean {
    const erster = this.auffaellig.find((f) => f.sperrt);
    if (!erster) {
      this.melde('');
      return true;
    }
    const ziel = feld(erster.id);
    ziel.closest('details')?.setAttribute('open', '');
    ziel.focus();
    ziel.scrollIntoView({ block: 'center' });
    this.melde(`${this.texte.meldungFehler}${this.texte.angabe[erster.id]}`);
    return false;
  }

  /** Pflichtangaben: jede Prüfung ein Kästchen in der Leiste. */
  zeigeStand(pflicht: Pflicht[]): void {
    const g = this.texte;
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
      const zuPruefen = this.auffaellig.map((f) => g.angabe[f.id]).join(', ');
      const zahl = `${erledigt}${g.von}${pflicht.length}${g.pflichtangaben}`;
      titel.textContent = zuPruefen ? `${g.pruefen}${zuPruefen}` : fehlend.length === 0 ? g.allesDa : zahl;
      text.textContent = fehlend.length ? `${g.fehlt}${fehlend.join(', ')}` : zuPruefen ? zahl : g.jetzt;
    }
  }
}

/** Dateiname ohne Endung aus Titel und Name, ohne Zeichen, die ein Dateisystem stören. */
export function dateiname(...teile: string[]): string {
  return teile
    .filter(Boolean)
    .join('_')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/[_-]+$/, '');
}

/** Bietet Daten als Datei an. Sie entsteht im Browser, nichts davon geht ins Netz. */
export function ladeHerunter(inhalt: BlobPart, name: string, typ: string): void {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Verbindet die Knöpfe "Drucken" und "PDF speichern" mit dem aktuellen Dokument. */
export function verbindeAusgabe(optionen: {
  pruefer: Pruefer;
  texte: FormularTexte;
  titel: string;
  bausteine: () => Baustein[];
  name: () => string;
  gedruckt?: () => void;
  gespeichert?: () => void;
}): void {
  const { pruefer, texte, titel } = optionen;
  document.getElementById('drucken')?.addEventListener('click', () => {
    if (!pruefer.ohneFehler()) {
      return;
    }
    // Vor print() melden: der Dialog blockiert das Skript, bis er geschlossen ist
    optionen.gedruckt?.();
    window.print();
  });

  const knopf = document.getElementById('pdf') as HTMLButtonElement | null;
  knopf?.addEventListener('click', async () => {
    if (!pruefer.ohneFehler()) {
      return;
    }
    knopf.disabled = true;
    knopf.textContent = knopf.dataset.laeuft ?? '';
    try {
      // Erst beim Klick laden: pdf-lib ist gross und wird nur hier gebraucht
      const [{ erzeugePdf }, { ladeSchrift }] = await Promise.all([import('../lib/pdf'), import('../lib/pdf-schrift')]);
      const bytes = await erzeugePdf(optionen.bausteine(), titel, ladeSchrift);
      ladeHerunter(bytes as BlobPart, `${optionen.name()}.pdf`, 'application/pdf');
      optionen.gespeichert?.();
    } catch (fehler) {
      // Am Namen erkannt: Die Klasse steckt im nachgeladenen Teil
      const zeichen = (fehler as { zeichen?: string[] }).zeichen;
      pruefer.melde(zeichen ? texte.meldungZeichen.replace('{z}', zeichen.join(' ')) : texte.meldungPdf);
      console.warn('PDF nicht erstellt', fehler);
    } finally {
      knopf.disabled = false;
      knopf.textContent = knopf.dataset.text ?? '';
    }
  });
}

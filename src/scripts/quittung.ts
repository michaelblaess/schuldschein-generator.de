import { leseBetrag } from '../lib/betrag';
import { heute, leseIso, vergleiche } from '../lib/datum';
import { zeichneDokument } from '../lib/dokument-dom';
import type { Sprache } from '../lib/i18n';
import { GT } from '../lib/texte-generator';
import { QT } from '../lib/texte-quittung';
import { erzeugeQuittung, leereQuittung, type QuittungAngaben } from '../lib/vertrag';
import { betragInWorten } from '../lib/zahlwort';
import { dateiname, feld, gewaehlt, Pruefer, verbindeAusgabe, wert } from './formular';

/**
 * Verbindet Formular, Vorschau und Leiste der Quittung. Hier wird nichts gespeichert
 * und nichts an die Statistik gemeldet.
 */
export function starteQuittung(): void {
  const wurzel = document.getElementById('quittung');
  if (!wurzel) {
    return;
  }
  const sprache: Sprache = wurzel.dataset.sprache === 'en' ? 'en' : 'de';
  const q = QT[sprache];
  const g = GT[sprache];
  const texte = { ...g, angabe: q.angabe };
  const pruefer = new Pruefer(texte);
  const blatt = document.querySelector<HTMLElement>('#dokument .blatt');
  let angaben: QuittungAngaben = leereQuittung();

  const betrag = (id: string): number | null => {
    const text = wert(id);
    const cent = text ? leseBetrag(text, sprache) : null;
    feld(id).classList.toggle('viele', feld(id).value.length > 10);
    pruefer.pruefe(id, text && !cent ? g.fehlerBetrag : '');
    return cent;
  };

  const aktualisiere = () => {
    pruefer.beginne();
    const a = leereQuittung();
    a.empfaenger = wert('q_geber');
    a.zahler = wert('q_nehmer');
    a.cent = betrag('q_betrag');
    const worte = document.getElementById('q_betrag-worte');
    if (worte) {
      worte.textContent = a.cent ? betragInWorten(a.cent, sprache) : '';
    }
    a.gezahltAm = leseIso(wert('q_tag'));
    a.darlehenVom = leseIso(wert('q_vom'));
    pruefer.pruefe('q_tag', a.gezahltAm && vergleiche(a.gezahltAm, heute()) > 0 ? q.fehlerZukunft : '');
    pruefer.pruefe('q_vom', a.darlehenVom && a.gezahltAm && vergleiche(a.darlehenVom, a.gezahltAm) > 0 ? q.fehlerVorher : '');

    a.getilgt = gewaehlt('q_rest') !== 'offen';
    (document.getElementById('block-offen') as HTMLElement).hidden = a.getilgt;
    (document.getElementById('block-zurueck') as HTMLElement).hidden = !a.getilgt;
    // Ein verstecktes Feld darf keinen Fehler behalten
    a.offen = a.getilgt ? null : betrag('q_offen');
    a.scheinZurueck = feld('q_zurueck').checked;

    const pflicht = [
      { ok: !!a.empfaenger, name: q.angabe.q_geber },
      { ok: !!a.zahler, name: q.angabe.q_nehmer },
      { ok: !!a.cent, name: q.angabe.q_betrag },
      { ok: !!a.gezahltAm, name: q.angabe.q_tag },
      { ok: !!a.darlehenVom, name: q.angabe.q_vom },
    ];
    if (!a.getilgt) {
      pflicht.push({ ok: !!a.offen, name: q.angabe.q_offen });
    }
    pruefer.zeigeStand(pflicht);
    angaben = a;
    if (blatt) {
      zeichneDokument(blatt, erzeugeQuittung(a, sprache));
    }
  };

  const formular = document.getElementById('beleg') as HTMLFormElement;
  formular.addEventListener('submit', (e) => e.preventDefault());
  document.addEventListener('input', aktualisiere);
  document.addEventListener('change', aktualisiere);
  document.getElementById('leeren')?.addEventListener('click', () => {
    formular.reset();
    aktualisiere();
    feld('q_geber').focus();
  });
  verbindeAusgabe({
    pruefer, texte, titel: q.datei,
    bausteine: () => erzeugeQuittung(angaben, sprache),
    name: () => dateiname(q.datei, angaben.zahler),
  });
  aktualisiere();
}

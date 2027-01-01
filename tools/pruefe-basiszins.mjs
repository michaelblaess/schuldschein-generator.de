// Prueft, ob der hinterlegte Basiszinssatz noch gilt. Rueckgabewert 1, sobald er veraltet ist.
//   node tools/pruefe-basiszins.mjs          vergleicht mit der Tabelle der Bundesbank
//   node tools/pruefe-basiszins.mjs --datum  prueft nur das Halbjahr, ohne Netz (vor dem Deploy)
import { readFileSync } from 'node:fs';

const quelltext = readFileSync(new URL('../src/lib/basiszins.ts', import.meta.url), 'utf8');
const neuester = /\{ ab: '(\d{2}\.\d{2}\.\d{4})', prozent: ([\d.]+) \}/.exec(quelltext);
const adresse = /quelle: '([^']+)'/.exec(quelltext);
if (!neuester || !adresse) {
  console.error('FEHL src/lib/basiszins.ts ist nicht lesbar, das Muster passt nicht mehr.');
  process.exit(1);
}
const [, ab, wert] = neuester;

/** Beginn des laufenden Halbjahrs in deutscher Zeit, der Rechner im Deploy laeuft in UTC. */
function halbjahr() {
  const [jahr, monat] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }).split('-');
  return `01.${Number(monat) < 7 ? '01' : '07'}.${jahr}`;
}

if (process.argv.includes('--datum')) {
  const soll = halbjahr();
  const ok = ab === soll;
  console.log(`${ok ? 'ok  ' : 'FEHL'} Basiszins gilt ab ${ab}, das laufende Halbjahr beginnt am ${soll}`);
  process.exit(ok ? 0 : 1);
}

const antwort = await fetch(adresse[1], { signal: AbortSignal.timeout(20000) });
const text = (await antwort.text()).replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ');
const amtlich = /(-?\d+,\d{2}) % (\d{2}\.\d{2}\.\d{4})/.exec(text);
if (!antwort.ok || !amtlich) {
  console.error(`FEHL Tabelle der Bundesbank nicht lesbar (Status ${antwort.status}).`);
  process.exit(1);
}
const amtlicherWert = Number(amtlich[1].replace(',', '.'));
const ok = amtlicherWert === Number(wert) && amtlich[2] === ab;
console.log(`${ok ? 'ok  ' : 'FEHL'} hinterlegt ${wert} ab ${ab}, Bundesbank ${amtlicherWert} ab ${amtlich[2]}`);
process.exitCode = ok ? 0 : 1;

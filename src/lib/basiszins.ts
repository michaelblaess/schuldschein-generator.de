/**
 * Basiszinssatz nach § 247 BGB. Ändert sich zum 1. Januar und 1. Juli, neue Werte oben ergänzen.
 * Ob der Stand noch stimmt, prüft `node tools/pruefe-basiszins.mjs` (vor jedem Deploy und halbjährlich).
 */
const VERLAUF = [
  { ab: '01.01.2027', prozent: 2.02 },
  { ab: '01.07.2026', prozent: 1.52 },
  { ab: '01.01.2026', prozent: 1.27 },
  { ab: '01.07.2025', prozent: 1.27 },
  { ab: '01.01.2025', prozent: 2.27 },
];

export const BASISZINS = {
  prozent: VERLAUF[0].prozent,
  gueltigAb: VERLAUF[0].ab,
  // Verzugszins unter Privatleuten: fuenf Prozentpunkte darueber (§ 288 Abs. 1 BGB), ohne Gleitkommarest
  verzug: Math.round((VERLAUF[0].prozent + 5) * 100) / 100,
  quelle: 'https://www.bundesbank.de/de/bundesbank/organisation/agb-und-regelungen/basiszinssatz-607820',
  geprueft: '01.01.2027',
  verlauf: VERLAUF,
};

// Prueft die Content-Security-Policy aus dist/.htaccess mit einem echten Browser.
//
//   node pruefe-csp.mjs                   jede Seite laden, Verstoesse melden
//   node pruefe-csp.mjs --server 4330     nur ausliefern, fuer die anderen Smoketests:
//                                         SMOKE_URL=http://localhost:4330 npm run smoke
//
// `astro preview` liest keine .htaccess, deshalb liefert ein eigener kleiner Server dist/
// mit dem Header aus.
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync('dist/.htaccess', 'utf8'))?.[1];
if (!CSP || CSP.includes('INLINE_HASHES') || !CSP.includes("'sha256-")) {
  console.error('FEHLER keine fertige CSP in dist/.htaccess, erst npm run build');
  process.exit(1);
}
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
const server = createServer((anfrage, antwort) => {
  let datei = join('dist', normalize(decodeURIComponent(new URL(anfrage.url, 'http://x').pathname)));
  if (existsSync(datei) && statSync(datei).isDirectory()) datei = join(datei, 'index.html');
  const da = existsSync(datei);
  antwort.writeHead(da ? 200 : 404, { 'content-type': TYPEN[da ? extname(datei) : '.html'] ?? 'application/octet-stream', 'content-security-policy': CSP });
  antwort.end(readFileSync(da ? datei : 'dist/404.html'));
});
const nurServer = '--server' === process.argv[2];
await new Promise((fertig) => server.listen(nurServer ? Number(process.argv[3] ?? 4330) : 0, fertig));
const BASIS = `http://localhost:${server.address().port}`;

if (nurServer) {
  console.log(`dist/ mit CSP unter ${BASIS}`);
} else {
  const cache = `${process.env.LOCALAPPDATA}/ms-playwright`;
  const shell = readdirSync(cache).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1);
  const browser = await chromium.launch({ executablePath: `${cache}/${shell}/chrome-headless-shell-win64/chrome-headless-shell.exe` });
  let fehler = 0;
  const soll = (ok, text) => { if (!ok) fehler++; console.log(ok ? 'ok    ' : 'FEHLER', text); };
  // Fremde Dienste antworten unterschiedlich schnell, deshalb nachfragen statt feste Zeit warten
  const bis = async (bedingung) => {
    for (let i = 0; i < 60; i++) {
      if (await bedingung()) return true;
      await new Promise((f) => setTimeout(f, 250));
    }
    return false;
  };
  const seite = async (melden = true) => {
    const kontext = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    await kontext.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.log(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
    const s = await kontext.newPage();
    if (melden) {
      s.on('console', (m) => { if (m.text().startsWith('CSP ')) soll(false, `${new URL(s.url()).pathname} ${m.text()}`); });
      s.on('pageerror', (e) => soll(false, `${new URL(s.url()).pathname} Skriptfehler: ${e.message}`));
    }
    return s;
  };

  const seiten = readdirSync('dist', { recursive: true }).map((d) => `/${d.replaceAll('\\', '/')}`)
    .filter((d) => d.endsWith('.html')).map((d) => d.replace(/index\.html$/, ''));
  const offen = [...seiten];
  let geladen = 0;
  await Promise.all([
    ...Array.from({ length: 4 }, async () => {
      const s = await seite();
      for (let pfad = offen.pop(); pfad; pfad = offen.pop()) {
        const antwort = await s.goto(BASIS + pfad, { waitUntil: 'domcontentloaded' });
        if (antwort.headers()['content-security-policy'] === CSP) geladen++;
        await s.waitForTimeout(250);
      }
      await s.context().close();
    }),
    (async () => {
      // Gegenprobe: ohne sie bewiese ein Lauf ohne Meldungen nichts
      const s = await seite(false);
      await s.goto(BASIS);
      soll(await s.evaluate(() => { const k = document.createElement('script'); k.textContent = 'window.boese = 1'; document.head.append(k); return !window.boese; }), 'eingeschleustes Skript wird blockiert');
      soll(await s.evaluate(() => { const k = document.createElement('div'); k.innerHTML = '<img src="x:" onerror="window.boese = 1">'; document.body.append(k); return new Promise((f) => setTimeout(() => f(!window.boese), 500)); }), 'eingeschleuster Handler wird blockiert');
      await s.context().close();
    })(),
    (async () => {
      const s = await seite();
      await s.goto(`${BASIS}/feedback/`);
      await s.locator('form textarea').first().click();
      soll(await bis(() => s.evaluate(() => 'function' === typeof window.grecaptcha?.execute)), 'reCAPTCHA nach Klick ins Formular');
      await s.context().close();
    })(),
  ]);
  soll(geladen === seiten.length, `${geladen} von ${seiten.length} Seiten mit CSP geladen`);
  await browser.close();
  server.close();
  console.log(fehler ? `${fehler} Fehler` : 'alles in Ordnung');
  process.exit(fehler ? 1 : 0);
}

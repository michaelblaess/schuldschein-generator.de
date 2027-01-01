import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Traegt nach dem Bauen die Pruefsummen aller Skripte, die direkt im HTML stehen, in die
 * Content-Security-Policy der .htaccess ein. Ein eingeschleustes Skript steht nicht in der
 * Liste und wird vom Browser blockiert.
 */
export default function csp() {
  return {
    name: 'csp-hashes',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const ordner = fileURLToPath(dir);
        const hashes = new Set();
        for (const datei of readdirSync(ordner, { recursive: true })) {
          if (!datei.endsWith('.html')) continue;
          const html = readFileSync(ordner + datei, 'utf8');
          for (const [, attribute, inhalt] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script[^>]*>/gi)) {
            // Datenbloecke wie JSON-LD fuehrt der Browser nicht aus
            if (/\ssrc=|json/.test(attribute) || '' === inhalt) continue;
            hashes.add(`'sha256-${createHash('sha256').update(inhalt).digest('base64')}'`);
          }
        }
        const ziel = `${ordner}.htaccess`;
        const vorher = readFileSync(ziel, 'utf8');
        if (!vorher.includes("'self' INLINE_HASHES")) throw new Error('INLINE_HASHES fehlt in .htaccess');
        writeFileSync(ziel, vorher.replace("'self' INLINE_HASHES", `'self' ${[...hashes].sort().join(' ')}`));
        logger.info(`${hashes.size} Pruefsummen in die CSP eingetragen`);
      },
    },
  };
}

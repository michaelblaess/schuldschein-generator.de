import fettUrl from '../assets/schrift/NotoSans_700Bold.ttf?url';
import normalUrl from '../assets/schrift/NotoSans_400Regular.ttf?url';
import type { Schriftpaket } from './pdf';

async function hole(url: string): Promise<ArrayBuffer> {
  const antwort = await fetch(url);
  if (!antwort.ok) {
    throw new Error(`Schrift nicht geladen: ${antwort.status}`);
  }
  return antwort.arrayBuffer();
}

/**
 * Lädt Noto Sans vom eigenen Server. Wird nur gebraucht, wenn im Vertrag Zeichen stehen, die die
 * Standardschrift des PDF nicht kennt, etwa das große ẞ, polnische, türkische oder kyrillische Namen.
 */
export async function ladeSchrift(): Promise<Schriftpaket> {
  const [{ default: fontkit }, normal, fett] = await Promise.all([import('@pdf-lib/fontkit'), hole(normalUrl), hole(fettUrl)]);
  return { fontkit, normal, fett };
}

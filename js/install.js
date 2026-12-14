// App installieren: Chrome/Edge/Android liefern ein Installationsangebot (beforeinstallprompt),
// das wir aufheben und auf Knopfdruck zeigen. iPhone/iPad und Firefox können das nicht, dort gibt es eine Anleitung.

let deferred = null;
let installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const notify = () => window.dispatchEvent(new Event('hz-installchange'));

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
window.addEventListener('appinstalled', () => { installed = true; deferred = null; notify(); });
matchMedia('(display-mode: standalone)').addEventListener?.('change', (e) => { installed = e.matches; notify(); });

const ua = navigator.userAgent;
export const isIOS = () => /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 'installed' | 'prompt' (Knopf installiert direkt) | 'ios' | 'manual' */
export function installState() {
  if (installed) return 'installed';
  if (deferred) return 'prompt';
  return isIOS() ? 'ios' : 'manual';
}

/** Zeigt das Installationsfenster des Browsers. Ergebnis: 'accepted' | 'dismissed' | 'unavailable' */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const e = deferred;
  deferred = null; // das Angebot gilt nur einmal
  e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome;
}

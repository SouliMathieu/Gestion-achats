import { Capacitor, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

type SupplierLocation = { localisation?: string; adresse?: string; ville?: string; pays?: string; nom?: string };
export type MapsDestination = {url: string; exact: boolean};
const search = (query: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);

export function supplierMapsDestination(supplier: SupplierLocation): MapsDestination | null {
  const location = String(supplier.localisation ?? '').trim();
  if (location) {
    const coords = location.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;]\s*([+-]?\d+(?:\.\d+)?)$/);
    if (coords) {
      if (Math.abs(Number(coords[1])) > 90 || Math.abs(Number(coords[2])) > 180) throw new Error('Coordonnées GPS hors limites.');
      return {url:search(coords[1] + ',' + coords[2]), exact:true};
    }
    if (/^(?:[a-z][a-z\d+.-]*:|www\.|maps\.google\.|maps\.app\.goo\.gl|goo\.gl)/i.test(location)) {
      let link: URL;
      try { link = new URL(location.includes('://') ? location : 'https://' + location); }
      catch { throw new Error('Lien Google Maps invalide.'); }
      const google = /^(www\.|maps\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(link.hostname);
      const allowed = (google && (link.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(link.pathname))) ||
        link.hostname === 'maps.app.goo.gl' || (link.hostname === 'goo.gl' && link.pathname.startsWith('/maps/'));
      if (!['http:', 'https:'].includes(link.protocol) || !allowed || link.username || link.password || link.port) throw new Error('Collez un lien de partage Google Maps ou des coordonnées GPS (latitude, longitude).');
      link.protocol = 'https:';
      return {url:link.toString(), exact:true};
    }
    return {url:search([location, supplier.ville, supplier.pays].filter(Boolean).join(', ')), exact:false};
  }
  const query = [supplier.nom, supplier.adresse, supplier.ville, supplier.pays].filter(Boolean).join(', ');
  return query ? {url:search(query), exact:false} : null;
}

const nativeMaps = registerPlugin<{open(options: {url:string}): Promise<void>}>('SupplierMaps');
export async function openSupplierMaps(supplier: SupplierLocation): Promise<void> {
  const destination = supplierMapsDestination(supplier);
  if (!destination) throw new Error('Renseignez une adresse ou un lien Google Maps.');
  if (Capacitor.getPlatform() === 'android') await nativeMaps.open({url:destination.url});
  else if (Capacitor.isNativePlatform()) await Browser.open({url:destination.url});
  else window.open(destination.url, '_blank', 'noopener,noreferrer');
}

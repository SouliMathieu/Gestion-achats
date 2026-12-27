// Observers are notified only after successful native mutations.
const listeners = new Set<() => void>();

export function onNativeDataChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyNativeDataChanged(): void {
  for (const listener of listeners) {
    try { listener(); } catch { console.warn('Notification de sauvegarde ignorée.'); }
  }
}

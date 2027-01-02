/** Saves every game to the device, so they open with no connection. */
export async function saveOffline(tell?: (text: string) => void) {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  const ready = () =>
    tell?.(
      'All 20 are saved on this device, so they work without internet too.'
    )
  try {
    if (navigator.serviceWorker.controller) ready()
    await navigator.serviceWorker.register('/games/sw.js', { scope: '/games/' })
    await navigator.serviceWorker.ready
    ready()
  } catch {
    // Private windows and old browsers can't save, but the games still work online.
  }
}

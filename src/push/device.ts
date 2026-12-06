// Reminders reach the iPhone only, and iOS allows Web Push only in the app installed on the
// home screen (iOS 16.4+).

export function isIphone(): boolean {
  return /iPhone/.test(navigator.userAgent);
}

export function isStandalone(): boolean {
  const media =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return media || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function canEnablePush(): boolean {
  return isIphone() && isStandalone() && 'PushManager' in window && 'serviceWorker' in navigator;
}

/** iPhone or iPad (iPadOS says it is a Mac, but a Mac has no touch screen): where Shortcuts runs. */
export function isAppleMobile(): boolean {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

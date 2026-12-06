// The iPhone side of a focus session: the app opens the user's Shortcut with the number of
// minutes (0 to stop). The Shortcut turns the Concentration mode on or off and starts the music.
import { isAppleMobile } from '../push/device';

export function shortcutUrl(name: string, minutes: number): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${minutes}`;
}

/** Leaving the page for the Shortcuts app; an object so tests can watch it. */
export const shortcutNav = {
  open(url: string): void {
    window.location.href = url;
  },
};

/** Runs the Shortcut on an iPhone or iPad; does nothing on a computer. */
export function runShortcut(name: string, minutes: number): void {
  if (isAppleMobile()) shortcutNav.open(shortcutUrl(name, minutes));
}

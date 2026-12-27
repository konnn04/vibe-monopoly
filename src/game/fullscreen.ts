import { inDiscord } from './discord';
import { settings } from './settings';

/** Phones and tablets only. iPhones do not let web pages do this, and Discord has its own window. */
export const canFill = (): boolean => typeof document !== 'undefined' && document.fullscreenEnabled === true && !inDiscord && matchMedia('(pointer: coarse)').matches;

/** For the keyboard, on any screen that allows it. */
export function toggleFullscreen(): void {
  if (inDiscord || !document.fullscreenEnabled) return;
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => undefined);
}

/**
 * Fills the screen when a phone is turned sideways and goes back when it is upright again.
 * Browsers that refuse without a touch get asked again on the next tap. Leaving by hand is
 * respected until the phone is turned again.
 */
export function followRotation(): () => void {
  if (!canFill()) return () => undefined;
  // The window's shape would also change when the keyboard opens, so the device itself is asked.
  const sideways = () => (screen.orientation ? screen.orientation.type.startsWith('landscape') : matchMedia('(orientation: landscape)').matches);
  let wanted = sideways(), ours = false;

  const enter = async () => {
    if (!wanted || document.fullscreenElement || !settings.get().fullscreen) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      ours = true;
      wanted = false;
      if (!sideways()) leave();
    } catch {
      // Not allowed yet: the next tap tries again.
    }
  };
  const leave = () => {
    if (ours && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    ours = false;
  };
  const turned = () => {
    wanted = sideways();
    if (wanted) void enter();
    else leave();
  };
  const tapped = (e: Event) => {
    if (!(e.target as Element).closest?.('input, select, textarea')) void enter();
  };
  const off = settings.subscribe(() => {
    if (!settings.get().fullscreen) leave();
    else if (!ours) wanted = sideways();
  });
  const turn: EventTarget = screen.orientation ?? matchMedia('(orientation: landscape)');
  turn.addEventListener('change', turned);
  addEventListener('click', tapped, true);
  return () => { off(); turn.removeEventListener('change', turned); removeEventListener('click', tapped, true); };
}

import { MessageKey } from '../i18n';

/** The shortcuts shown in the guide. Buttons name their own key with `hotkey`, so these two must agree. */
export const SHORTCUTS: readonly (readonly [readonly string[], MessageKey])[] = [
  [['Space', 'Enter'], 'keyMain'],
  [['X'], 'keyOther'],
  [['1', '2', '3'], 'keyBids'],
  [['Y', 'X'], 'keyTrade'],
  [['←', '→'], 'keyPick'],
  [['A'], 'manage'],
  [['T'], 'trade'],
  [['L'], 'log'],
  [['S'], 'keySkip'],
  [['Q', 'E'], 'keyTurn'],
  [['+', '-'], 'keyZoom'],
  [['C'], 'recenter'],
  [['M'], 'keyMute'],
  [['F'], 'keyFull'],
  [['Esc'], 'menu'],
  [['?'], 'keyHelp'],
];

/**
 * The key as the shortcuts name it, or null when it is not ours: held with Ctrl, typed into a field,
 * or meant for an open list. Falls back to the place on the keyboard, for layouts and input methods
 * that do not give Latin letters.
 */
export function keyOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>, target?: { tagName?: string; type?: string } | null): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || (target?.tagName === 'INPUT' && !/^(range|checkbox|radio)$/.test(target.type ?? ''))) return null;
  if (target?.tagName === 'INPUT' && e.key.startsWith('Arrow')) return null;
  if (e.key === ' ') return 'space';
  if (e.key === '=') return '+';
  if (e.key === '_') return '-';
  if (/^[\x21-\x7e]$/.test(e.key) || /^[A-Z][a-z]\w+$/.test(e.key) && e.key !== 'Process' && e.key !== 'Unidentified' && e.key !== 'Dead') return e.key.toLowerCase();
  const place = /^(?:Key|Digit)(\w)$/.exec(e.code);
  return place ? place[1].toLowerCase() : null;
}

import { MessageKey } from '../i18n';

/** The shortcuts shown in the guide. Buttons name their own key with `hotkey`, so these two must agree. */
export const SHORTCUTS: readonly (readonly [readonly string[], MessageKey])[] = [
  [['Space'], 'keyMain'],
  [['Enter'], 'keyChat'],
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

const MARKS: Record<string, string> = { '\u0301': 's', '\u0300': 'f', '\u0309': 'r', '\u0303': 'x', '\u0323': 'j', '\u0306': 'w', '\u031b': 'w' };

/**
 * The key behind a character. Vietnamese typing tools such as UniKey replace what was typed before:
 * after "a", pressing "a" arrives as "â" and pressing "s" as "á", so the mark tells which key it was.
 */
export function keyBehind(char: string): string | null {
  if (/^[\x21-\x7e]$/.test(char)) return char === '=' ? '+' : char === '_' ? '-' : char.toLowerCase();
  if (char === ' ') return 'space';
  const [base, ...marks] = char.toLowerCase().replace('đ', 'd').normalize('NFD');
  if (!base || !/^[a-z]$/.test(base)) return null;
  // The tone was added last; a circumflex means the same letter twice.
  const tone = marks.find((m) => 'sfrxj'.includes(MARKS[m] ?? '-')) ?? marks.find((m) => MARKS[m]);
  return tone ? MARKS[tone] : base;
}

/** Whether this place takes the key for itself. */
const typing = (target?: { tagName?: string; type?: string } | null): boolean =>
  target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || (target?.tagName === 'INPUT' && !/^(range|checkbox|radio)$/.test(target.type ?? ''));

/**
 * The key from a `keypress`, for typing tools whose `keydown` does not say which key it was.
 */
export const keyTyped = (e: Pick<KeyboardEvent, 'key' | 'charCode' | 'ctrlKey' | 'metaKey' | 'altKey'>, target?: { tagName?: string; type?: string } | null): string | null =>
  e.ctrlKey || e.metaKey || e.altKey || typing(target) || e.key === 'Enter' ? null : keyBehind(e.key.length === 1 ? e.key : String.fromCharCode(e.charCode));

/**
 * The key as the shortcuts name it, or null when it is not ours: held with Ctrl, typed into a field,
 * or meant for an open list. Falls back to the place on the keyboard, for layouts and input methods
 * that do not give Latin letters.
 */
export function keyOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'> & { keyCode?: number }, target?: { tagName?: string; type?: string } | null): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (typing(target)) return null;
  if (target?.tagName === 'INPUT' && e.key.startsWith('Arrow')) return null;
  if (/^[\x20-\x7e]$/.test(e.key)) return keyBehind(e.key);
  if (/^[A-Z][a-z]\w+$/.test(e.key) && !/^(Process|Unidentified|Dead)$/.test(e.key)) return e.key.toLowerCase();
  const place = /^(?:Key|Digit)(\w)$/.exec(e.code);
  if (place) return place[1].toLowerCase();
  if (e.key.length === 1) return keyBehind(e.key);
  // The old number of a letter or digit, where nothing else is given.
  return /^[A-Z0-9]$/.test(String.fromCharCode(e.keyCode ?? 0)) ? String.fromCharCode(e.keyCode!).toLowerCase() : null;
}

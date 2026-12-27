import React, { useEffect, useRef, useState } from 'react';
import { play } from '../game/audio';
import { CHAT_MAX, online, sendChat } from '../game/online';
import { useStore } from '../game/store';
import { Icon, PlayerName, useMatch, useT } from './shared';

/** How long a new message stays on screen while the chat is closed. */
const SHOWN = 9000;

/** Messages between the people in an online match. Enter opens it, sends, and closes it. */
export function Chat({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const { view } = useMatch();
  const t = useT();
  const { chat } = useStore(online);
  const [text, setText] = useState('');
  const [refused, setRefused] = useState(false);
  const [read, setRead] = useState(chat.at(-1)?.id ?? 0);
  const [, tick] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const last = chat.at(-1);

  useEffect(() => {
    if (last && last.at && last.playerId !== view.selfId && Date.now() - last.at < 1000) void play('ui-open', 1.3, 0.6);
    // Comes back once to clear what has been on screen long enough.
    const timer = setTimeout(() => tick((n) => n + 1), SHOWN + 50);
    return () => clearTimeout(timer);
  }, [last?.id]);
  useEffect(() => {
    if (open) setRead(last?.id ?? 0);
    list.current?.scrollTo({ top: 1e6 });
  }, [open, last?.id]);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);

  const lines = open ? chat : chat.filter((l) => Date.now() - l.at < SHOWN).slice(-4);
  const unread = chat.filter((l) => l.id > read && l.playerId !== view.selfId).length;
  const send = async () => {
    const words = text.trim();
    if (!words) { onOpen(false); return; }
    if (await sendChat(words)) { setText(''); setRefused(false); onOpen(false); }
    else setRefused(true);
  };
  return (
    <div className={`chat ${open ? 'open' : ''}`}>
      {lines.length > 0 && (
        <ol ref={list} role="log" aria-label={t('chat')}>
          {lines.map((l) => <li key={l.id}><PlayerName id={l.playerId} /> {l.text}</li>)}
        </ol>
      )}
      {open ? (
        <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <input ref={field} value={text} maxLength={CHAT_MAX} placeholder={t('chatHint')} aria-label={t('chatHint')} autoComplete="off" enterKeyHint="send"
            onChange={(e) => { setText(e.target.value); setRefused(false); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.stopPropagation(); onOpen(false); }
              // Enter that only accepts a suggestion while writing Japanese, Chinese or Korean does not send.
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
            }} />
          <button type="submit" aria-label={t('chatSend')}><Icon name="arrow" /></button>
          <button type="button" aria-label={t('close')} onClick={() => onOpen(false)}><Icon name="close" /></button>
          {refused && <small role="alert">{t('chatRefused')}</small>}
        </form>
      ) : (
        <button type="button" className="chat-open" title={`${t('chat')} (Enter)`} aria-label={t('chat')} onClick={() => onOpen(true)}>
          <Icon name="chat" />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
        </button>
      )}
    </div>
  );
}

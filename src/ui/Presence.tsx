import React, { useEffect, useRef, useState } from 'react';
import { online, sayActive } from '../game/online';
import { currentActor } from '../game/session';
import { useStore } from '../game/store';
import { AFK_MS } from '../packages/game-core/pacing';
import { PlayerId } from '../packages/game-core/types';
import { Button, Icon, useMatch, useT } from './shared';

/** Seconds of warning before a bot steps in. */
const WARN = 15;
/** Signs of life are sent at most this often. */
const EVERY = 2000;
const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/** Over a player's face: lost connection (with the seconds until a bot steps in), or away. */
export function Absence({ id }: { id: PlayerId }) {
  const { view } = useMatch();
  const { dropped } = useStore(online);
  const t = useT();
  const status = view.state.players.find((p) => p.id === id)?.connectionStatus;
  const until = dropped[id];
  const counting = status === 'DISCONNECTED_GRACE' && until !== undefined;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [counting]);
  if (status !== 'DISCONNECTED_GRACE' && status !== 'BOT_TAKEOVER' && status !== 'AWAY') return null;
  const left = counting ? Math.ceil((until - Date.now()) / 1000) : 0;
  const text = t(status === 'AWAY' ? 'awayTag' : 'lostTag');
  return (
    <span className={`absence ${status === 'AWAY' ? 'away' : 'lost'}`} role="img" aria-label={text} title={text}>
      <Icon name={status === 'AWAY' ? 'moon' : 'offline'} />
      {left > 0 && <b>{left}</b>}
    </span>
  );
}

/** Online: tells the server you are still here, warns when a bot is about to move for you, and lets you take over again. */
export function Presence() {
  const { view } = useMatch();
  const t = useT();
  const { state, selfId } = view;
  const away = state.players.find((p) => p.id === selfId)?.connectionStatus === 'AWAY';
  const waiting = !away && view.idle && !view.finished && currentActor(state) === selfId;
  const [left, setLeft] = useState(99);
  const sent = useRef(0);
  useEffect(() => {
    setLeft(99);
    if (!waiting) return;
    let last = Date.now();
    const input = () => {
      last = Date.now();
      if (last - sent.current < EVERY) return;
      sent.current = last;
      sayActive();
    };
    INPUTS.forEach((e) => addEventListener(e, input, { capture: true, passive: true }));
    // The server may have missed the last moments between two signs of life.
    const timer = setInterval(() => setLeft(Math.max(1, Math.ceil((AFK_MS - EVERY - (Date.now() - last)) / 1000))), 500);
    return () => {
      INPUTS.forEach((e) => removeEventListener(e, input, { capture: true }));
      clearInterval(timer);
    };
  }, [waiting, state.eventSeq]);

  if (view.finished) return null;
  if (away) {
    return (
      <div className="away-veil" onClick={sayActive}>
        <div className="card" role="alertdialog" aria-label={t('awayTitle')}>
          <span className="away-icon"><Icon name="moon" /></span>
          <h3>{t('awayTitle')}</h3>
          <p>{t('awayBody')}</p>
          <Button look="jade" big autoFocus data-back>{t('awayBack')}</Button>
        </div>
      </div>
    );
  }
  if (!waiting || left > WARN) return null;
  return <div className="banner warn" role="alert"><Icon name="moon" />{t('awaySoon', { n: left })}</div>;
}

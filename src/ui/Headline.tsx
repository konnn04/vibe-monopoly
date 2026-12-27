import React, { useEffect, useState } from 'react';
import { settings } from '../game/settings';
import { playerColor } from '../game/colors';
import { Stage } from '../game/view';
import { getTileById } from '../packages/game-core/economy';
import { PlayerId } from '../packages/game-core/types';
import { Actor, SceneSpec } from '../character/scenes';
import { MessageKey } from '../i18n';
import { Theater } from './Theater';
import { PlayerFace, PlayerName, useMatch, useT } from './shared';

/** A sum that climbs from the old amount to the new one, after a moment to read the old one. */
export function Climb({ from, to }: { from: number; to: number }) {
  const t = useT();
  const { session } = useMatch();
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (settings.get().reduceMotion) { setShown(to); return; }
    let raf = 0, last = performance.now(), age = 0;
    const tick = (now: number) => {
      age += Math.min(250, now - last) * session.rate;
      last = now;
      const k = Math.min(1, Math.max(0, (age - 650) / 900));
      setShown(Math.round(from + (to - from) * (1 - (1 - k) ** 2)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const safety = setTimeout(() => { cancelAnimationFrame(raf); setShown(to); }, 2000);
    return () => { cancelAnimationFrame(raf); clearTimeout(safety); };
  }, [from, to]);
  return <b className={`climb ${shown === to ? 'there' : ''}`}>{t.money(shown)}</b>;
}

type Loud = Extract<Stage, { kind: 'festival' | 'set' | 'build' | 'bankrupt' }>;

/** News for the whole table: a wide band under the turn bar, so the space it is about stays in view. */
export function Headline({ stage, cast }: { stage: Loud; cast: (id: PlayerId) => Actor }) {
  const { view } = useMatch();
  const t = useT();
  const who = cast(stage.playerId);
  let spec: SceneSpec, sky = 'none', kicker: MessageKey, title: React.ReactNode, note: React.ReactNode = null;
  if (stage.kind === 'festival') {
    spec = { kind: 'festival', who };
    kicker = 'headFestival';
    title = t.text(getTileById(view.location, stage.tileId)!.name);
    note = <>{t('rentLabel')} <s>{t.money(stage.from)}</s> <Climb from={stage.from} to={stage.to} /></>;
  } else if (stage.kind === 'set') {
    const group = view.location.groups.find((g) => g.id === stage.groupId)!;
    spec = { kind: 'festival', who };
    kicker = 'headSet';
    title = <><i className="set-dot" style={{ background: group.colorHex }} />{t.text(group.name)}</>;
    note = stage.need ? t(stage.need - stage.count === 1 ? 'setAlmost' : 'setCount', { n: stage.count, max: stage.need }) : t('perkRent');
  } else if (stage.kind === 'build') {
    spec = { kind: 'build', who, level: stage.level, sold: false };
    kicker = 'headHotel';
    title = t.text(getTileById(view.location, stage.tileId)!.name);
    note = <>{t('rentLabel')} <s>{t.money(stage.from)}</s> <Climb from={stage.from} to={stage.to} /></>;
  } else {
    spec = { kind: 'bankrupt', who };
    kicker = 'headBankrupt';
    title = <PlayerName id={stage.playerId} />;
    note = t('bankruptNote');
  }
  const id = `${stage.kind}-${stage.playerId}-${view.state.stateVersion}`;
  return (
    <div className={`headline ${stage.kind}`} role="status" style={{ '--c': stage.kind === 'festival' ? '#c2185b' : stage.kind === 'bankrupt' ? '#3d4652' : playerColor(view.state, stage.playerId) } as React.CSSProperties}>
      <Theater id={id} sky={sky} spec={spec} />
      <div className="headline-text">
        <small><PlayerFace id={stage.playerId} size={26} /> <PlayerName id={stage.playerId} /> · {t(kicker)}</small>
        <strong>{title}</strong>
        <p>{note}</p>
      </div>
      {stage.kind === 'festival' && <em className="times">×{stage.multiplier}</em>}
    </div>
  );
}

/** Everybody who plays, before the first roll. A press anywhere skips it. */
export function Intro() {
  const { view, session } = useMatch();
  const t = useT();
  const { players, config } = view.state;
  return (
    <button type="button" className="intro" onClick={() => session.skipIntro()} data-primary>
      <small>{t.text(view.location.title)} · {t(config.rulesetId === 'classic' ? 'modeClassic' : 'modeFestival')}</small>
      <h2>{t('introTitle')}</h2>
      <Theater id="intro" sky="none" spec={{ kind: 'lineup', who: players.map((p) => ({ look: p.tokenId, color: playerColor(view.state, p.id) })) }} />
      <span className="intro-names">
        {players.map((p, i) => (
          <span key={p.id} style={{ '--c': playerColor(view.state, p.id), animationDelay: `${0.35 + i * 0.4}s` } as React.CSSProperties}>
            <PlayerFace id={p.id} size={34} /><b>{p.name}</b>{p.id === view.selfId ? <em>{t('you')}</em> : p.isBot && <em>{t('bot')}</em>}
          </span>
        ))}
      </span>
      <small>{t('introSkip')}</small>
    </button>
  );
}

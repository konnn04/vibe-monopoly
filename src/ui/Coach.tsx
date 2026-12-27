import React, { useEffect, useRef, useState } from 'react';
import { currentActor } from '../game/session';
import { settings } from '../game/settings';
import { useStore } from '../game/store';
import { MessageKey, Params } from '../i18n';
import { fullSets, getTileById, setsToWin } from '../packages/game-core/economy';
import { ViewModel } from '../game/view';
import { Icon, Translator, useMatch, useT } from './shared';

export interface Hint { id: string; key: MessageKey; params?: Params }

/** Advice that fits this moment, most useful first. Each id is shown once per match. */
export function hintsFor(view: ViewModel, t: Pick<Translator, 'text' | 'money'>, canBuild: (tileId: string) => boolean): Hint[] {
  const { state, location, selfId } = view;
  if (!view.idle || view.paused || view.finished || (view.stage && /^(intro|festival|set|bankrupt)$/.test(view.stage.kind))) return [];
  const me = state.players.find((p) => p.id === selfId);
  if (!me || me.isBankrupt) return [];
  const out: Hint[] = [];
  const mine = currentActor(state) === selfId;
  const d = state.pendingDecision?.playerId === selfId ? state.pendingDecision : null;
  const groups = location.groups.filter((g) => getTileById(location, g.tileIds[0])?.type === 'PROPERTY');
  const owner = (id: string) => state.properties[id]?.ownerId;
  const name = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? '';

  if (d?.type === 'SETTLE_DEBT') out.push({ id: 'debt', key: 'hintDebt' });
  if (d?.type === 'FESTIVAL_SELECT_CITY') out.push({ id: 'fest', key: 'hintFest' });
  if (d?.type === 'AIRPORT_DESTINATION') out.push({ id: 'fly', key: 'hintFly' });
  if (d?.type === 'BUY_OR_DECLINE') {
    const group = groups.find((g) => g.tileIds.includes(d.tileId));
    if (group) {
      const others = group.tileIds.filter((id) => id !== d.tileId);
      const have = others.filter((id) => owner(id) === selfId).length;
      const rival = others.length > 0 && owner(others[0]) !== selfId && others.every((id) => owner(id) && owner(id) === owner(others[0])) ? owner(others[0]) : null;
      const group_ = t.text(group.name);
      if (have === others.length) out.push({ id: `last-${group.id}`, key: 'hintBuyLast', params: { group: group_ } });
      else if (rival) out.push({ id: `block-${group.id}`, key: 'hintBlock', params: { name: name(rival), group: group_ } });
      else if (have) out.push({ id: `more-${group.id}`, key: 'hintBuyMore', params: { n: have, max: group.tileIds.length, group: group_ } });
      else out.push({ id: 'buy', key: 'hintBuy' });
    }
    if (me.money - d.price < 150) out.push({ id: 'cash', key: 'hintCash' });
  }
  if (state.phase === 'AUCTION' && mine) out.push({ id: 'bid', key: 'hintBid' });
  if (state.activeTrade || !mine || state.phase === 'AUCTION') return out;
  if (state.phase === 'PRE_ROLL') {
    if (me.inJail) out.push({ id: 'jail', key: 'hintJail' });
    out.push({ id: 'roll', key: 'hintRoll' });
  }
  if (state.phase === 'PRE_ROLL' || state.phase === 'END_TURN') {
    const ready = fullSets(state, location, selfId).length > 0 && location.tiles.find((x) => x.type === 'PROPERTY' && owner(x.id) === selfId && canBuild(x.id) && me.money >= x.buildingCost + 100);
    if (ready) out.push({ id: 'build', key: 'hintBuild', params: { tile: t.text(ready.name) } });
    for (const g of groups) {
      const missing = g.tileIds.filter((id) => owner(id) !== selfId);
      if (state.config.rulesOptions.allowTrading && g.tileIds.length > 1 && missing.length === 1 && owner(missing[0])) out.push({ id: `trade-${g.id}`, key: 'hintTrade', params: { tile: t.text(getTileById(location, missing[0])!.name), name: name(owner(missing[0])) } });
    }
    const need = setsToWin(state);
    const rival = need && state.players.find((p) => p.id !== selfId && fullSets(state, location, p.id).length === need - 1);
    if (rival) out.push({ id: `danger-${rival.id}`, key: 'hintDanger', params: { name: rival.name } });
    if (state.extraTurnGranted) out.push({ id: 'double', key: 'hintDouble' });
  }
  return out;
}

const HINT_MS = 9000, PERK_MS = 11000;

/** Short advice that appears when it is useful and leaves by itself. */
export function Coach() {
  const { view, session, panel } = useMatch();
  const t = useT();
  const { hints } = useStore(settings);
  const seen = useRef(new Set<string>());
  const [hint, setHint] = useState<Hint | null>(null);
  const now = hints && !panel ? hintsFor(view, t, (id) => session.canBuild(id).allowed) : [];
  const next = now.find((h) => !seen.current.has(h.id));
  const fits = hint !== null && now.some((h) => h.id === hint.id);

  useEffect(() => {
    if (hint && !fits) setHint(null);
    else if (!hint && next) { seen.current.add(next.id); setHint(next); }
  }, [fits, hint?.id, next?.id]);
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(null), HINT_MS);
    return () => clearTimeout(timer);
  }, [hint?.id]);
  if (!hint) return null;
  return (
    <div className="coach" key={hint.id} role="status">
      <Icon name="bulb" /><p>{t(hint.key, hint.params)}</p>
      <button type="button" aria-label={t('close')} onClick={() => setHint(null)}><Icon name="close" /></button>
      <i className="coach-time" style={{ animationDuration: `${HINT_MS}ms` }} />
    </div>
  );
}

/** What a finished colour set gives you, in the corner for a while after you finish one. */
export function Perks() {
  const { view } = useMatch();
  const t = useT();
  const [set, setSet] = useState<{ groupId: string; count: number; need: number } | null>(null);
  const { stage } = view;
  useEffect(() => { if (stage?.kind === 'set' && stage.playerId === view.selfId) setSet(stage); }, [stage]);
  const showing = set !== null && stage?.kind !== 'set';
  useEffect(() => {
    if (!showing) return;
    const timer = setTimeout(() => setSet(null), PERK_MS);
    return () => clearTimeout(timer);
  }, [showing, set]);
  if (!showing || view.finished) return null;
  const group = view.location.groups.find((g) => g.id === set.groupId)!;
  return (
    <div className="perks" role="status" style={{ '--c': group.colorHex } as React.CSSProperties}>
      <h4>{t('perkTitle', { group: t.text(group.name) })}</h4>
      <button type="button" aria-label={t('close')} onClick={() => setSet(null)}><Icon name="close" /></button>
      <ul>
        <li>{t('perkRent')}</li>
        <li>{t(set.need ? 'perkBuildAny' : 'perkBuild')}</li>
        {set.need > 0 && <li><b>{t('perkWin', { n: set.count, max: set.need })}</b></li>}
      </ul>
      <i className="coach-time" style={{ animationDuration: `${PERK_MS}ms` }} />
    </div>
  );
}

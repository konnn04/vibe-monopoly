import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { setMusic } from '../game/audio';
import { holidayMusic, useHoliday } from '../game/events';
import { playerColor } from '../game/colors';
import { online } from '../game/online';
import { currentActor, GameSession } from '../game/session';
import { toggleFullscreen } from '../game/fullscreen';
import { settings, toggleSound } from '../game/settings';
import { useStore } from '../game/store';
import { calculateRent, getTileById, isOwnableTile } from '../packages/game-core/economy';
import { PlayerId, TileId } from '../packages/game-core/types';
import { prepare } from '../character/Character';
import { BoardScene, Insets } from '../three/BoardScene';
import { BoardView } from './BoardView';
import { Chat } from './Chat';
import { Coach, Perks } from './Coach';
import { keyOf, keyTyped } from './keys';
import { LogPanel, MenuPanel, PlayerPanel, Results, TilePanel, TradePanel } from './Panels';
import { Absence, Presence } from './Presence';
import { StageLayer, TileChip, useUpgrade } from './Stage';
import { Button, Icon, MatchContext, PanelName, PlayerFace, PlayerName, Say, useAuto, useCountdown, useMatch, useT } from './shared';

/** Seats run clockwise around the table: left column and right column, top to bottom. */
const SEATING: Record<number, [number[], number[]]> = {
  2: [[0], [1]], 3: [[0], [1, 2]], 4: [[0, 3], [1, 2]], 5: [[1, 0, 4], [2, 3]],
  6: [[1, 0, 5], [2, 3, 4]], 7: [[1, 0, 6], [2, 3, 4, 5]], 8: [[1, 0, 7, 6], [2, 3, 4, 5]],
};

/** Rolls the number towards its new value, so a change is noticed. */
function CountUp({ value }: { value: number }) {
  const t = useT();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(), a = from.current;
    if (a === value) return;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 700);
      from.current = Math.round(a + (value - a) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Hidden tabs do not run animation frames.
    const safety = setTimeout(() => { from.current = value; setShown(value); }, 900);
    return () => { cancelAnimationFrame(raf); clearTimeout(safety); };
  }, [value]);
  return <>{t.money(shown)}</>;
}

function Plate({ id }: { id: PlayerId }) {
  const { view, session, open } = useMatch();
  const t = useT();
  const { state, location } = view;
  const p = state.players.find((x) => x.id === id)!;
  const active = currentActor(state) === id && !view.finished;
  const [floats, setFloats] = useState<{ key: number; amount: number }[]>([]);
  useEffect(() => session.onFx((fx) => {
    if (fx.type !== 'money' || (fx.from !== id && fx.to !== id)) return;
    const key = Math.random();
    setFloats((f) => [...f.slice(-2), { key, amount: fx.to === id ? fx.amount : -fx.amount }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.key !== key)), 1700);
  }), [session, id]);
  const groups = location.groups.map((g) => ({ g, n: g.tileIds.filter((x) => state.properties[x]?.ownerId === id).length, all: g.tileIds.filter((x) => state.properties[x]).length })).filter((x) => x.n);
  return (
    <button type="button" data-plate={id} className={`plate ${active ? 'active' : ''} ${p.isBankrupt ? 'gone' : ''}`} style={{ '--c': playerColor(state, id) } as React.CSSProperties} onClick={() => open({ kind: 'player', playerId: id })}>
      <span className="plate-face"><PlayerFace id={id} size={46} />{!p.isBankrupt && <Absence id={id} />}</span>
      <span className="plate-text">
        <span className="plate-name">{p.name}{id === view.selfId && <em>{t('you')}</em>}{p.isBot && <em className="bot">{t('bot')}</em>}</span>
        <strong>{p.isBankrupt ? t('bankruptTag') : <CountUp value={p.money} />}</strong>
        <span className="plate-groups">{groups.map(({ g, n, all }) => <i key={g.id} className={n === all ? 'full' : ''} style={{ background: g.colorHex }}>{n}</i>)}</span>
      </span>
      {p.inJail && <span className="badge">{p.jailTurnsRemaining}</span>}
      {floats.map((f) => <span key={f.key} className={`float ${f.amount > 0 ? 'plus' : 'minus'}`}>{f.amount > 0 ? '+' : '−'}{t.money(Math.abs(f.amount))}</span>)}
    </button>
  );
}

function TurnBar() {
  const { view, open } = useMatch();
  const t = useT();
  const { state, narration, step } = view;
  const actor = narration.actorId ?? state.activePlayerId;
  const steps = [t('stepRoll'), t('stepMove'), t('stepAct'), t('stepEnd')];
  return (
    <div className="turnbar" style={{ '--c': playerColor(state, actor) } as React.CSSProperties}>
      <button type="button" className="tb-btn" aria-label={t('log')} title={t('log')} onClick={() => open({ kind: 'log' })}><Icon name="list" /></button>
      <PlayerFace id={actor} size={46} />
      <div className="tb-main">
        <p role="status" aria-live="polite" key={view.log.length + narration.key}><Say text={narration} /></p>
        <ol className="steps">{steps.map((s, i) => <li key={i} className={i === step ? 'on' : i < step ? 'done' : ''}>{s}</li>)}</ol>
      </div>
      <span className="round">{t('round', { n: state.turnNumber, max: state.config.rulesOptions.turnLimit })}</span>
      <button type="button" className="tb-btn" aria-label={t('menu')} title={t('menu')} onClick={() => open({ kind: 'menu' })}><Icon name={view.mode === 'offline' ? 'pause' : 'gear'} /></button>
    </div>
  );
}

/** Ends the turn by itself after a visible countdown, unless the player is looking at something. */
function EndTurn({ onEnd }: { onEnd: () => void }) {
  const { view } = useMatch();
  const t = useT();
  const upgrade = useUpgrade();
  const auto = useAuto() && !upgrade;
  const total = view.state.extraTurnGranted ? 1.6 : 4;
  const left = useCountdown(total, auto, onEnd, view.state.stateVersion);
  const again = view.state.extraTurnGranted;
  return (
    <div className="end">
      <Button look={again ? 'red' : 'gold'} big data-primary disabled={view.busy} onClick={onEnd}>
        {auto && <span className="fuse" style={{ transform: `scaleX(${Math.max(0, left / total)})` }} />}
        <span>{t(again ? 'rollAgain' : 'endTurn')}</span>
      </Button>
      {auto && !again && <small>{t('autoEnd', { n: Math.max(1, Math.ceil(left)) })}</small>}
    </div>
  );
}

function PickBar() {
  const { view, session, picked, pick } = useMatch();
  const t = useT();
  const d = view.state.pendingDecision;
  if (d?.type !== 'AIRPORT_DESTINATION' && d?.type !== 'FESTIVAL_SELECT_CITY') return null;
  const fly = d.type === 'AIRPORT_DESTINATION';
  const tile = picked ? getTileById(view.location, picked) : undefined;
  const prop = tile && view.state.properties[tile.id];
  return (
    <div className="pickbar">
      <h3>{t(fly ? 'flyTitle' : 'festTitle')}</h3>
      {tile ? (
        <p>
          <b>{t.text(tile.name)}</b>{' '}
          {isOwnableTile(tile) && (prop?.ownerId
            ? <>({t('owner')}: <PlayerName id={prop.ownerId} />, {t('rentLabel')}: <b className="cash">{t.money(calculateRent(view.state, view.location, tile, 7))}</b>)</>
            : <>({t('unowned')}, {t('price')}: <b className="cash">{t.money(tile.price)}</b>)</>)}
        </p>
      ) : <p>{fly ? t('flyBody', { amount: t.money(d.fee) }) : t('festBody')}</p>}
      {!fly && <div className="chips">{d.eligibleTileIds.map((id) => <TileChip key={id} tileId={id} on={id === picked} onClick={() => pick(id)} />)}</div>}
      <div className="row">
        {fly && <Button hotkey="X" disabled={view.busy} onClick={() => session.act({ type: 'END_TURN' })}>{t('stay')}</Button>}
        <Button look="jade" big data-primary disabled={!tile || view.busy} onClick={() => session.act({ type: fly ? 'SELECT_AIRPORT_DESTINATION' : 'SELECT_FESTIVAL_CITY', tileId: tile!.id })}>
          {tile ? t(fly ? 'flyGo' : 'festGo', { tile: t.text(tile.name) }) : t('confirm')}
        </Button>
      </div>
    </div>
  );
}

function DebtBar() {
  const { view, session, open } = useMatch();
  const t = useT();
  const [sure, setSure] = useState(false);
  const d = view.state.pendingDecision;
  if (d?.type !== 'SETTLE_DEBT') return null;
  const me = view.state.players.find((p) => p.id === view.selfId)!;
  const name = view.state.players.find((p) => p.id === d.creditor)?.name ?? t('bank');
  const can = me.money >= d.amountOwed;
  return (
    <div className="pickbar debt">
      <h3>{t('debtTitle')}</h3>
      <p>{sure ? t('giveUpSure') : t('debtBody', { amount: t.money(d.amountOwed), name })}</p>
      <div className="meter"><i style={{ width: `${Math.min(100, (me.money / d.amountOwed) * 100)}%` }} /><span>{t('debtHave', { cash: t.money(me.money), amount: t.money(d.amountOwed) })}</span></div>
      <div className="row wrap">
        {sure
          ? <><Button onClick={() => setSure(false)}>{t('cancel')}</Button><Button look="red" onClick={() => session.act({ type: 'DECLARE_BANKRUPTCY' })}>{t('giveUp')}</Button></>
          : <>
            {!can && <Button look="ghost" onClick={() => setSure(true)}>{t('giveUp')}</Button>}
            <Button hotkey="A" look={can ? 'plain' : 'gold'} onClick={() => open({ kind: 'player', playerId: view.selfId })}>{t('manage')}</Button>
            <Button look="jade" big={can} data-primary disabled={!can || view.busy} onClick={() => session.act({ type: 'PAY_DEBT' })}>{t('payNow', { amount: t.money(d.amountOwed) })}</Button>
          </>}
      </div>
    </div>
  );
}

function Dock({ onEnd }: { onEnd: () => void }) {
  const { view, session, open, panel } = useMatch();
  const t = useT();
  const upgrade = useUpgrade();
  const { state, idle, selfId } = view;
  const mine = idle && currentActor(state) === selfId && !view.finished;
  const me = state.players.find((p) => p.id === selfId);
  const legal = session.legal();
  if (mine && state.phase === 'DEBT') return <DebtBar />;
  if (mine && state.phase === 'DECISION' && /AIRPORT|FESTIVAL/.test(state.pendingDecision?.type ?? '')) return <PickBar />;
  const canRoll = legal.includes('ROLL_DICE') && !state.activeTrade;
  // The upgrade card has its own button for ending the turn.
  const canEnd = mine && state.phase === 'END_TURN' && !(upgrade && !panel);
  return (
    <div className="dock">
      <Button hotkey="A" look="ghost" className="side" onClick={() => open({ kind: 'player', playerId: selfId })} disabled={!me || me.isBankrupt}><Icon name="home" /><span>{t('manage')}</span></Button>
      {canRoll ? (
        <Button look="red" big className="roll" data-primary disabled={view.busy} onClick={() => session.act({ type: 'ROLL_DICE' })}><span className="pip" aria-hidden="true" />{t('roll')}</Button>
      ) : canEnd ? (
        <EndTurn onEnd={onEnd} />
      ) : !mine && !view.finished && view.mode === 'offline' ? (
        <Button hotkey="S" look="plain" className={`skip ${view.skipping ? 'on' : ''}`} onClick={() => session.skip()}><Icon name="fast" />{t('skipHint')}</Button>
      ) : <span className="dock-gap" />}
      <Button hotkey="T" look="ghost" className="side" onClick={() => open({ kind: 'trade' })} disabled={!legal.includes('PROPOSE_TRADE')}><Icon name="swap" /><span>{t('trade')}</span></Button>
    </div>
  );
}

/** Coins that travel from the payer's plate to the receiver's. */
function Coins({ session }: { session: GameSession }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => session.onFx((fx) => {
    const box = layer.current;
    if (!box || document.hidden || settings.get().reduceMotion) return;
    if (fx.type === 'confetti') {
      for (let i = 0; i < 70; i++) {
        const el = document.createElement('i');
        el.className = 'paper';
        el.style.cssText = `left:${Math.random() * 100}%;background:${['#e23e3e', '#f6b52e', '#1f9d5b', '#2673dd', '#e0479e'][i % 5]};animation-delay:${Math.random() * 1.6}s;animation-duration:${2.6 + Math.random() * 2}s`;
        box.append(el);
        setTimeout(() => el.remove(), 7000);
      }
      return;
    }
    const at = (id: string) => {
      const r = id === 'BANK' ? null : document.querySelector(`[data-plate="${id}"] .face`)?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight * 0.46 };
    };
    const a = at(fx.from), b = at(fx.to);
    const n = Math.min(9, 3 + Math.floor(fx.amount / 60));
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.className = 'coin';
      box.append(el);
      const mx = (a.x + b.x) / 2 + (Math.random() - 0.5) * 120, my = Math.min(a.y, b.y) - 40 - Math.random() * 70;
      el.animate(
        [
          { transform: `translate(${a.x}px,${a.y}px) scale(.4)`, opacity: 0 },
          { transform: `translate(${a.x + (Math.random() - 0.5) * 30}px,${a.y}px) scale(1)`, opacity: 1, offset: 0.12 },
          { transform: `translate(${mx}px,${my}px) scale(1.1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${b.x}px,${b.y}px) scale(.5)`, opacity: 0.9 },
        ],
        { duration: 760, delay: i * 55, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'backwards' }
      ).onfinish = () => el.remove();
    }
  }), [session]);
  return <div className="fx" ref={layer} aria-hidden="true" />;
}

function useInsets(count: number): [Insets, boolean] {
  const calc = (): [Insets, boolean] => {
    const w = innerWidth, h = innerHeight;
    const strip = w < 860 && h > w * 0.8;
    if (strip) return [{ top: 104 + Math.ceil(count / 4) * 62, right: 0, bottom: 116, left: 0 }, true];
    const side = w < 1100 ? 150 : 206;
    // A phone on its side: with few players the buttons fit between the plates on the right.
    if (h <= 500 && w >= 560 && count <= 4) return [{ top: 50, right: side, bottom: 4, left: side }, false];
    return [{ top: h < 560 ? 62 : 84, right: side, bottom: h < 560 ? 60 : 92, left: side }, false];
  };
  const [v, set] = useState(calc);
  useLayoutEffect(() => {
    const on = () => set(calc());
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, [count]);
  return v;
}

export function Game({ session, avatar, onQuit, onRestart }: { session: GameSession; avatar: (id: PlayerId) => string | undefined; onQuit: () => void; onRestart?: () => void }) {
  const view = useStore(session.view);
  const t = useT();
  const { connected } = useStore(online);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [picked, setPicked] = useState<TileId | null>(null);
  const [ready, setReady] = useState(false);
  const [chatting, setChatting] = useState(false);
  const [moved, setMoved] = useState(false);
  const [showResults, setShowResults] = useState(true);
  const board = useRef<BoardScene | null>(null);
  const { state, location } = view;
  const [insets, strip] = useInsets(state.players.length);

  const open = useCallback((next: PanelName | null) => {
    setPanel(next);
    session.setPaused(next?.kind === 'menu');
  }, [session]);

  // The figures on event cards are more detailed than those on the board: have them ready beforehand.
  const looks = state.players.map((p) => p.tokenId).join();
  useEffect(() => { void prepare(looks.split(',')); }, [looks]);

  const holiday = useHoliday(view.state.config.locationPackId);
  useEffect(() => { setMusic(holidayMusic(holiday) ?? 'bgm-game'); }, [holiday]);

  // Tiles the player may choose right now (festival or flight).
  const d = view.idle && !view.paused && state.pendingDecision?.playerId === view.selfId ? state.pendingDecision : null;
  const choices = useMemo(() => {
    const ids = d?.type === 'AIRPORT_DESTINATION' ? d.destinationTileIds : d?.type === 'FESTIVAL_SELECT_CITY' ? d.eligibleTileIds : null;
    return ids && location.tiles.filter((x) => ids.includes(x.id)).map((x) => x.index);
  }, [d, location]);
  useEffect(() => setPicked(null), [choices === null, state.stateVersion]);
  useEffect(() => {
    board.current?.setChoices(choices, picked ? (getTileById(location, picked)?.index ?? null) : panel?.kind === 'tile' ? (getTileById(location, panel.tileId)?.index ?? null) : null);
    if (choices) board.current?.focus(null);
  }, [choices, picked, panel, ready]);

  // What the keyboard handler sees, without listening anew on every change.
  const live = useRef({ panel, choices, picked });
  live.current = { panel, choices, picked };

  const click = useRef<(i: number) => void>(() => undefined);
  click.current = (index) => {
    const tile = location.tiles[index];
    if (choices) {
      if (choices.includes(index)) setPicked(tile.id);
      return;
    }
    open({ kind: 'tile', tileId: tile.id });
  };

  const endTurn = useCallback(() => {
    if (session.view.get().state.extraTurnGranted) void session.rollAgain();
    else void session.act({ type: 'END_TURN' });
  }, [session]);

  useEffect(() => {
    let known = true;
    const last = { k: '', at: 0 };
    // Buttons that take the focus by themselves must not swallow Enter; one reached with Tab keeps it.
    let tabbed: Element | null = null;
    const chats = session.view.get().mode === 'online';
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Tab') setTimeout(() => (tabbed = document.activeElement));
      const k = keyOf(e, e.target as HTMLElement);
      known = k !== null;
      press(e, k);
    };
    const typed = (e: KeyboardEvent) => { if (!known) press(e, keyTyped(e, e.target as HTMLElement)); };
    const press = (e: KeyboardEvent, k: string | null) => {
      if (!k || e.defaultPrevented || document.querySelector('.select-list')) return;
      const back = document.querySelector<HTMLButtonElement>('[data-back]');
      if (back) { if (k === 'space' || k === 'enter') { e.preventDefault(); back.click(); } return; }
      const now = live.current;
      const camera = { q: [-0.16, 1], e: [0.16, 1], '+': [0, 1.15], '-': [0, 1 / 1.15] }[k];
      if (camera && !now.panel) { board.current?.nudge(camera[0], camera[1]); return; }
      // Typing tools send keys again and may mark a first press as held, so the time decides too.
      const held = e.repeat && last.k === k && e.timeStamp - last.at < 800;
      Object.assign(last, { k, at: e.timeStamp });
      if (held) return;

      if (k === 'm') { toggleSound(); return; }
      if (k === 'f') { toggleFullscreen(); return; }
      // The same key closes what it opened.
      const opens: PanelName['kind'] | undefined = ({ a: 'player', t: 'trade', l: 'log', '?': 'menu' } as const)[k];
      if (now.panel) { if (opens === now.panel.kind) open(null); return; }
      if (k === 'enter' && chats && !(tabbed instanceof HTMLButtonElement && tabbed === document.activeElement)) {
        e.preventDefault();
        setChatting(true);
        return;
      }
      if (view.finished) return;
      if (k === 'escape') { open({ kind: 'menu' }); return; }
      if (k === '?') { open({ kind: 'menu', tab: 'howTo' }); return; }
      if (k === 'l') { open({ kind: 'log' }); return; }
      if (k === 'c') { board.current?.recenter(); return; }
      if ((k === 'arrowleft' || k === 'arrowright') && now.choices?.length) {
        e.preventDefault();
        const list = now.choices, at = list.findIndex((i) => location.tiles[i].id === now.picked);
        const next = k === 'arrowright' ? at + 1 : (at < 0 ? 0 : at) - 1;
        setPicked(location.tiles[list[(next + list.length) % list.length]].id);
        return;
      }
      let button: HTMLButtonElement | null | undefined;
      if (k === 'space' || k === 'enter') {
        const el = document.activeElement;
        // A button reached with Tab keeps its own Space and Enter. One that was only clicked does not.
        if (el instanceof HTMLButtonElement && !el.disabled && el.offsetParent) {
          if (el.matches(':focus-visible')) return;
          el.blur();
        }
        button = document.querySelector<HTMLButtonElement>('[data-primary]:not(:disabled)');
      } else button = [...document.querySelectorAll<HTMLButtonElement>('[data-key]:not(:disabled)')].find((b) => b.dataset.key === k && b.offsetParent);
      if (button) { e.preventDefault(); button.click(); }
    };
    addEventListener('keydown', down);
    addEventListener('keypress', typed);
    return () => { removeEventListener('keydown', down); removeEventListener('keypress', typed); };
  }, [open, location, session, view.finished]);

  const sideOf = useCallback((index: number) => ((board.current?.screenOf(index)?.x ?? 0) > innerWidth / 2 ? 'right' as const : 'left' as const), []);

  // The bottom panels are taller than the dock: lift the board above them.
  const lifted = view.idle && !view.paused && d !== null && /AIRPORT|FESTIVAL|DEBT/.test(d.type);

  const seats = SEATING[state.players.length] ?? SEATING[8];
  const ids = state.players.map((p) => p.id);
  const plates = (list: number[]) => list.map((i) => <Plate key={ids[i]} id={ids[i]} />);

  return (
    <MatchContext.Provider value={{ session, view, avatar, panel, open, picked, pick: setPicked, sideOf }}>
      <div className={`game ${strip ? 'strip' : ''} ${state.players.length <= 4 ? 'few' : ''} many-${Math.max(...seats.map((s) => s.length))}`}>
        <BoardView location={location} state={state} insets={lifted ? { ...insets, bottom: insets.bottom + (strip ? 90 : insets.bottom < 20 ? 64 : 100) } : insets} onUserCamera={setMoved}
          onReady={(b) => { board.current = b; b.onTile = (i) => click.current(i); session.attachBoard(b); setReady(true); if (import.meta.env.DEV) Object.assign(window, { __session: session }); void session.start(); }}
          onGone={() => { session.attachBoard(null); board.current = null; }} />
        <TurnBar />
        {strip
          ? <div className="plates-strip">{plates(ids.map((_, i) => i))}</div>
          : <><div className="plates left">{plates(seats[0])}</div><div className="plates right">{plates(seats[1])}</div></>}
        {ready && <StageLayer onEndTurn={endTurn} />}
        {ready && view.stage?.kind !== 'intro' && <Dock onEnd={endTurn} />}
        {ready && <Coach />}
        {ready && <Perks />}
        {moved && <button type="button" className="recenter" onClick={() => board.current?.recenter()}><Icon name="target" />{t('recenter')}</button>}
        <Coins session={session} />
        {!ready && <div className="loading"><span className="die" />{t('loading')}</div>}
        {view.mode === 'online' && !connected && <div className="banner"><Icon name="offline" />{t('offlineNow')}</div>}
        {view.mode === 'online' && connected && <Presence />}
        {ready && view.mode === 'online' && <Chat open={chatting} onOpen={setChatting} />}
        {panel?.kind === 'tile' && <TilePanel key={panel.tileId} tileId={panel.tileId} />}
        {panel?.kind === 'player' && <PlayerPanel key={panel.playerId} playerId={panel.playerId} />}
        {panel?.kind === 'trade' && <TradePanel playerId={panel.playerId} />}
        {panel?.kind === 'log' && <LogPanel />}
        {panel?.kind === 'menu' && <MenuPanel onQuit={onQuit} onRestart={onRestart} />}
        {view.finished && showResults && !panel && <Results onQuit={onQuit} onAgain={onRestart} onHide={() => setShowResults(false)} />}
        {view.finished && !showResults && <div className="dock"><Button look="red" big onClick={() => setShowResults(true)}>{t('close')}</Button></div>}
      </div>
    </MatchContext.Provider>
  );
}

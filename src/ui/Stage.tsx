import React, { useRef, useState } from 'react';
import { imageUrl } from '../game/assets';
import { playerColor } from '../game/colors';
import { currentActor } from '../game/session';
import { calculateRent, getTileById } from '../packages/game-core/economy';
import { CardDefinition, OwnableTileDefinition, PlayerId, TileId, TradeProposal } from '../packages/game-core/types';
import { Actor as Cast, SceneSpec } from '../character/scenes';
import { Theater } from './Theater';
import { Button, Icon, PlayerFace, PlayerName, Say, useMatch, useT } from './shared';

export function useTile(id: TileId): OwnableTileDefinition {
  return getTileById(useMatch().view.location, id) as OwnableTileDefinition;
}

export const TileImage = ({ visualKey }: { visualKey: string }) => <img className="tile-img" src={imageUrl(`tiles/${visualKey}`)} alt="" draggable={false} />;

/** Title deed with the full rent table. The current rent row is marked. */
export function Deed({ tileId, compact }: { tileId: TileId; compact?: boolean }) {
  const { view } = useMatch();
  const t = useT();
  const tile = useTile(tileId);
  const prop = view.state.properties[tileId];
  const group = view.location.groups.find((g) => g.id === tile.groupId);
  const rows: [string, string][] =
    tile.type === 'PROPERTY'
      ? tile.rent.map((r, i) => [i === 0 ? t('rentBase') : i === 5 ? t('rentHotel') : t('rentHouse', { n: i }), t.money(r)])
      : tile.type === 'TRANSPORT'
        ? tile.rentByCount.map((r, i) => [t('rentOwned', { n: i + 1 }), t.money(r)])
        : tile.diceMultipliers.map((m, i) => [t('rentOwned', { n: i + 1 }), t('rentDice', { n: m })]);
  const now = tile.type === 'PROPERTY' ? (prop.hasHotel ? 5 : prop.houses) : -1;
  return (
    <div className={`deed ${compact ? 'compact' : ''}`}>
      <div className="deed-head" style={{ background: group?.colorHex ?? '#5a6b7a' }}>
        <small>{group ? t.text(group.name) : ''}</small>
        <h3>{t.text(tile.name)}</h3>
      </div>
      <TileImage visualKey={tile.visualKey} />
      {!compact && (
        <table>
          <tbody>
            {rows.map(([a, b], i) => (
              <tr key={i} className={prop.ownerId && i === now ? 'now' : ''}><td>{a}</td><td>{b}</td></tr>
            ))}
            {tile.type === 'PROPERTY' && <tr className="line"><td>{t('buildCost')}</td><td>{t.money(tile.buildingCost)}</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Actor({ id, thinking }: { id: PlayerId; thinking?: boolean }) {
  return (
    <div className="actor">
      <PlayerFace id={id} size={34} />
      <PlayerName id={id} />
      {thinking && <span className="dots" aria-hidden="true"><i /><i /><i /></span>}
    </div>
  );
}

/** Card with a short 3D scene on top and one line about it below. */
function Show({ spec, id, sky, children, tone = '' }: { spec: SceneSpec; id: string; sky: string; children: React.ReactNode; tone?: string }) {
  return <div className={`card show ${tone}`}><Theater spec={spec} id={id} sky={sky} /><div className="show-text">{children}</div></div>;
}

function BuyStage({ tileId, playerId, price }: { tileId: TileId; playerId: PlayerId; price: number }) {
  const { view, session } = useMatch();
  const t = useT();
  const tile = useTile(tileId);
  const me = playerId === view.selfId;
  const money = view.state.players.find((p) => p.id === playerId)!.money;
  const group = view.location.groups.find((g) => g.id === tile.groupId);
  const completes = tile.type === 'PROPERTY' && group?.tileIds.every((id) => id === tileId || view.state.properties[id]?.ownerId === playerId);
  const auction = view.state.config.rulesOptions.auctionOnDecline;
  return (
    <div className="card buy">
      <Actor id={playerId} thinking={!me} />
      <Deed tileId={tileId} />
      {completes && <p className="tip good">{t('completesGroup', { group: t.text(group!.name) })}</p>}
      {me ? (
        <>
          <p className={`tip ${money < price ? 'bad' : ''}`}>{money < price ? t('cannotAfford', { amount: t.money(price - money) }) : t('cashAfter', { amount: t.money(money - price) })}</p>
          <div className="row">
            <Button onClick={() => session.act({ type: 'DECLINE_PROPERTY', tileId })} disabled={view.busy}>{t(auction ? 'skipToAuction' : 'skipBuy')}</Button>
            <Button look="jade" big autoFocus data-primary disabled={money < price || view.busy} onClick={() => session.act({ type: 'BUY_PROPERTY', tileId })}>{t('buy', { amount: t.money(price) })}</Button>
          </div>
        </>
      ) : (
        <p className="tip">{t('price')}: <b className="cash">{t.money(price)}</b></p>
      )}
    </div>
  );
}

function CardStage({ card, playerId, ask }: { card: CardDefinition; playerId: PlayerId; ask: boolean }) {
  const { session, view } = useMatch();
  const t = useT();
  const good = !['PAY_BANK', 'GO_TO_JAIL', 'REPAIR_BUILDINGS'].includes(card.effect.type);
  const deck = view.location.tiles.find((x) => x.type === 'CARD' && x.deckId === card.deckId);
  return (
    <div className={`card luck ${card.deckId}`}>
      <Theater id={card.id} sky={good ? 'gold' : 'dusk'} spec={{ kind: 'card', art: `cards/${card.artKey}`, mood: good ? 'good' : 'bad', who: { look: view.state.players.find((p) => p.id === playerId)!.tokenId, color: playerColor(view.state, playerId) } }} />
      <div className="luck-inner">
        <PlayerName id={playerId} />
        <small>{deck ? t.text(deck.name) : ''}</small>
        <h3>{t.text(card.title)}</h3>
        <p>{t.text(card.body)}</p>
      </div>
      {ask && <Button look="gold" big autoFocus data-primary disabled={view.busy} onClick={() => session.act({ type: 'ACKNOWLEDGE_CARD' })}>{t('cardOk')}</Button>}
    </div>
  );
}

function AuctionStage() {
  const { view, session } = useMatch();
  const t = useT();
  const a = view.state.activeAuction!;
  const tile = useTile(a.tileId);
  const me = view.state.players.find((p) => p.id === view.selfId);
  const mine = view.idle && a.activeBidderId === view.selfId;
  const min = a.highestBidderId ? a.currentBid + a.minIncrement : a.currentBid;
  const bids = [min, min + 50, min + 100].filter((n) => n <= (me?.money ?? 0));
  return (
    <div className="card auction">
      <small>{t('auctionTitle')}</small>
      <div className="pay-tile"><TileImage visualKey={tile.visualKey} /><div><b>{t.text(tile.name)}</b><br />{t('price')}: {t.money(tile.price)}</div></div>
      <div className="bid" key={a.currentBid}>
        <small>{a.highestBidderId ? t('currentBid') : t('noBid')}</small>
        <strong className="amount">{t.money(a.currentBid)}</strong>
      </div>
      <ul className="bidders">
        {a.eligiblePlayerIds.map((id) => {
          const out = a.passedPlayerIds.includes(id);
          return (
            <li key={id} className={`${out ? 'out' : ''} ${id === a.highestBidderId ? 'lead' : ''} ${view.idle && id === a.activeBidderId ? 'turn' : ''}`}>
              <PlayerFace id={id} size={38} />
              <span>{out ? t('outBid') : id === a.highestBidderId ? t('leading') : view.state.players.find((p) => p.id === id)?.name}</span>
            </li>
          );
        })}
      </ul>
      {mine && (
        <div className="stack">
          <div className="bids">{bids.map((n, i) => (
            <Button key={n} look="gold" autoFocus={i === 0} data-primary={i === 0 || undefined} disabled={view.busy} onClick={() => session.act({ type: 'PLACE_BID', amount: n })}>{i === 0 ? t('bidAmount', { amount: t.money(n) }) : t.money(n)}</Button>
          ))}</div>
          <Button disabled={view.busy} onClick={() => session.act({ type: 'PASS_AUCTION' })}>{t('passBid')}</Button>
        </div>
      )}
    </div>
  );
}

export function TradeSide({ ids, cash, title }: { ids: readonly TileId[]; cash: number; title: string }) {
  const t = useT();
  return (
    <div className="trade-side">
      <small>{title}</small>
      {cash > 0 && <b className="cash">{t.money(cash)}</b>}
      {ids.map((id) => <TileChip key={id} tileId={id} />)}
      {!cash && !ids.length && <i>{t('nothing')}</i>}
    </div>
  );
}

export function TileChip({ tileId, on, onClick }: { tileId: TileId; on?: boolean; onClick?: () => void }) {
  const { view } = useMatch();
  const t = useT();
  const tile = useTile(tileId);
  const color = view.location.groups.find((g) => g.id === tile.groupId)?.colorHex ?? '#5a6b7a';
  const inner = <><i style={{ background: color }} />{t.text(tile.name)}</>;
  return onClick
    ? <button type="button" aria-pressed={on} className={`chip ${on ? 'on' : ''}`} onClick={onClick}>{inner}</button>
    : <span className="chip">{inner}</span>;
}

function TradeStage({ trade }: { trade: TradeProposal }) {
  const { view, session } = useMatch();
  const t = useT();
  const mine = view.idle && trade.toPlayerId === view.selfId;
  const nameOf = (id: PlayerId) => view.state.players.find((p) => p.id === id)?.name ?? '';
  return (
    <div className="card trade-card">
      <small>{t('trade')}</small>
      <h3>{t('offerFrom', { name: nameOf(trade.fromPlayerId) })}</h3>
      <div className="trade-two">
        <TradeSide title={trade.toPlayerId === view.selfId ? t('theyGive') : nameOf(trade.fromPlayerId)} ids={trade.offerTileIds} cash={trade.offerCash} />
        <Icon name="swap" />
        <TradeSide title={trade.toPlayerId === view.selfId ? t('theyGet') : nameOf(trade.toPlayerId)} ids={trade.requestTileIds} cash={trade.requestCash} />
      </div>
      {mine && (
        <div className="row">
          <Button disabled={view.busy} onClick={() => session.act({ type: 'RESPOND_TRADE', tradeId: trade.id, accept: false })}>{t('decline')}</Button>
          <Button look="jade" big disabled={view.busy} onClick={() => session.act({ type: 'RESPOND_TRADE', tradeId: trade.id, accept: true })}>{t('accept')}</Button>
        </div>
      )}
      {!mine && <Actor id={trade.toPlayerId} thinking />}
    </div>
  );
}

function JailChoice() {
  const { view, session } = useMatch();
  const t = useT();
  const me = view.state.players.find((p) => p.id === view.selfId)!;
  const legal = session.legal();
  return (
    <div className="card jail">
      <Theater id="stay" sky="sea" spec={{ kind: 'jail', mode: 'stay', who: { look: me.tokenId, color: playerColor(view.state, me.id) } }} />
      <h3>{t('jailTitle')}</h3>
      <p>{t('jailBody', { n: me.jailTurnsRemaining })}</p>
      <div className="stack">
        <Button look="red" big autoFocus data-primary disabled={view.busy} onClick={() => session.act({ type: 'ATTEMPT_JAIL_DOUBLES' })}>{t('jailRoll')}</Button>
        {legal.includes('USE_JAIL_CARD') && <Button look="jade" disabled={view.busy} onClick={() => session.act({ type: 'USE_JAIL_CARD' })}>{t('jailCard')}</Button>}
        <Button disabled={!legal.includes('PAY_JAIL_BAIL') || view.busy} onClick={() => session.act({ type: 'PAY_JAIL_BAIL' })}>{t('jailBail', { amount: t.money(view.state.config.rulesOptions.jailBail) })}</Button>
      </div>
    </div>
  );
}

const Houses = ({ level, color }: { level: number; color: string }) => (
  <div className="houses" style={{ '--c': color } as React.CSSProperties}>
    {level === 5 ? <i className="hotel" /> : Array.from({ length: 4 }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}
  </div>
);

function UpgradePrompt({ onSkip }: { onSkip: () => void }) {
  const { view, session } = useMatch();
  const t = useT();
  const up = useUpgrade()!;
  return (
    <div className="card build">
      <h3>{t('upgradeTitle', { tile: t.text(up.tile.name) })}</h3>
      <TileImage visualKey={up.tile.visualKey} />
      <Houses level={up.level + 1} color={playerColor(view.state, view.selfId)} />
      <p>{t('upgradeBody', { from: t.money(up.from), to: t.money(up.to) })}</p>
      <div className="row">
        <Button disabled={view.busy} onClick={onSkip}>{t(view.state.extraTurnGranted ? 'rollAgain' : 'endTurn')}</Button>
        <Button look="jade" big autoFocus data-primary disabled={view.busy} onClick={() => session.act({ type: up.level === 4 ? 'BUILD_HOTEL' : 'BUILD_HOUSE', tileId: up.tile.id })}>
          {t(up.level === 4 ? 'upgradeHotel' : 'upgradeHouse', { amount: t.money(up.tile.buildingCost) })}
        </Button>
      </div>
    </div>
  );
}

/** The upgrade on offer for the city the player just stopped on, if any. */
export function useUpgrade() {
  const { view, session } = useMatch();
  const { state, location, selfId } = view;
  if (!view.idle || state.phase !== 'END_TURN' || state.activePlayerId !== selfId) return null;
  const me = state.players.find((p) => p.id === selfId)!;
  const tile = location.tiles[me.positionIndex];
  if (tile.type !== 'PROPERTY' || state.properties[tile.id].ownerId !== selfId) return null;
  const prop = state.properties[tile.id];
  const level = prop.hasHotel ? 5 : prop.houses;
  const check = session.canBuild(tile.id);
  if (!check.allowed || me.money < check.cost) return null;
  const after = { ...state, properties: { ...state.properties, [tile.id]: { ...prop, houses: level === 4 ? 0 : level + 1, hasHotel: level === 4 } } };
  return { tile, level, from: calculateRent(state, location, tile, 7), to: calculateRent(after, location, tile, 7) };
}

/** The card in the middle of the board: what is happening, or what you have to decide. */
export function StageLayer({ onEndTurn }: { onEndTurn: () => void }) {
  const { view, panel, sideOf } = useMatch();
  const t = useT();
  const { state, stage, idle } = view;
  const upgrade = useUpgrade();
  const [skipped, setSkipped] = useState('');
  const actor = currentActor(state);
  const me = actor === view.selfId;
  const d = state.pendingDecision;
  const cast = (id: PlayerId): Cast => ({ look: state.players.find((p) => p.id === id)?.tokenId ?? 'token-01', color: playerColor(state, id) });
  let key = '';
  let body: React.ReactNode = null;

  if (stage) {
    switch (stage.kind) {
      case 'splash':
        break;
      case 'deed': {
        const tile = getTileById(view.location, stage.tileId) as OwnableTileDefinition;
        key = `${stage.result}-${stage.tileId}`;
        body = (
          <Show id={key} sky={stage.result === 'bought' ? 'day' : 'dull'} tone={stage.result} spec={{ kind: stage.result, who: cast(stage.playerId), picture: `tiles/${tile.visualKey}` }}>
            <h3>{t.text(tile.name)}</h3>
            <p><Say text={stage.result === 'bought' ? { key: 'nBought', values: { name: { p: stage.playerId }, tile: { t: tile.id }, amount: { m: tile.price } } } : { key: 'nDeclined', values: { name: { p: stage.playerId }, tile: { t: tile.id } } }} /></p>
          </Show>
        );
        break;
      }
      case 'rent': {
        const tile = getTileById(view.location, stage.tileId)!;
        key = `rent-${stage.tileId}-${stage.payerId}`;
        body = (
          <Show id={key} sky="day" spec={{ kind: 'rent', from: cast(stage.payerId), to: cast(stage.ownerId), picture: `tiles/${tile.visualKey}` }}>
            <small>{t('rentPaid')} · {t.text(tile.name)}</small>
            <strong className={`amount ${stage.paid ? 'paid' : ''}`}>{t.money(stage.amount)}</strong>
            <p className="flow"><PlayerName id={stage.payerId} /><Icon name="arrow" /><PlayerName id={stage.ownerId} /></p>
          </Show>
        );
        break;
      }
      case 'tax':
        key = `tax-${stage.playerId}`;
        body = (
          <Show id={key} sky="dull" spec={{ kind: 'tax', from: cast(stage.playerId) }}>
            <small>{t.text(getTileById(view.location, stage.tileId)!.name)}</small>
            <strong className={`amount ${stage.paid ? 'paid' : ''}`}>{t.money(stage.amount)}</strong>
            <p className="flow"><PlayerName id={stage.playerId} /><Icon name="arrow" /><b>{t('bank')}</b></p>
          </Show>
        );
        break;
      case 'card':
        key = `card-${stage.card.id}`;
        body = <CardStage card={stage.card} playerId={stage.playerId} ask={false} />;
        break;
      case 'jail':
        key = `jail-${stage.mode}`;
        body = <Show id={key} sky="sea" spec={{ kind: 'jail', mode: stage.mode, who: cast(stage.playerId) }}><p><Say text={stage.message} /></p></Show>;
        break;
      case 'debt':
        key = 'debt';
        body = <Show id={key} sky="alarm" tone="bad" spec={{ kind: 'debt', who: cast(stage.playerId) }}><h3><PlayerName id={stage.playerId} /></h3><p>{t('debtNote', { amount: t.money(stage.amount) })}</p></Show>;
        break;
      case 'build': {
        const tile = getTileById(view.location, stage.tileId)!;
        key = `build-${stage.tileId}-${stage.level}`;
        body = (
          <Show id={key} sky={stage.sold ? 'dull' : 'day'} spec={{ kind: 'build', who: cast(stage.playerId), level: stage.level, sold: stage.sold }}>
            <h3>{t.text(tile.name)}</h3>
            <p><Say text={{ key: stage.sold ? 'nSold' : stage.level === 5 ? 'nHotel' : 'nBuilt', values: { name: { p: stage.playerId }, n: stage.level, tile: { t: tile.id } } }} /></p>
            <p>{t('rentLabel')}: {t.money(stage.from)} → <b className="cash">{t.money(stage.to)}</b></p>
          </Show>
        );
        break;
      }
      case 'festival': {
        const tile = getTileById(view.location, stage.tileId)!;
        key = 'festival';
        body = <Show id={key} sky="night" spec={{ kind: 'festival', who: cast(stage.playerId) }}><h3>{t('nFestival', { tile: t.text(tile.name), n: stage.multiplier })}</h3></Show>;
        break;
      }
      case 'auctionResult': {
        const tile = getTileById(view.location, stage.tileId)!;
        key = 'auctionResult';
        body = (
          <Show id={key} sky={stage.winnerId ? 'gold' : 'dull'} spec={{ kind: 'auction', who: stage.winnerId ? cast(stage.winnerId) : null, others: state.players.filter((p) => p.id !== stage.winnerId && !p.isBankrupt).map((p) => cast(p.id)), picture: `tiles/${tile.visualKey}` }}>
            <h3>{t.text(tile.name)}</h3>
            <p><Say text={stage.winnerId ? { key: 'nAuctionWon', values: { name: { p: stage.winnerId }, tile: { t: tile.id }, amount: { m: stage.amount } } } : { key: 'nAuctionNone', values: { tile: { t: tile.id } } }} /></p>
          </Show>
        );
        break;
      }
      case 'tradeResult':
        key = 'traded';
        body = (
          <Show id={key} sky={stage.accepted ? 'day' : 'dull'} spec={{ kind: 'trade', a: cast(stage.trade.fromPlayerId), b: cast(stage.trade.toPlayerId), accepted: stage.accepted }}>
            <p><Say text={{ key: stage.accepted ? 'nTradeYes' : 'nTradeNo', values: { name: { p: stage.trade.fromPlayerId }, owner: { p: stage.trade.toPlayerId } } }} /></p>
          </Show>
        );
        break;
      case 'bankrupt':
        key = 'bankrupt';
        body = <Show id={key} sky="storm" tone="bad" spec={{ kind: 'bankrupt', who: cast(stage.playerId) }}><h3><Say text={{ key: 'nBankrupt', values: { name: { p: stage.playerId } } }} /></h3><p>{t('bankruptNote')}</p></Show>;
        break;
    }
  } else if (state.activeAuction) {
    key = 'auction';
    body = <AuctionStage />;
  } else if (state.activeTrade) {
    key = 'trade';
    body = <TradeStage trade={state.activeTrade} />;
  } else if (idle && !view.finished) {
    if (d?.type === 'BUY_OR_DECLINE') {
      key = `deed-${d.tileId}`;
      body = <BuyStage tileId={d.tileId} playerId={d.playerId} price={d.price} />;
    } else if (d?.type === 'CARD_ACKNOWLEDGE') {
      key = `card-${d.card.id}`;
      body = <CardStage card={d.card} playerId={d.playerId} ask={me} />;
    } else if (state.phase === 'PRE_ROLL' && me && state.players.find((p) => p.id === actor)?.inJail) {
      key = 'jail-choice';
      body = <JailChoice />;
    } else if (upgrade && !panel && skipped !== `${state.stateVersion}`) {
      key = `upgrade-${upgrade.level}`;
      body = <UpgradePrompt onSkip={() => { setSkipped(`${state.stateVersion}`); onEndTurn(); }} />;
    }
  }
  // Keep the tile in question visible: the card takes the other half of the board.
  const focus = stage?.kind === 'build' || stage?.kind === 'festival' || stage?.kind === 'auctionResult' ? getTileById(view.location, stage.tileId)!.index
    : state.activeAuction ? getTileById(view.location, state.activeAuction.tileId)!.index
      : state.players.find((p) => p.id === (view.narration.actorId ?? actor))?.positionIndex ?? 0;
  // Decided once per card, or it would jump when the camera moves.
  const side = useRef({ key: '', at: '' });
  if (key !== side.current.key) side.current = { key, at: key ? (sideOf(focus) === 'left' ? 'to-right' : 'to-left') : '' };
  if (stage?.kind === 'splash') {
    return (
      <div className="splash" key={state.stateVersion} style={{ '--c': playerColor(state, stage.playerId) } as React.CSSProperties}>
        <div><Theater id={`${state.stateVersion}`} sky="none" spec={{ kind: 'hello', who: cast(stage.playerId) }} /><strong>{stage.again ? t('rollAgain') : t('yourTurn')}</strong></div>
      </div>
    );
  }
  if (!body) return null;
  return <div className={`stage ${side.current.at}`}><div className="pop" key={key}>{body}</div></div>;
}

import { DEFAULT_BOT_POLICY, createPublicView } from '../packages/game-bots';
import { calculateRent, canBuildOnProperty, fullSets, getTileById, setsToWin } from '../packages/game-core/economy';
import { GameEngine, RULESET_REGISTRY } from '../packages/game-core/engine';
import { introTime, PACE, shownByAnother, travelTime } from '../packages/game-core/pacing';
import { SeededRandomSource } from '../packages/game-core/rng';
import {
  GameAction,
  GameActionType,
  GameConfig,
  GameDomainEvent,
  GameState,
  LocationPack,
  OwnableTileDefinition,
  PlayerId,
  PlayerSetupInput,
  PropertyState,
} from '../packages/game-core/types';
import { play } from './audio';
import { Clock } from './clock';
import { playerColor } from './colors';
import { settings, SPEED_RATE } from './settings';
import { createStore, Store } from './store';
import { BoardApi, Fx, Narration, NarrationValue, Stage, ViewModel } from './view';

interface Transition {
  readonly next: GameState;
  readonly events: readonly GameDomainEvent[];
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type PlainAction = DistributiveOmit<GameAction, 'commandId'>;

let commandSeq = 0;
export const newCommandId = (): string => `c${Date.now().toString(36)}-${(commandSeq++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** The player who has to act now. */
export function currentActor(state: GameState): PlayerId {
  if (state.phase === 'AUCTION' && state.activeAuction) return state.activeAuction.activeBidderId;
  if (state.phase === 'TRADE' && state.activeTrade) return state.activeTrade.toPlayerId;
  return state.activePlayerId;
}

const say = (key: Narration['key'], actorId: PlayerId | undefined, values: Record<string, NarrationValue> = {}): Narration => ({
  key,
  actorId,
  values: actorId ? { name: { p: actorId }, ...values } : values,
});

/**
 * Runs one match on screen. The rules engine resolves a whole action at once; this class replays
 * its events one moment at a time, so players always see who did what before anything else happens.
 */
export class GameSession {
  readonly view: Store<ViewModel>;
  /** Test hook: called when replaying the events did not lead to the engine's balances. */
  onDrift?: (message: string) => void;

  private board: BoardApi | null = null;
  private readonly clock = new Clock();
  private queue: Transition[] = [];
  private playing = false;
  private dead = false;
  private latest: GameState;
  private rollNext = false;
  private logId = 0;
  private fxListeners = new Set<(fx: Fx) => void>();
  private unsubscribe: () => void;

  constructor(
    private readonly options: {
      mode: 'offline' | 'online';
      selfId: PlayerId;
      location: LocationPack;
      state: GameState;
      /** Sends the action. Resolves false when it was refused. */
      send: (action: GameAction, state: GameState) => Promise<boolean>;
      /** Offline only: picks and performs the bot's next action. */
      driveBot?: (actorId: PlayerId) => void;
      /** Test hook: overrides the speed setting. */
      fixedRate?: number;
    }
  ) {
    this.latest = options.state;
    this.view = createStore<ViewModel>({
      mode: options.mode,
      selfId: options.selfId,
      location: options.location,
      state: options.state,
      idle: false,
      busy: false,
      narration: say('nStart', options.state.activePlayerId),
      step: 0,
      stage: null,
      log: [],
      paused: false,
      skipping: false,
      finished: options.state.phase === 'GAME_OVER',
    });
    this.unsubscribe = settings.subscribe(() => this.applyRate());
    this.applyRate();
  }

  // ---- lifecycle -------------------------------------------------------------------------

  /** Call once the board is ready. */
  async start(): Promise<void> {
    const fresh = this.latest.turnNumber === 1 && !this.latest.hasRolledThisTurn;
    if (fresh) {
      this.note(say('nStart', undefined));
      this.stage({ kind: 'intro' });
      void play('festival', 1, 0.7);
      await Promise.race([this.clock.wait(introTime(this.latest.players.length)), new Promise<void>((r) => (this.endIntro = r))]);
      this.stage(null);
      await this.clock.wait(250);
      if (this.latest.activePlayerId === this.options.selfId) await this.splash(this.options.selfId, false);
    }
    void this.pump();
  }

  private endIntro?: () => void;
  skipIntro(): void {
    this.endIntro?.();
  }

  dispose(): void {
    this.dead = true;
    this.clock.dispose();
    this.unsubscribe();
    this.fxListeners.clear();
    this.board = null;
  }

  attachBoard(board: BoardApi | null): void {
    this.board = board;
    if (!board) return;
    board.sync(this.view.get().state);
    board.setActive(this.view.get().state.activePlayerId);
    this.applyRate();
  }

  onFx(fn: (fx: Fx) => void): () => void {
    this.fxListeners.add(fn);
    return () => this.fxListeners.delete(fn);
  }

  setPaused(paused: boolean): void {
    // Online, the match goes on for everyone else, so there is nothing to pause.
    if (this.options.mode === 'online') return;
    this.view.set({ paused });
    this.applyRate();
  }

  /** Fast-forwards until the player is needed again. */
  skip(): void {
    this.view.set({ skipping: true });
    this.applyRate();
  }

  /** How fast the match is being played back; 0 while paused. */
  rate = 1;

  private applyRate(): void {
    const v = this.view.get();
    const backlog = Math.max(0, this.queue.length - 2);
    const base = this.options.fixedRate ?? SPEED_RATE[settings.get().speed];
    const rate = v.paused ? 0 : base * (v.skipping ? 3.5 : 1) * (1 + backlog * 0.6);
    this.rate = rate;
    this.clock.setRate(rate);
    this.board?.setRate(rate);
  }

  /** A bot is moving for this player until they say they are back. */
  private away(): boolean {
    return this.latest.players.find((p) => p.id === this.options.selfId)?.connectionStatus === 'AWAY';
  }

  // ---- player input ----------------------------------------------------------------------

  legal(): readonly GameActionType[] {
    const v = this.view.get();
    if (!v.idle || v.busy || v.paused || this.away()) return [];
    const rules = RULESET_REGISTRY[v.state.config.rulesetId] ?? RULESET_REGISTRY.classic;
    return rules.getLegalActions(v.state, v.location, v.selfId);
  }

  /** Whether you may add the next building on a tile, and why not. */
  canBuild(tileId: string): { allowed: boolean; reason?: string; cost: number } {
    const { state, location, selfId } = this.view.get();
    return canBuildOnProperty(state, location, selfId, tileId, state.properties[tileId]?.houses === 4 ? 'HOTEL' : 'HOUSE');
  }

  async act(action: PlainAction): Promise<boolean> {
    if (this.dead || !this.legal().includes(action.type)) return false;
    this.view.set({ busy: true });
    const ok = await this.options.send({ ...action, commandId: newCommandId() } as GameAction, this.latest);
    if (this.dead) return false;
    this.view.set({ busy: false });
    if (!ok) void play('ui-error');
    return ok;
  }

  /** After doubles: closes the turn and rolls straight away. */
  async rollAgain(): Promise<void> {
    this.rollNext = true;
    if (!(await this.act({ type: 'END_TURN' }))) this.rollNext = false;
  }

  // ---- incoming results ------------------------------------------------------------------

  push(next: GameState, events: readonly GameDomainEvent[]): void {
    if (this.dead || next.stateVersion <= this.latest.stateVersion) return;
    this.latest = next;
    this.queue.push({ next, events });
    this.applyRate();
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.playing || this.dead) return;
    this.playing = true;
    while (this.queue.length) {
      const t = this.queue.shift()!;
      this.applyRate();
      try {
        await this.playTransition(t);
      } catch (error) {
        // A broken animation must never freeze the match: jump to the real state and go on.
        console.error('Could not show this moment', error);
      }
      this.settle(t.next);
    }
    this.playing = false;
    this.becomeIdle();
  }

  private settle(state: GameState): void {
    this.view.set({ state });
    this.board?.sync(state);
  }

  private becomeIdle(): void {
    const state = this.latest;
    const actor = currentActor(state);
    const mine = actor === this.options.selfId;
    if (state.phase === 'GAME_OVER') {
      this.view.set({ idle: true, stage: null, narration: say('nOver', undefined), finished: true, skipping: false });
      return;
    }
    this.view.set({
      state,
      idle: true,
      stage: null,
      narration: this.idleNarration(state, actor, mine),
      step: state.phase === 'PRE_ROLL' ? 0 : state.phase === 'END_TURN' ? 3 : 2,
      ...(mine ? { skipping: false } : {}),
    });
    this.applyRate();
    if (mine) {
      if (this.rollNext) {
        this.rollNext = false;
        if (state.phase === 'PRE_ROLL') void this.act({ type: 'ROLL_DICE' });
      }
      return;
    }
    this.rollNext = false;
    if (this.options.driveBot) void this.driveBot(state, actor);
  }

  private async driveBot(state: GameState, actor: PlayerId): Promise<void> {
    if (!state.players.find((p) => p.id === actor)?.isBot) return;
    const decision = state.pendingDecision?.type;
    await this.clock.wait(
      state.phase === 'AUCTION' ? PACE.thinkAuction
        : state.phase === 'END_TURN' ? 250
          : decision === 'CARD_ACKNOWLEDGE' ? 120
            : decision ? 1150
              : PACE.think
    );
    if (!this.dead && this.latest === state) this.options.driveBot?.(actor);
  }

  private idleNarration(state: GameState, actor: PlayerId, mine: boolean): Narration {
    const d = state.pendingDecision;
    const player = state.players.find((p) => p.id === actor);
    if (state.phase === 'AUCTION') return say('nAuctionTurn', actor);
    if (state.phase === 'TRADE') return say('nThinking', actor);
    if (state.phase === 'PRE_ROLL') {
      if (player?.inJail) return say('nJailChoice', actor);
      return say(mine ? 'nYourRoll' : 'nWaitRoll', actor);
    }
    switch (d?.type) {
      case 'BUY_OR_DECLINE':
        return say(mine ? 'nYouBuy' : 'nThinkBuy', actor, { tile: { t: d.tileId } });
      case 'CARD_ACKNOWLEDGE':
        return say('nCard', actor, { card: { x: d.card.title } });
      case 'FESTIVAL_SELECT_CITY':
        return say('nFestPick', actor);
      case 'AIRPORT_DESTINATION':
        return say('nFlyPick', actor);
      case 'SETTLE_DEBT':
        return say('nDebt', actor, { amount: { m: d.amountOwed } });
    }
    return say(mine ? 'nEndYou' : 'nThinking', actor);
  }

  // ---- showing one transition ------------------------------------------------------------

  private patch(fn: (s: GameState) => GameState): void {
    const state = fn(this.view.get().state);
    this.view.set({ state });
    this.board?.sync(state);
  }

  private patchPlayer(id: PlayerId, patch: Partial<GameState['players'][number]>): void {
    this.patch((s) => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  }

  private patchProperty(id: string, patch: Partial<PropertyState>): void {
    this.patch((s) => ({ ...s, properties: { ...s.properties, [id]: { ...s.properties[id], ...patch } } }));
  }

  private tell(narration: Narration, extra: Partial<ViewModel> = {}): void {
    this.view.set({ narration, ...extra });
  }

  /** Shows the sentence and keeps it in the history. */
  private note(narration: Narration, extra: Partial<ViewModel> = {}): void {
    const v = this.view.get();
    const entry = { id: ++this.logId, turn: v.state.turnNumber, text: narration };
    this.view.set({ narration, log: [...v.log.slice(-149), entry], ...extra });
  }

  private stage(stage: Stage | null): void {
    this.view.set({ stage });
  }

  private wait(ms: number): Promise<void> {
    return this.clock.wait(ms);
  }

  /** Waits for a board animation, but never longer than expected: hidden tabs do not draw. */
  private async animate(animation: Promise<void> | undefined, expected: number): Promise<void> {
    if (!animation) return this.wait(expected);
    await Promise.race([animation, this.wait(expected * 1.5 + 700)]);
    if (this.dead) await new Promise(() => undefined);
  }

  private money(e: Extract<GameDomainEvent, { type: 'MONEY_MOVED' }>): void {
    this.patch((s) => ({
      ...s,
      players: s.players.map((p) =>
        p.id === e.from ? { ...p, money: p.money - e.amount } : p.id === e.to ? { ...p, money: p.money + e.amount } : p
      ),
    }));
    this.fxListeners.forEach((fn) => fn({ type: 'money', from: e.from, to: e.to === 'FREE_PARKING' ? 'BANK' : e.to, amount: e.amount }));
  }

  private async splash(playerId: PlayerId, again: boolean): Promise<void> {
    void play('turn-start');
    this.stage({ kind: 'splash', playerId, again });
    await this.wait(PACE.turn + 350);
    this.stage(null);
  }

  private indexOf(tileId: string): number {
    return getTileById(this.options.location, tileId)?.index ?? 0;
  }

  private async playTransition({ next, events }: Transition): Promise<void> {
    if (events.length === 0) return;
    this.view.set({ idle: false });
    const done = new Set<GameDomainEvent>();

    /** Takes the money event that belongs to the moment being shown. */
    const takeMoney = (test: (reason: string) => boolean): boolean => {
      const hits = events.filter((e) => e.type === 'MONEY_MOVED' && !done.has(e) && test(e.reason));
      hits.forEach((e) => {
        done.add(e);
        if (e.type === 'MONEY_MOVED') this.money(e);
      });
      return hits.length > 0;
    };

    for (const e of events) {
      if (done.has(e)) continue;
      done.add(e);
      const before = this.view.get().state;
      await this.show(e, events, next, takeMoney);
      if (this.dead) return;
      if (/^(PROPERTY_BOUGHT|AUCTION_WON|TRADE_COMPLETED|PLAYER_BANKRUPT)$/.test(e.type)) await this.cheerSets(before);
      if (this.dead) return;
    }

    if (this.onDrift) {
      const shown = this.view.get().state;
      for (const p of next.players) {
        const s = shown.players.find((x) => x.id === p.id)!;
        if (s.money !== p.money) this.onDrift(`${p.id} money ${s.money} vs ${p.money} after ${events.map((x) => x.type)}`);
        if (s.positionIndex !== p.positionIndex) this.onDrift(`${p.id} position after ${events.map((x) => x.type)}`);
      }
      for (const [id, p] of Object.entries(next.properties)) {
        const s = shown.properties[id];
        if (s.ownerId !== p.ownerId || s.houses !== p.houses || s.hasHotel !== p.hasHotel || s.isMortgaged !== p.isMortgaged || s.festivalMultiplier !== p.festivalMultiplier) {
          this.onDrift(`${id} differs after ${events.map((x) => x.type)}`);
        }
      }
    }
  }

  /** Tells the whole table when somebody has just completed a colour group. */
  private async cheerSets(before: GameState): Promise<void> {
    const { location } = this.options;
    const { state } = this.view.get();
    for (const p of state.players) {
      const had = fullSets(before, location, p.id), has = fullSets(state, location, p.id);
      for (const groupId of has.filter((g) => !had.includes(g))) {
        const group = location.groups.find((g) => g.id === groupId)!;
        const mine = playerColor(state, p.id);
        void play('festival');
        this.board?.spotlight(this.indexOf(group.tileIds[group.tileIds.length >> 1]));
        this.stage({ kind: 'set', groupId, playerId: p.id, count: has.length, need: setsToWin(state) });
        this.note(say('nSet', p.id, { group: { x: group.name } }));
        group.tileIds.forEach((id) => { const i = this.indexOf(id); this.board?.burst(i, [group.colorHex, mine, '#ffffff', '#ffc83d']); this.board?.pulse(i, group.colorHex); });
        this.react(p.id, 'dance', PACE.set);
        await this.wait(PACE.set);
        if (this.dead) return;
        this.stage(null);
      }
    }
  }

  /** Lets a figure on the board act out what is happening to it. */
  private react(id: PlayerId, anim: Parameters<BoardApi['emote']>[1], ms: number): void {
    this.board?.emote(id, anim, ms / 1000);
  }

  private async show(
    e: GameDomainEvent,
    events: readonly GameDomainEvent[],
    next: GameState,
    takeMoney: (test: (reason: string) => boolean) => boolean
  ): Promise<void> {
    const { location, selfId } = this.options;
    const color = (id: PlayerId | null) => playerColor(next, id);
    const forMe = (id: PlayerId, mine: Parameters<typeof play>[0], other = mine) => void play(id === selfId ? mine : other, 1, id === selfId ? 1 : 0.6);

    switch (e.type) {
      case 'TURN_CHANGED': {
        const again = e.previousPlayerId === e.activePlayerId;
        this.patch((s) => ({
          ...s,
          activePlayerId: e.activePlayerId,
          turnNumber: e.turnNumber,
          phase: 'PRE_ROLL',
          hasRolledThisTurn: false,
          extraTurnGranted: false,
          pendingDecision: null,
        }));
        this.board?.clearDice();
        this.board?.target(null);
        this.board?.setActive(e.activePlayerId);
        this.board?.focus(next.players.find((p) => p.id === e.activePlayerId)?.positionIndex ?? 0);
        const mine = e.activePlayerId === selfId;
        this.view.set({ stage: null, step: 0, ...(mine ? { skipping: false } : {}) });
        this.applyRate();
        const inJail = next.players.find((p) => p.id === e.activePlayerId)?.inJail;
        this.tell(say(inJail ? 'nJailChoice' : mine ? 'nYourRoll' : 'nWaitRoll', e.activePlayerId));
        if (mine && !this.rollNext) await this.splash(e.activePlayerId, again);
        else await this.wait(PACE.turn * (again ? 0.5 : 0.8));
        return;
      }

      case 'DICE_ROLLED': {
        this.stage(null);
        this.tell(say('nRolling', e.playerId), { step: 0 });
        void play('dice-roll', 1, 0.45);
        this.board?.focus(null);
        await this.animate(this.board?.rollDice(e.dice), PACE.diceTumble);
        void play('dice-land', 1, 0.4);
        this.patch((s) => ({ ...s, lastDice: e.dice, hasRolledThisTurn: true }));
        this.note(say('nRolled', e.playerId, { a: e.dice[0], b: e.dice[1], sum: e.sum }));
        await this.wait(PACE.diceHold);
        const jailed = events.some((x) => x.type === 'PLAYER_JAILED' && x.reason === 'THREE_DOUBLES');
        if (e.isDoubles && next.extraTurnGranted && !jailed) {
          void play('dice-double');
          this.note(say('nDouble', e.playerId));
          this.board?.burst(null, ['#ffc83d', '#ffffff', color(e.playerId)]);
          await this.wait(PACE.doubles + 250);
        }
        return;
      }

      case 'PLAYER_MOVED': {
        const tile = location.tiles[e.toIndex];
        this.stage(null);
        this.board?.target(e.toIndex);
        if (e.pathIndices.length > 1) {
          this.note(say('nMove', e.playerId, { n: e.pathIndices.length, tile: { t: tile.id } }), { step: 1 });
          await this.animate(
            this.board?.walk(e.playerId, e.pathIndices, async (i, index) => {
              void play('token-step', 0.85 + Math.min(12, i) * 0.045, 0.7);
              if (index === 0 && takeMoney((r) => r === 'PASS_GO')) {
                this.note(say('nSalary', e.playerId, { amount: { m: next.config.rulesOptions.passGoSalary } }));
                forMe(e.playerId, 'salary');
                await this.wait(PACE.salary);
              }
            }),
            travelTime(e.pathIndices.length) + PACE.salary
          );
        } else {
          takeMoney((r) => r === 'AIRPORT_FEE');
          this.note(say('nFly', e.playerId, { tile: { t: tile.id } }), { step: 1 });
          void play('token-fly');
          await this.animate(this.board?.fly(e.playerId, e.toIndex), PACE.fly);
        }
        void play('token-land');
        this.patchPlayer(e.playerId, { positionIndex: e.toIndex, inJail: false });
        this.board?.target(null);
        this.board?.pulse(e.toIndex, color(e.playerId));
        this.board?.focus(e.toIndex);
        this.view.set({ step: 2 });
        await this.wait(PACE.arrive);
        const prop = next.properties[tile.id];
        if (prop?.ownerId === e.playerId && !next.pendingDecision) {
          this.tell(say('nOwnLand', e.playerId));
          await this.wait(PACE.money);
        }
        return;
      }

      case 'MONEY_MOVED': {
        const receiver = e.from === 'BANK' || e.reason.startsWith('CARD_GIFT');
        const who = (receiver ? e.to : e.from) as PlayerId;
        let total = e.amount;
        if (e.reason.startsWith('CARD_GIFT')) {
          total = events.reduce((n, x) => n + (x.type === 'MONEY_MOVED' && x.reason === e.reason ? x.amount : 0), 0);
          this.money(e);
          takeMoney((r) => r === e.reason);
        } else {
          this.money(e);
        }
        if (shownByAnother(e.reason, events)) {
          if (e.reason === 'JAIL_BAIL') forMe(who, 'coin-out');
          return;
        }
        forMe(who, receiver ? 'coin-in' : 'coin-out');
        this.note(
          !receiver && e.to !== 'BANK' && e.to !== 'FREE_PARKING'
            ? say('nRent', who, { owner: { p: e.to }, amount: { m: total } })
            : say(receiver ? 'nGain' : 'nPay', who, { amount: { m: total } })
        );
        await this.wait(PACE.money);
        return;
      }

      case 'RENT_PAID': {
        const stage = { kind: 'rent', tileId: e.tileId, payerId: e.payerId, ownerId: e.ownerId, amount: e.amount, paid: false } as const;
        this.stage(stage);
        this.note(say('nRent', e.payerId, { owner: { p: e.ownerId }, amount: { m: e.amount } }));
        void play('ui-open');
        this.react(e.payerId, 'sad', PACE.rent);
        this.react(e.ownerId, 'jump', PACE.rent);
        await this.wait(PACE.rent * 0.4);
        if (takeMoney((r) => r.startsWith('RENT'))) {
          void play(e.ownerId === selfId ? 'coin-in' : 'coin-out', 1, e.ownerId === selfId || e.payerId === selfId ? 1 : 0.6);
          this.stage({ ...stage, paid: true });
        }
        await this.wait(PACE.rent * 0.6);
        return;
      }

      case 'TAX_PAID': {
        const stage = { kind: 'tax', tileId: e.tileId, playerId: e.playerId, amount: e.amount, paid: false } as const;
        this.stage(stage);
        this.note(say('nTax', e.playerId, { amount: { m: e.amount } }));
        void play('ui-open');
        this.react(e.playerId, 'sad', PACE.tax);
        await this.wait(PACE.tax * 0.4);
        if (takeMoney((r) => r === 'TAX')) {
          forMe(e.playerId, 'coin-out');
          this.stage({ ...stage, paid: true });
        }
        await this.wait(PACE.tax * 0.6);
        return;
      }

      case 'PROPERTY_BOUGHT': {
        const tileIndex = this.indexOf(e.tileId);
        void play('buy');
        this.patchProperty(e.tileId, { ownerId: e.playerId, isMortgaged: false });
        this.patch((s) => ({ ...s, pendingDecision: null }));
        this.stage({ kind: 'deed', tileId: e.tileId, playerId: e.playerId, result: 'bought' });
        this.board?.burst(tileIndex, [color(e.playerId), '#ffffff', '#ffc83d']);
        this.note(say('nBought', e.playerId, { tile: { t: e.tileId }, amount: { m: e.price } }));
        this.react(e.playerId, 'jump', PACE.bought);
        await this.wait(PACE.bought);
        this.stage(null);
        return;
      }

      case 'PROPERTY_DECLINED':
        this.stage({ kind: 'deed', tileId: e.tileId, playerId: e.playerId, result: 'declined' });
        this.patch((s) => ({ ...s, pendingDecision: null }));
        this.note(say('nDeclined', e.playerId, { tile: { t: e.tileId } }));
        await this.wait(PACE.declined + 250);
        this.stage(null);
        return;

      case 'CARD_DRAWN': {
        const card = location.decks.flatMap((d) => d.cards).find((c) => c.id === e.cardId);
        void play('card-flip');
        this.note(say('nCard', e.playerId, { card: { x: e.title } }));
        if (card) this.stage({ kind: 'card', card, playerId: e.playerId });
        this.react(e.playerId, 'think', PACE.card);
        await this.wait(e.playerId === selfId ? 700 : PACE.card);
        return;
      }

      case 'PLAYER_JAILED': {
        const to = next.players.find((p) => p.id === e.playerId)!.positionIndex;
        const from = this.view.get().state.players.find((p) => p.id === e.playerId)!.positionIndex;
        const message =
          e.reason === 'THREE_DOUBLES' ? say('nJailDoubles', e.playerId)
            : e.reason === 'CARD' ? say('nJailCard', e.playerId)
              : say('nJailTile', e.playerId, { tile: { t: location.tiles[from].id } });
        this.note(message, { step: 2 });
        void play('jail');
        this.board?.storm('rain', 7);
        if (from !== to) {
          this.stage(null);
          this.react(e.playerId, 'shock', 700);
          await this.wait(700);
          await this.animate(this.board?.fly(e.playerId, to, 'chopper'), PACE.fly);
        }
        this.patchPlayer(e.playerId, { positionIndex: to, inJail: true, jailTurnsRemaining: next.players.find((p) => p.id === e.playerId)!.jailTurnsRemaining });
        this.board?.focus(to);
        this.stage({ kind: 'jail', playerId: e.playerId, mode: 'in', message });
        await this.wait(PACE.jailed);
        this.stage(null);
        return;
      }

      case 'JAIL_ROLL_FAILED': {
        const message = say('nJailFail', e.playerId, { n: e.turnsRemaining });
        this.note(message);
        this.patchPlayer(e.playerId, { jailTurnsRemaining: e.turnsRemaining });
        this.stage({ kind: 'jail', playerId: e.playerId, mode: 'fail', message });
        this.react(e.playerId, 'shrug', PACE.jailFail);
        await this.wait(PACE.jailFail);
        this.stage(null);
        return;
      }

      case 'PLAYER_RELEASED_FROM_JAIL': {
        const message = say('nRelease', e.playerId);
        this.note(message);
        void play('release');
        this.patchPlayer(e.playerId, { inJail: false, jailTurnsRemaining: 0 });
        this.stage({ kind: 'jail', playerId: e.playerId, mode: 'out', message });
        this.react(e.playerId, 'jump', PACE.released);
        await this.wait(PACE.released);
        this.stage(null);
        return;
      }

      case 'BUILDING_CHANGED': {
        const tile = getTileById(location, e.tileId) as OwnableTileDefinition;
        const before = this.view.get().state;
        const old = before.properties[e.tileId];
        const level = e.hasHotel ? 5 : e.houses;
        const sold = level < (old.hasHotel ? 5 : old.houses);
        const from = calculateRent(before, location, tile, 7);
        this.patchProperty(e.tileId, { houses: e.houses, hasHotel: e.hasHotel });
        const to = calculateRent(this.view.get().state, location, tile, 7);
        void play(sold ? 'coin-in' : 'build');
        this.board?.focus(tile.index);
        this.stage({ kind: 'build', tileId: e.tileId, playerId: e.playerId, level, sold, from, to });
        this.note(say(sold ? 'nSold' : e.hasHotel ? 'nHotel' : 'nBuilt', e.playerId, { n: e.houses, tile: { t: e.tileId } }));
        if (!sold) this.board?.burst(tile.index, [color(e.playerId), '#ffffff']);
        this.react(e.playerId, sold ? 'sad' : 'hammer', PACE.build);
        await this.wait(PACE.build);
        this.stage(null);
        return;
      }

      case 'PROPERTY_SOLD':
        this.patchProperty(e.tileId, { ownerId: null, isMortgaged: false, festivalMultiplier: 1 });
        void play('coin-in');
        this.note(say('nLandSold', e.playerId, { tile: { t: e.tileId } }));
        await this.wait(PACE.mortgage);
        return;

      case 'PROPERTY_MORTGAGE_CHANGED':
        this.patchProperty(e.tileId, { isMortgaged: e.isMortgaged });
        void play(e.isMortgaged ? 'coin-in' : 'coin-out');
        this.note(say(e.isMortgaged ? 'nMortgage' : 'nUnmortgage', e.playerId, { tile: { t: e.tileId } }));
        await this.wait(PACE.mortgage);
        return;

      case 'FESTIVAL_MULTIPLIER_APPLIED': {
        const multiplier = next.properties[e.tileId].festivalMultiplier;
        const index = this.indexOf(e.tileId);
        const tile = getTileById(location, e.tileId) as OwnableTileDefinition;
        const from = calculateRent(this.view.get().state, location, tile, 7);
        this.patchProperty(e.tileId, { festivalMultiplier: multiplier });
        const to = calculateRent(this.view.get().state, location, tile, 7);
        this.board?.spotlight(index);
        this.board?.burst(index, ['#ff5d8f', '#ffc83d', '#5ec8ff', '#ffffff']);
        void play('festival');
        this.stage({ kind: 'festival', tileId: e.tileId, playerId: e.playerId, multiplier, from, to });
        this.note(say('nFestival', e.playerId, { tile: { t: e.tileId }, n: multiplier }));
        this.react(e.playerId, 'dance', PACE.festival);
        await this.wait(PACE.festival);
        this.stage(null);
        return;
      }

      case 'AUCTION_STARTED':
        void play('auction-start');
        this.stage(null);
        this.patch((s) => ({ ...s, phase: 'AUCTION', pendingDecision: null, activeAuction: next.activeAuction }));
        this.note(say('nAuction', undefined, { tile: { t: e.tileId }, amount: { m: e.openingBid } }), { step: 2 });
        await this.wait(PACE.auctionStart);
        return;

      case 'AUCTION_BID_PLACED':
        void play('auction-bid');
        this.patch((s) => ({ ...s, activeAuction: s.activeAuction && { ...s.activeAuction, currentBid: e.amount, highestBidderId: e.playerId } }));
        this.note(say('nBid', e.playerId, { amount: { m: e.amount } }));
        await this.wait(PACE.bid);
        return;

      case 'AUCTION_PASSED':
        this.patch((s) => ({
          ...s,
          activeAuction: s.activeAuction && { ...s.activeAuction, passedPlayerIds: [...s.activeAuction.passedPlayerIds, e.playerId] },
        }));
        this.note(say('nPass', e.playerId));
        await this.wait(PACE.pass);
        return;

      case 'AUCTION_WON':
        this.patch((s) => ({ ...s, activeAuction: null }));
        if (e.winnerId) {
          void play('auction-won');
          this.patchProperty(e.tileId, { ownerId: e.winnerId, isMortgaged: false });
          this.board?.burst(this.indexOf(e.tileId), [color(e.winnerId), '#ffffff', '#ffc83d']);
          this.note(say('nAuctionWon', e.winnerId, { tile: { t: e.tileId }, amount: { m: e.amount } }));
        } else {
          this.note(say('nAuctionNone', undefined, { tile: { t: e.tileId } }));
        }
        this.stage({ kind: 'auctionResult', tileId: e.tileId, winnerId: e.winnerId, amount: e.amount });
        if (e.winnerId) this.react(e.winnerId, 'flex', PACE.auctionWon);
        await this.wait(PACE.auctionWon);
        this.stage(null);
        return;

      case 'TRADE_PROPOSED':
        void play('ui-open');
        this.patch((s) => ({ ...s, phase: 'TRADE', activeTrade: next.activeTrade }));
        this.note(say('nTradeOffer', e.fromPlayerId, { owner: { p: e.toPlayerId } }));
        await this.wait(PACE.tradeOffer);
        return;

      case 'TRADE_COMPLETED':
      case 'TRADE_DECLINED': {
        const accepted = e.type === 'TRADE_COMPLETED';
        const trade = this.view.get().state.activeTrade;
        void play(accepted ? 'trade' : 'ui-error');
        this.patch((s) => ({ ...s, activeTrade: null, properties: next.properties }));
        if (trade) this.stage({ kind: 'tradeResult', trade, accepted });
        this.note(say(accepted ? 'nTradeYes' : 'nTradeNo', accepted ? e.fromPlayerId : e.toPlayerId, { owner: { p: e.toPlayerId } }));
        this.react(e.fromPlayerId, accepted ? 'jump' : 'sad', PACE.tradeResult);
        this.react(e.toPlayerId, accepted ? 'jump' : 'refuse', PACE.tradeResult);
        await this.wait(PACE.tradeResult);
        this.stage(null);
        return;
      }

      case 'DEBT_INCURRED':
        void play('ui-error');
        this.stage({ kind: 'debt', playerId: e.playerId, amount: e.amount });
        this.react(e.playerId, 'shock', PACE.debt);
        this.note(say('nDebt', e.playerId, { amount: { m: e.amount } }));
        await this.wait(PACE.debt);
        this.stage(null);
        return;

      case 'PLAYER_BANKRUPT':
        void play('bankrupt');
        this.board?.storm('storm', PACE.bankrupt / 1000 + 5);
        this.stage({ kind: 'bankrupt', playerId: e.playerId });
        this.note(say(Object.entries(this.view.get().state.properties).some(([id, p]) => p.ownerId === e.playerId && next.properties[id].ownerId === null) ? 'nBankruptFree' : 'nBankrupt', e.playerId));
        this.patch((s) => ({ ...s, properties: next.properties, pendingDecision: null }));
        this.react(e.playerId, 'cry', PACE.bankrupt);
        this.patchPlayer(e.playerId, { money: 0, inJail: false });
        await this.wait(PACE.bankrupt);
        this.patchPlayer(e.playerId, { isBankrupt: true });
        this.stage(null);
        return;

      case 'GAME_OVER':
        this.stage(null);
        this.board?.focus(null);
        this.note(say('nOver', undefined));
        void play('win');
        this.fxListeners.forEach((fn) => fn({ type: 'confetti' }));
        next.players.forEach((p) => { if (!p.isBankrupt) this.react(p.id, p.id === next.winnerId ? 'dance' : 'clap', 60000); });
        await this.wait(PACE.gameOver);
        return;

      case 'PASSED_GO_SALARY':
      case 'GAME_STARTED':
        return;
    }
  }
}

/** A match against bots, with the rules engine running in this browser. */
export function createOfflineSession(
  config: GameConfig,
  location: LocationPack,
  players: readonly PlayerSetupInput[],
  options: { seed?: number; fixedRate?: number; selfId?: PlayerId } = {}
): GameSession {
  const seed = options.seed ?? Math.floor(Math.random() * 2 ** 31);
  const engine = new GameEngine(
    { roomCode: 'LOCAL', config, players, initialSeed: seed },
    location,
    RULESET_REGISTRY[config.rulesetId] ?? RULESET_REGISTRY.classic,
    new SeededRandomSource(seed)
  );

  const perform = (actorId: PlayerId, action: GameAction): boolean => {
    const result = engine.dispatch(actorId, action);
    if (result.ok) session.push(result.transition.state, result.transition.events);
    return result.ok;
  };

  const selfId = options.selfId ?? players.find((p) => !p.isBot)?.id ?? players[0].id;
  const session: GameSession = new GameSession({
    mode: 'offline',
    selfId,
    location,
    state: engine.getState(),
    fixedRate: options.fixedRate,
    send: async (action) => perform(selfId, action),
    driveBot: (actorId) => {
      const state = engine.getState();
      const legal = engine.getLegalActions(actorId);
      if (legal.length === 0) return;
      const difficulty = state.players.find((p) => p.id === actorId)?.botDifficulty ?? 'NORMAL';
      const action = DEFAULT_BOT_POLICY.chooseAction(createPublicView(state, actorId), location, legal, difficulty);
      if (perform(actorId, action)) return;
      // A refused bot action must not stall the match.
      const fallback = (['END_TURN', 'PASS_AUCTION', 'DECLINE_PROPERTY', 'DECLARE_BANKRUPTCY'] as const).find((t) => legal.includes(t));
      if (fallback === 'DECLINE_PROPERTY' && state.pendingDecision?.type === 'BUY_OR_DECLINE') {
        perform(actorId, { type: fallback, tileId: state.pendingDecision.tileId, commandId: newCommandId() });
      } else if (fallback && fallback !== 'DECLINE_PROPERTY') {
        perform(actorId, { type: fallback, commandId: newCommandId() });
      }
    },
  });
  return session;
}

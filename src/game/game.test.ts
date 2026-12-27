import assert from 'node:assert/strict';
import { CONTENT } from '../i18n/content';
import { LOCALES } from '../i18n';
import { LOCATION_PACK_REGISTRY } from '../packages/game-content';
import { canBuildOnProperty } from '../packages/game-core/economy';
import { DEFAULT_RULES_OPTIONS, GameEngine, RULESET_REGISTRY } from '../packages/game-core/engine';
import { SeededRandomSource } from '../packages/game-core/rng';
import { GameConfig, PlayerSetupInput } from '../packages/game-core/types';
import { wardrobeSource } from '../../scripts/wardrobe';
import art from '../character/wardrobe.json';
import { fullSets, setsToWin } from '../packages/game-core/economy';
import { hintsFor } from '../ui/Coach';
import { keyBehind, keyOf, keyTyped } from '../ui/keys';
import { translator } from '../ui/shared';
import { worthWaiting } from './boot';
import { createOfflineSession } from './session';

const config = (pack: string, ruleset: string, count: number, turnLimit = 20): GameConfig => ({
  locationPackId: pack,
  rulesetId: ruleset,
  boardSkinId: 'diamond_isometric',
  playerCount: count,
  language: 'vi',
  rulesOptions: { ...DEFAULT_RULES_OPTIONS, turnLimit },
});
const bots = (n: number): PlayerSetupInput[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, seatIndex: i as 0, name: `P${i}`, tokenId: 'token-01', isBot: true, botDifficulty: 'HARD' }));

let failed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`  ok  ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL  ${name}\n${(e as Error).message}`);
  }
}

await test('replaying the events on screen always ends at the engine state', async () => {
  const games = [
    ['vn_provinces', 'festival', 4], ['vn_provinces', 'classic', 3], ['vn_provinces_40', 'festival', 8],
    ['vn_provinces_32', 'classic', 6], ['international', 'festival', 2], ['vn_provinces_40', 'classic', 4],
  ] as const;
  const seen = new Set<string>();
  await Promise.all(
    games.flatMap(([pack, rules, n]) =>
      [1, 2].map(async (seed) => {
        const drift: string[] = [];
        const session = createOfflineSession(config(pack, rules, n, 60), LOCATION_PACK_REGISTRY[pack], bots(n), {
          seed: seed * 977, fixedRate: 1e6, selfId: 'nobody',
        });
        session.onDrift = (m) => drift.push(m);
        session.view.subscribe(() => session.view.get().stage && seen.add(session.view.get().stage!.kind));
        void session.start();
        await new Promise<void>((resolve, reject) => {
          const limit = setTimeout(() => reject(new Error(`${pack}/${rules} seed ${seed} did not finish (turn ${session.view.get().state.turnNumber})`)), 90000);
          session.view.subscribe(() => {
            if (session.view.get().finished) { clearTimeout(limit); resolve(); }
          });
        });
        assert.deepEqual(drift.slice(0, 3), []);
        session.dispose();
      })
    )
  );
  for (const kind of ['intro', 'festival', 'set']) assert.ok(seen.has(kind), `never shown: ${kind}`);
  console.log(`      moments seen: ${[...seen].sort().join(', ')}`);
});

await test('festival rules: one upgrade per stop, only where you stand', () => {
  const location = LOCATION_PACK_REGISTRY.vn_provinces;
  const engine = new GameEngine(
    { roomCode: 'T', config: config('vn_provinces', 'festival', 2), players: bots(2), initialSeed: 1 },
    location, RULESET_REGISTRY.festival, new SeededRandomSource(1)
  );
  const tile = location.tiles[1];
  const s = engine.getState();
  engine.setState({
    ...s, phase: 'END_TURN', hasRolledThisTurn: true,
    players: s.players.map((p, i) => (i ? p : { ...p, positionIndex: 1 })),
    properties: { ...s.properties, [tile.id]: { ...s.properties[tile.id], ownerId: 'p0' }, [location.tiles[3].id]: { ...s.properties[location.tiles[3].id], ownerId: 'p0' } },
  });
  assert.equal(canBuildOnProperty(engine.getState(), location, 'p0', location.tiles[7].id, 'HOUSE').allowed, false);
  // p0 owns tiles 1 and 3; if they are one whole group use a tile from a bigger group instead
  const sameGroup = tile.type === 'PROPERTY' && location.groups.find((g) => g.id === tile.groupId)!.tileIds.length === 2;
  const target = sameGroup ? location.tiles[9] : tile;
  const s2 = engine.getState();
  engine.setState({ ...s2, players: s2.players.map((p, i) => (i ? p : { ...p, positionIndex: target.index })), properties: { ...s2.properties, [target.id]: { ...s2.properties[target.id], ownerId: 'p0' } } });
  assert.equal(engine.dispatch('p0', { type: 'BUILD_HOUSE', tileId: target.id, commandId: 'a' }).ok, true);
  assert.equal(engine.dispatch('p0', { type: 'BUILD_HOUSE', tileId: target.id, commandId: 'b' }).ok, false);
});

await test('every language has every message with the same placeholders', () => {
  const slots = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  const base = LOCALES.vi.messages;
  for (const [code, { messages }] of Object.entries(LOCALES)) {
    for (const key of Object.keys(base) as (keyof typeof base)[]) {
      assert.ok(messages[key], `${code} is missing ${key}`);
      assert.equal(slots(messages[key]), slots(base[key]), `${code}.${key} has different placeholders`);
    }
  }
});

await test('hints fit the moment', () => {
  const session = createOfflineSession(config('vn_provinces', 'festival', 2), LOCATION_PACK_REGISTRY.vn_provinces, bots(2).map((p, i) => ({ ...p, isBot: i > 0 })), { seed: 5, fixedRate: 1e6, selfId: 'p0' });
  const view = { ...session.view.get(), idle: true, stage: null };
  const { location } = view;
  const group = location.groups.find((g) => g.tileIds.length === 3)!;
  const [a, b, c] = group.tileIds;
  const give = (owners: Record<string, string>) => Object.fromEntries(Object.entries(view.state.properties).map(([id, p]) => [id, { ...p, ownerId: owners[id] ?? null }]));
  const ids = (state: object) => hintsFor({ ...view, state: { ...view.state, ...state } }, translator('vi'), () => true).map((h) => h.key);
  const offer = { phase: 'WAITING_DECISION', pendingDecision: { type: 'BUY_OR_DECLINE', playerId: 'p0', tileId: c, price: 100 } };
  assert.deepEqual(ids({ phase: 'PRE_ROLL', activePlayerId: 'p0', properties: give({}) }), ['hintRoll']);
  assert.ok(ids({ ...offer, activePlayerId: 'p0', properties: give({}) }).includes('hintBuy'));
  assert.ok(ids({ ...offer, activePlayerId: 'p0', properties: give({ [a]: 'p0', [b]: 'p0' }) }).includes('hintBuyLast'));
  assert.ok(ids({ ...offer, activePlayerId: 'p0', properties: give({ [a]: 'p1', [b]: 'p1' }) }).includes('hintBlock'));
  assert.ok(ids({ phase: 'PRE_ROLL', activePlayerId: 'p0', properties: give({ [a]: 'p0', [b]: 'p0', [c]: 'p1' }) }).includes('hintTrade'));
  const full = { ...view.state, properties: give({ [a]: 'p0', [b]: 'p0', [c]: 'p0' }) };
  assert.deepEqual(fullSets(full, location, 'p0'), [group.id]);
  assert.equal(setsToWin(full), 3);
  assert.ok(ids(full).includes('hintBuild'));
  session.dispose();
});

await test('the loading screen waits only for a fast connection, and never past its limit', () => {
  assert.equal(worthWaiting(500, 1000, 0, 0), true, 'too early to judge');
  assert.equal(worthWaiting(500, 2500, 6e6, 12e6), true, 'done at 4.5 s');
  assert.equal(worthWaiting(500, 2500, 5e5, 12e6), false, 'would take 48 s');
  assert.equal(worthWaiting(500, 2500, 0, 12e6), false, 'nothing arrives');
  assert.equal(worthWaiting(500, 9500, 11.9e6, 12e6), false, 'limit reached');
});

await test('the wardrobe pictures match the clothes', () => {
  assert.equal(art.source, wardrobeSource(), 'Clothes changed: open the game on the development server and run "await __wardrobe()" in the browser console');
});

await test('shortcuts ignore typing and work on every keyboard layout', () => {
  const press = (key: string, code: string, extra = {}) => ({ key, code, ctrlKey: false, metaKey: false, altKey: false, ...extra });
  assert.equal(keyOf(press('A', 'KeyA')), 'a');
  assert.equal(keyOf(press(' ', 'Space')), 'space');
  assert.equal(keyOf(press('?', 'Slash')), '?');
  assert.equal(keyOf(press('ArrowLeft', 'ArrowLeft')), 'arrowleft');
  assert.equal(keyOf(press('ㅁ', 'KeyA')), 'a', 'Korean layout');
  assert.equal(keyOf(press('Process', 'KeyT')), 't', 'input method');
  for (const letter of 'atlsqecmfxy') assert.equal(keyOf(press(letter, `Key${letter.toUpperCase()}`)), letter, 'small letters, without Caps Lock');
  // UniKey: the second letter arrives as the changed first one, or only as a typed character.
  assert.equal(keyOf(press('â', '')), 'a');
  assert.deepEqual([...'âáàãêđấ'].map(keyBehind), ['a', 's', 'f', 'x', 'e', 'd', 's']);
  assert.equal(keyOf(press('Unidentified', '')), null);
  assert.equal(keyOf(press('Unidentified', '', { keyCode: 65 })), 'a');
  assert.equal(keyTyped({ key: 't', charCode: 116, ctrlKey: false, metaKey: false, altKey: false }), 't');
  assert.equal(keyTyped({ key: 't', charCode: 116, ctrlKey: false, metaKey: false, altKey: false }, { tagName: 'INPUT', type: 'text' }), null);
  assert.equal(keyOf(press('t', 'KeyT', { ctrlKey: true })), null);
  assert.equal(keyOf(press('t', 'KeyT'), { tagName: 'INPUT', type: 'text' }), null);
  assert.equal(keyOf(press('t', 'KeyT'), { tagName: 'INPUT', type: 'range' }), 't');
});

await test('every card is translated', () => {
  for (const pack of Object.values(LOCATION_PACK_REGISTRY)) {
    for (const card of pack.decks.flatMap((d) => d.cards)) {
      assert.ok(CONTENT.get(card.title.en), card.title.en);
      assert.ok(CONTENT.get(card.body.en), card.body.en);
    }
  }
});

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);

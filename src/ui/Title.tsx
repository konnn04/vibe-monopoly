import React, { useEffect, useMemo, useState } from 'react';
import { encodeLook, FIRST_LOOK } from '../character/look';
import { imageUrl } from '../game/assets';
import { play, setMusic } from '../game/audio';
import { SEAT_COLORS } from '../game/colors';
import { discord, inDiscord, inviteFriends, startDiscord } from '../game/discord';
import { event, holidayMusic, packOpen, useHoliday } from '../game/events';
import { createRoom, enterTable, forgetSeat, joinRoom, leaveRoom, online, resume, roomAction, savedSeat, watchTable } from '../game/online';
import { changedRules, HouseRules, houseOf } from '../game/rules';
import { settings } from '../game/settings';
import { useStore } from '../game/store';
import { MessageKey } from '../i18n';
import { BOT_NAMES, LOCATION_PACK_REGISTRY, TOKEN_CATALOGUE } from '../packages/game-content';
import { holidayOfPack, packsOfHoliday } from '../packages/game-content/holidays';
import { loadCustomAvatarDataUrl, saveCustomAvatarDataUrl } from '../packages/game-client/storage';
import { CLASSIC_RULESET, DEFAULT_RULES_OPTIONS } from '../packages/game-core/engine';
import { SeededRandomSource } from '../packages/game-core/rng';
import { BotDifficulty, GameConfig, GameState, LocaleCode, PlayerSetupInput } from '../packages/game-core/types';
import { BoardView } from './BoardView';
import { MapArt, MapPicker } from './MapPicker';
import { HowTo, LanguagePicker, SettingsForm } from './Panels';
import { PhotoEditor } from './PhotoEditor';
import { PlaceSelect } from './PlaceSelect';
import { RulesNote, RulesSheet } from './Rules';
import { Select } from './Select';
import { Button, Choice, Face, Icon, Sheet, tokenImage, useT } from './shared';
import { Model } from './Theater';
import { Wardrobe } from './Wardrobe';

export interface Setup {
  name: string;
  tokenId: string;
  usePhoto: boolean;
  players: number;
  pack: string;
  rules: 'classic' | 'festival';
  difficulty: BotDifficulty;
  rounds: 20 | 35 | 80;
  skin: 'diamond_isometric' | 'classic_square' | 'festival_night';
  house: HouseRules;
}

const KEY = 'typhu:setup:v2';

/** Choosing a map: some event maps bring their own night scene, and leaving one goes back to daylight. */
function withMap(s: Setup, pack: string): Setup {
  const night = (id: string) => holidayOfPack(id) !== null && LOCATION_PACK_REGISTRY[id]?.defaultBoardSkinId === 'festival_night';
  return { ...s, pack, skin: night(pack) ? 'festival_night' : night(s.pack) ? 'diamond_isometric' : s.skin };
}

export function loadSetup(): Setup {
  const base: Setup = { name: '', tokenId: encodeLook(FIRST_LOOK), usePhoto: false, players: 4, pack: 'vn_provinces', rules: 'festival', difficulty: 'NORMAL', rounds: 20, skin: 'diamond_isometric', house: houseOf(undefined) };
  try {
    const saved = { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    saved.house = houseOf(saved.house);
    if (!saved.tokenId.startsWith('look-')) saved.tokenId = base.tokenId;
    // An event map from a holiday that is over falls back to the usual one.
    return LOCATION_PACK_REGISTRY[saved.pack] && packOpen(saved.pack) ? saved : withMap(saved, base.pack);
  } catch {
    return base;
  }
}

const NICK: Record<LocaleCode, string> = { vi: 'Đại Gia', en: 'Boss', zh: '老板', ja: 'ボス', ko: '보스', es: 'Jefe' };

export function buildMatch(s: Setup, language: LocaleCode, photo: string | null): { config: GameConfig; players: PlayerSetupInput[] } {
  return {
    config: {
      locationPackId: s.pack, rulesetId: s.rules, boardSkinId: s.skin, playerCount: s.players, language,
      rulesOptions: { ...DEFAULT_RULES_OPTIONS, ...s.house, turnLimit: s.rounds },
    },
    players: Array.from({ length: s.players }, (_, i) =>
      i === 0
        ? { id: 'you', seatIndex: 0, name: s.name.trim() || NICK[language], tokenId: s.tokenId, avatarDataUrl: s.usePhoto && photo ? photo : undefined, isBot: false }
        : { id: `bot-${i}`, seatIndex: i as 1, name: BOT_NAMES[i - 1], tokenId: TOKEN_CATALOGUE[i - 1].id, isBot: true, botDifficulty: s.difficulty }
    ),
  };
}

function ErrorLine() {
  const { error } = useStore(online);
  const t = useT();
  if (!error) return null;
  const key = `err_${error}` as MessageKey;
  return <p className="tip bad" role="alert">{t(['ROOM_NOT_FOUND', 'ROOM_FULL', 'ROOM_ALREADY_STARTED', 'SEAT_TOKEN_INVALID', 'KICKED', 'CODE', 'DISCORD'].includes(error) ? key : 'err_GENERIC')}</p>;
}

function Lobby() {
  const { room, playerId } = useStore(online);
  const t = useT();
  const [copied, setCopied] = useState(false);
  if (!room) return null;
  const host = room.hostPlayerId === playerId;
  const me = room.seats.find((s) => s.playerId === playerId);
  const LEVELS: BotDifficulty[] = ['EASY', 'NORMAL', 'HARD'];
  return (
    <div className="lobby">
      <div className="code"><small>{t('roomCode')}</small><strong>{room.code}</strong>
        {inDiscord ? <Button onClick={() => void inviteFriends()}><Icon name="people" /> {t('invite')}</Button> : <Button onClick={() => { void navigator.clipboard?.writeText(room.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); }}><Icon name={copied ? 'check' : 'copy'} /> {t(copied ? 'copied' : 'copyCode')}</Button>}
      </div>
      <p className="hint">{t(inDiscord ? 'discordHint' : 'shareHint')}</p>
      <ul className="seats">
        {room.seats.map((s, i) => (
          <li key={s.playerId} className={s.isBot ? 'bot' : ''}>
            <Face src={s.avatarDataUrl ?? tokenImage(s.tokenId)} color={SEAT_COLORS[i]} size={42} />
            <span><b>{s.name}</b><small>{s.isBot ? t('bot') : s.isHost ? t('host') : t(s.isReady ? 'ready' : 'notReady')}</small></span>
            {host && s.isBot && (
              <button type="button" className="mini" onClick={() => roomAction('room:change-bot-difficulty', { botSeatIndex: i, difficulty: LEVELS[(LEVELS.indexOf(s.botDifficulty) + 1) % 3] })}>
                {t(s.botDifficulty.toLowerCase() as 'easy')}
              </button>
            )}
            {host && !s.isBot && !s.isHost && <button type="button" className="mini" onClick={() => roomAction('room:kick-player', { targetPlayerId: s.playerId })}>{t('kick')}</button>}
          </li>
        ))}
      </ul>
      <RulesNote rules={room.config.rulesOptions} />
      <ErrorLine />
      <div className="row">
        <Button look="ghost" onClick={() => void leaveRoom()}>{t('leaveRoom')}</Button>
        {host
          ? <Button look="red" big onClick={() => roomAction('room:start')}>{t('startMatch')}</Button>
          : <Button look={me?.isReady ? 'plain' : 'jade'} big onClick={() => roomAction('room:toggle-ready')}>{t(me?.isReady ? 'notReady' : 'ready')}</Button>}
      </div>
      {!host && <p className="hint">{t('waitingHost')}</p>}
    </div>
  );
}

/** What is going on at the Discord channel's table, above the room options. */
function DiscordNote() {
  const { status, table } = useStore(discord);
  const t = useT();
  if (status === 'failed') return <div className="resume"><p>{t('err_DISCORD')}</p><div className="row"><Button look="jade" onClick={() => void startDiscord()}>{t('retry')}</Button></div></div>;
  const text = status === 'connecting' ? t('connecting') : table === 'playing' ? t('discordPlaying') : table === 'open' ? t('discordOpen') : t('discordEmpty');
  return <p className="hint" role="status">{text}</p>;
}

/** Today's holiday event and its two maps to pick from. */
function EventNote({ pack, onPick }: { pack: string; onPick: (id: string) => void }) {
  const { holiday, last } = useStore(event);
  const { language } = useStore(settings);
  const t = useT();
  if (!holiday || !last) return null;
  const own = packsOfHoliday(holiday).map((id) => LOCATION_PACK_REGISTRY[id]);
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(last);
  return (
    <div className="event">
      <img src={imageUrl(`tiles/${own[0].tiles[23].visualKey}`)} alt="" />
      <p><b>{t.text(own[0].title)}</b><small>{t('eventUntil', { date })}</small></p>
      <Choice label={t('eventPick')} value={pack} onChange={onPick} options={own.map((p) => ({ value: p.id, label: t('tilesCount', { n: p.tiles.length }) }))} />
    </div>
  );
}

/** The menu shows one thing at a time: play, then how, then the match, and its finer options only when asked for. */
type Page = 'home' | 'how' | 'solo' | 'create' | 'join' | 'options';

export function Title({ onPlay }: { onPlay: (config: GameConfig, players: PlayerSetupInput[]) => void }) {
  const t = useT();
  const { language } = useStore(settings);
  const { room, busy } = useStore(online);
  const [setup, setSetup] = useState(loadSetup);
  const [photo, setPhoto] = useState<string | null>(null);
  const [page, setPage] = useState<Page>(inDiscord ? 'how' : 'home');
  /** The match page to go back to from the options. */
  const [match, setMatch] = useState<'solo' | 'create'>('solo');
  const [sheet, setSheet] = useState<'wardrobe' | 'map' | 'photo' | 'settings' | 'howTo' | 'rules' | null>(null);
  const [code, setCode] = useState('');
  const [old, setOld] = useState(() => (inDiscord ? null : savedSeat()));
  const dc = useStore(discord);
  const [wide, setWide] = useState(innerWidth > 900);

  useEffect(() => { void loadCustomAvatarDataUrl().then((v) => v && setPhoto(v)); }, []);
  // The Discord picture stands in until they choose a photo of their own.
  useEffect(() => { if (dc.avatar) setPhoto((mine) => mine ?? dc.avatar); }, [dc.avatar]);
  // In Discord everyone in the channel shares one table: sit down as soon as there is one, or go back to your seat.
  useEffect(() => {
    if (dc.status !== 'ready' || room) return;
    let here = true;
    void watchTable().then((seated) => {
      if (here && !discord.get().left && !online.get().busy && !online.get().room && (seated || discord.get().table === 'open')) void enterTable(who());
    });
    return () => { here = false; };
  }, [dc.status, dc.table, room === null]);
  useEffect(() => { const on = () => setWide(innerWidth > 900); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);

  const change = (patch: Partial<Setup>) => setSetup((s) => {
    const next = { ...s, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });

  const { holiday } = useStore(event);
  useEffect(() => { if (!packOpen(setup.pack)) pickMap('vn_provinces'); }, [holiday]);

  const pickMap = (pack: string) => change(withMap(setup, pack));

  const packId = room?.config.locationPackId ?? setup.pack;
  const festive = useHoliday(packId);
  useEffect(() => { setMusic(holidayMusic(festive) ?? 'bgm-title'); }, [festive]);
  const skin = room?.config.boardSkinId ?? setup.skin;
  const location = LOCATION_PACK_REGISTRY[packId];
  const preview = useMemo<GameState>(() => {
    const m = buildMatch({ ...setup, pack: packId, skin: skin as Setup['skin'] }, language, photo);
    return CLASSIC_RULESET.createInitialState({ roomCode: '', config: m.config, players: m.players, initialSeed: 1 }, location, new SeededRandomSource(1));
  }, [packId, skin, setup.players, setup.tokenId, setup.house]);

  const who = () => {
    const p = buildMatch(setup, language, photo).players[0];
    return { playerName: dc.name || p.name, tokenId: p.tokenId, avatarDataUrl: p.avatarDataUrl };
  };
  const openRoom = () => {
    const options = { locationPackId: setup.pack, rulesetId: setup.rules, boardSkinId: setup.skin, playerCount: setup.players, language, rulesOptions: { ...setup.house, turnLimit: setup.rounds } };
    void (dc.ticket ? enterTable(who(), options) : createRoom(who(), options));
  };
  /** Inside Discord a room only makes sense once signed in, and not while the channel's match is on. */
  const blocked = inDiscord && (dc.status !== 'ready' || dc.table === 'playing');
  const background = imageUrl('ui/title-background');
  const logo = imageUrl('ui/logo');
  const bots = match === 'solo';
  /** The square board stands on a table, with nothing around it. */
  const surroundings = setup.skin !== 'classic_square';
  const go = (to: Page) => {
    void play('ui-click');
    online.set({ ...online.get(), error: null });
    if (to === 'solo' || to === 'create') setMatch(to);
    setPage(to);
  };
  const back: Record<Page, Page> = { home: 'home', how: 'home', solo: 'how', create: 'how', join: 'how', options: match };
  const heading: Partial<Record<Page, MessageKey>> = { solo: 'tabSolo', create: 'createRoom', join: 'joinRoom', options: 'matchOptions' };
  const title = room ? undefined : heading[page];
  const level = t(setup.difficulty.toLowerCase() as 'easy');
  const length = t(setup.rounds === 20 ? 'lengthShort' : setup.rounds === 35 ? 'lengthMedium' : 'lengthLong', { n: setup.rounds });
  const changed = changedRules(setup.house).length;
  const yourName = !inDiscord && <label className="name"><span>{t('yourName')}</span><input value={setup.name} maxLength={16} placeholder={NICK[language]} onChange={(e) => change({ name: e.target.value })} /></label>;
  const matchPage = (
    <>
      {yourName}
      <EventNote pack={setup.pack} onPick={pickMap} />
      <button type="button" className="map-button" onClick={() => { void play('ui-click'); setSheet('map'); }} aria-haspopup="dialog">
        <MapArt pack={LOCATION_PACK_REGISTRY[setup.pack]} />
        <span className="select-text"><small>{t('map')}</small><b>{t.text(LOCATION_PACK_REGISTRY[setup.pack].title)}</b><small>{t('tilesCount', { n: LOCATION_PACK_REGISTRY[setup.pack].tiles.length })}</small></span>
        <Icon name="down" />
      </button>
      <button type="button" className="map-button more-button" onClick={() => go('options')}>
        <Icon name="gear" />
        <span className="select-text"><b>{t('matchOptions')}</b><small>{[t('seatsCount', { n: setup.players }), bots && level, length, changed > 0 && t('rulesChanged', { n: changed })].filter(Boolean).join(' · ')}</small></span>
        <Icon name="down" />
      </button>
    </>
  );
  const options = (
    <div className="options">
      <Select label={t('players')} icon={<Icon name="people" />} value={setup.players} onChange={(players) => change({ players })}
        options={[2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: t('seatsCount', { n }), note: bots ? t('botsCount', { n: n - 1 }) : undefined }))} />
      {bots && <Select label={t('difficulty')} icon={<Icon name="brain" />} value={setup.difficulty} onChange={(difficulty) => change({ difficulty })}
        options={[{ value: 'EASY', label: t('easy') }, { value: 'NORMAL', label: t('normal') }, { value: 'HARD', label: t('hard') }]} />}
      <Select label={t('length')} icon={<Icon name="clock" />} value={setup.rounds} onChange={(rounds) => change({ rounds })}
        options={[{ value: 20, label: t('lengthShort', { n: 20 }) }, { value: 35, label: t('lengthMedium', { n: 35 }) }, { value: 80, label: t('lengthLong', { n: 80 }) }]} />
      <Select label={t('mode')} icon={<Icon name="book" />} value={setup.rules} onChange={(rules) => change({ rules })}
        options={[{ value: 'festival', label: t('modeFestival'), note: t('modeFestivalHint') }, { value: 'classic', label: t('modeClassic'), note: t('modeClassicHint') }]} />
      <Select label={t('theme')} icon={<Icon name="sun" />} value={setup.skin} onChange={(s) => change({ skin: s })}
        options={[{ value: 'diamond_isometric', label: t('themeDay') }, { value: 'festival_night', label: t('themeNight') }, { value: 'classic_square', label: t('themeSquare') }]} />
      {surroundings && <PlaceSelect />}
      <button type="button" className={`map-button rules-button ${bots !== surroundings ? "half" : ""}`} onClick={() => { void play('ui-click'); setSheet('rules'); }} aria-haspopup="dialog">
        <Icon name="gear" />
        <span className="select-text"><small>{t('houseRules')}</small><b>{changed ? t('rulesChanged', { n: changed }) : t('rulesUsual')}</b></span>
        <Icon name="down" />
      </button>
    </div>
  );

  return (
    <div className="title" style={background ? { backgroundImage: `url("${background}")` } : undefined}>
      {!background && wide && (
        <BoardView key={`${packId}-${skin}-${setup.players}`} location={location} state={preview} insets={{ top: 30, right: 470, bottom: 30, left: 250 }} still={sheet === 'wardrobe' || sheet === 'photo'} onReady={() => undefined} />
      )}
      <section className="hero">
        <Model look={setup.tokenId} />
        {!room && <Button look="gold" onClick={() => setSheet('wardrobe')}><Icon name="shirt" />{t('dressUp')}</Button>}
      </section>
      <main className="setup">
        {title ? (
          <div className="setup-head sub">
            <button type="button" aria-label={t('back')} onClick={() => go(back[page])}><Icon name="down" /></button>
            <h1>{t(title)}</h1>
          </div>
        ) : (
          <div className="setup-head">
            {logo ? <img className="logo" src={logo} alt={t('gameName')} /> : <h1>{t('gameName')}</h1>}
            <p>{t('tagline')}</p>
          </div>
        )}
        <div className="setup-body">
          {room ? <Lobby /> : page === 'home' || page === 'how' ? (
            <>
              {old && (
                <div className="resume"><p>{t('reconnectTitle', { code: old.roomCode })}</p>
                  <div className="row"><Button onClick={() => { forgetSeat(); setOld(null); }}>{t('dismiss')}</Button><Button look="jade" disabled={busy} onClick={() => void resume().then((ok) => { if (!ok) setOld(savedSeat()); })}>{t('reconnect')}</Button></div>
                </div>
              )}
              {inDiscord && <DiscordNote />}
              <ErrorLine />
              {page === 'home' ? <Button look="red" big onClick={() => go('how')}>{t('play')}</Button> : (
                <div className="ways">
                  <button type="button" onClick={() => go('solo')}><Icon name="brain" /><b>{t('tabSolo')}</b></button>
                  {/* In Discord the channel has one table: sit down at it, or set one up. */}
                  <button type="button" disabled={busy || blocked} onClick={() => (inDiscord && dc.table === 'open' ? openRoom() : go('create'))}><Icon name="people" /><b>{t(busy ? 'connecting' : inDiscord && dc.table === 'open' ? 'joinRoom' : 'createRoom')}</b></button>
                  {!inDiscord && <button type="button" onClick={() => go('join')}><Icon name="arrow" /><b>{t('joinRoom')}</b></button>}
                </div>
              )}
            </>
          ) : page === 'options' ? options : page === 'join' ? (
            <form className="join" id="join" onSubmit={(e) => { e.preventDefault(); void joinRoom(who(), code); }}>
              {yourName}
              <label><span>{t('roomCodeHint')}</span><input inputMode="numeric" autoFocus value={code} maxLength={6} placeholder="000000" onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
              <ErrorLine />
            </form>
          ) : <>{matchPage}{page === 'create' && <ErrorLine />}</>}
        </div>
        {title && (
          <div className="setup-foot">
            {page === 'solo' && <Button look="red" big onClick={() => { const m = buildMatch({ ...setup, name: dc.name || setup.name }, language, photo); onPlay(m.config, m.players); }}>{t('startMatch')}</Button>}
            {page === 'create' && <Button look="red" big disabled={busy || blocked} onClick={openRoom}>{t(busy ? 'connecting' : 'createRoom')}</Button>}
            {page === 'join' && <button type="submit" form="join" className="btn red big" disabled={busy || code.length !== 6}>{t(busy ? 'connecting' : 'joinRoom')}</button>}
            {page === 'options' && <Button look="jade" big onClick={() => go(match)}>{t('done')}</Button>}
          </div>
        )}
        <nav>
          <LanguagePicker />
          <button type="button" onClick={() => setSheet('howTo')}><Icon name="help" />{t('howTo')}</button>
          <button type="button" onClick={() => setSheet('settings')}><Icon name="gear" />{t('settings')}</button>
        </nav>
      </main>
      {sheet === 'wardrobe' && <Wardrobe tokenId={setup.tokenId} photo={photo} usePhoto={setup.usePhoto} onClose={() => setSheet(null)}
        onSave={(tokenId, usePhoto) => { void play('buy', 1.1, 0.7); change({ tokenId, usePhoto }); setSheet(null); }}
        onPhoto={(tokenId) => { change({ tokenId }); setSheet('photo'); }} />}
      {sheet === 'map' && <MapPicker value={setup.pack} onClose={() => setSheet(null)} onPick={(pack) => { void play('ui-click'); pickMap(pack); setSheet(null); }} />}
      {sheet === 'rules' && <RulesSheet value={setup.house} onChange={(house) => change({ house })} onClose={() => setSheet(null)} />}
      {sheet === 'photo' && <PhotoEditor onClose={() => setSheet(null)} onSave={(url) => { setPhoto(url); void saveCustomAvatarDataUrl('user_custom_avatar', url); change({ usePhoto: true }); setSheet(null); }} />}
      {sheet === 'settings' && <Sheet title={t('settings')} onClose={() => setSheet(null)}><SettingsForm /></Sheet>}
      {sheet === 'howTo' && <Sheet title={t('howTo')} onClose={() => setSheet(null)} wide><HowTo /></Sheet>}
    </div>
  );
}

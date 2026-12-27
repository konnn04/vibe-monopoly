import React, { useCallback, useEffect, useState } from 'react';
import { getStudio } from '../character/studio';
import { unlockAudio } from '../game/audio';
import { followRotation } from '../game/fullscreen';
import { closeSession, leaveRoom, online, roomAction } from '../game/online';
import { createOfflineSession, GameSession } from '../game/session';
import { settings } from '../game/settings';
import { useStore } from '../game/store';
import { LOCATION_PACK_REGISTRY } from '../packages/game-content';
import { GameConfig, PlayerId, PlayerSetupInput } from '../packages/game-core/types';
import { Game } from './Game';
import { tokenImage } from './shared';
import { Title } from './Title';
import { VersionTag } from './Version';

interface Local { id: number; session: GameSession; config: GameConfig; players: PlayerSetupInput[] }
let matchId = 0;

export function App() {
  const [local, setLocal] = useState<Local | null>(null);
  const net = useStore(online);
  const { language, reduceMotion, lowGraphics } = useStore(settings);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.classList.toggle('calm', reduceMotion);
  }, [language, reduceMotion]);

  useEffect(() => {
    try { getStudio().low = lowGraphics; } catch (error) { console.warn(error); }
  }, [lowGraphics]);

  useEffect(() => followRotation(), []);

  useEffect(() => {
    const unlock = () => unlockAudio();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    return () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  }, []);

  const startLocal = useCallback((config: GameConfig, players: PlayerSetupInput[]) => {
    setLocal((old) => {
      old?.session.dispose();
      return { id: ++matchId, config, players, session: createOfflineSession(config, LOCATION_PACK_REGISTRY[config.locationPackId], players) };
    });
  }, []);

  if (net.session) {
    const { session, room } = net;
    const avatar = (id: PlayerId) => {
      const seat = room?.seats.find((s) => s.playerId === id);
      return seat?.avatarDataUrl ?? tokenImage(seat?.tokenId ?? session.view.get().state.players.find((p) => p.id === id)?.tokenId ?? '');
    };
    const host = room?.hostPlayerId === net.playerId;
    const finished = session.view.get().finished;
    return (
      <><VersionTag playing /><Game key={keyOf(session)} session={session} avatar={avatar}
        onQuit={() => (finished || session.view.get().finished ? closeSession() : void leaveRoom())}
        onRestart={host && room?.status === 'RESULT' ? () => void roomAction('room:start') : undefined} /></>
    );
  }
  if (local) {
    const avatar = (id: PlayerId) => {
      const p = local.players.find((x) => x.id === id);
      return p?.avatarDataUrl ?? tokenImage(p?.tokenId ?? '');
    };
    return (
      <><VersionTag playing /><Game key={local.id} session={local.session} avatar={avatar}
        onQuit={() => { local.session.dispose(); setLocal(null); }}
        onRestart={() => startLocal(local.config, local.players)} /></>
    );
  }
  return <><Title onPlay={startLocal} /><VersionTag playing={false} /></>;
}

const keys = new WeakMap<GameSession, number>();
function keyOf(session: GameSession): number {
  if (!keys.has(session)) keys.set(session, ++matchId);
  return keys.get(session)!;
}

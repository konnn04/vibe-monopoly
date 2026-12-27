import React, { useEffect, useRef, useState } from 'react';
import { useHoliday } from '../game/events';
import { settings } from '../game/settings';
import { useStore } from '../game/store';
import { GameState, LocationPack } from '../packages/game-core/types';
import { BoardLabels, BoardScene, Insets } from '../three/BoardScene';
import { Translator, useT } from './shared';

const labelsFor = (t: Translator): BoardLabels => ({
  name: (tile) => t.text(tile.name),
  price: (n) => t.money(n),
  rent: (n) => t('tagRent', { amount: t.money(n) }),
  dice: (n) => t('rentDice', { n }),
  fee: (n) => `${n > 0 ? '+' : '−'}${t.money(Math.abs(n))}`,
  mortgaged: t('tagMortgaged'),
});

interface Props {
  location: LocationPack;
  /** Only the first value is used to build the board; later changes come through BoardScene.sync. */
  state: GameState;
  insets: Insets;
  onReady: (board: BoardScene) => void;
  onGone?: () => void;
  onUserCamera?: (moved: boolean) => void;
  /** Keeps the last picture on screen without drawing new ones. */
  still?: boolean;
}

/** Hosts the 3D board. Remount it (with a key) to change map or theme. */
export function BoardView({ location, state, insets, onReady, onGone, onUserCamera, still = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const [failed, setFailed] = useState(false);
  const t = useT();
  const s = useStore(settings);
  const holiday = useHoliday(location.id);
  const latest = useRef({ insets, t, s, holiday });
  latest.current = { insets, t, s, holiday };

  useEffect(() => {
    let alive = true;
    // A fresh canvas each time: a WebGL context cannot be reused after dispose.
    const canvas = document.createElement('canvas');
    host.current!.append(canvas);
    const observer = new ResizeObserver(() => scene.current?.resize());
    BoardScene.create(canvas, location, state, labelsFor(latest.current.t))
      .then((board) => {
        if (!alive) return board.dispose();
        scene.current = board;
        const { insets: i, s: o } = latest.current;
        board.setLabels(labelsFor(latest.current.t));
        board.setOptions({ follow: o.followCam, low: o.lowGraphics, calm: o.reduceMotion });
        board.setPlace(o.place);
        board.setHoliday(latest.current.holiday);
        board.setWeather(o.weather);
        board.sync(state);
        state.players.forEach((p) => board.wear(p.id, p.tokenId));
        board.setInsets(i);
        board.onUserCamera = onUserCamera;
        board.start();
        observer.observe(canvas);
        canvas.classList.add('ready');
        if (import.meta.env.DEV) Object.assign(window, { __board: board });
        onReady(board);
      })
      .catch((error) => {
        console.error(error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      observer.disconnect();
      onGone?.();
      scene.current?.dispose();
      scene.current = null;
      canvas.remove();
    };
  }, []);

  useEffect(() => scene.current?.setLabels(labelsFor(t)), [s.language]);
  useEffect(() => scene.current?.setOptions({ follow: s.followCam, low: s.lowGraphics, calm: s.reduceMotion }), [s.followCam, s.lowGraphics, s.reduceMotion]);
  useEffect(() => scene.current?.setPlace(s.place), [s.place]);
  useEffect(() => scene.current?.setHoliday(holiday), [holiday]);
  useEffect(() => { if (scene.current) scene.current.still = still; }, [still]);
  useEffect(() => scene.current?.setWeather(s.weather), [s.weather]);
  useEffect(() => scene.current?.setInsets(insets), [insets.top, insets.right, insets.bottom, insets.left]);

  const looks = state.players.map((p) => p.tokenId).join();
  useEffect(() => state.players.forEach((p) => scene.current?.wear(p.id, p.tokenId)), [looks]);

  return <div ref={host} className="board">{failed && <p className="board-failed">WebGL</p>}</div>;
}

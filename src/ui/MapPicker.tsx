import React, { useState } from 'react';
import { imageUrl } from '../game/assets';
import { play } from '../game/audio';
import { openPacks } from '../game/events';
import { LOCATION_PACK_REGISTRY } from '../packages/game-content';
import { holidayOfPack } from '../packages/game-content/holidays';
import { LocationPack } from '../packages/game-core/types';
import { createLayout } from '../three/layout';
import { Button, Sheet, useT } from './shared';

/** The real board seen from above, drawn from the map's own tiles. */
export function MapArt({ pack }: { pack: LocationPack }) {
  const { spots, half } = createLayout(pack.tiles.length, true);
  const r = half + 0.4;
  return (
    <svg className="map-art" viewBox={`${-r * 1.42} ${-r * 0.82} ${r * 2.84} ${r * 1.64}`} aria-hidden="true">
      <g transform="scale(1 .56) rotate(45)">
        <rect x={-r} y={-r + 0.9} width={r * 2} height={r * 2} rx="1.2" fill="#8a4f2a" />
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx="1.2" fill="#c98a4f" />
        <rect x={-half} y={-half} width={half * 2} height={half * 2} rx=".8" fill="#a5d86f" />
        {spots.map((s) => {
          const tile = pack.tiles[s.index];
          const color = tile.type === 'PROPERTY' ? pack.groups.find((g) => g.id === tile.groupId)?.colorHex ?? '#fff' : s.corner ? '#ffd873' : '#fff6e2';
          return <rect key={s.index} x={s.x - s.w / 2 + 0.09} y={s.z - s.d / 2 + 0.09} width={s.w - 0.18} height={s.d - 0.18} rx=".3" fill={color} />;
        })}
        <circle r={half * 0.26} fill="#62c3cf" /><circle r={half * 0.13} fill="#a5d86f" />
      </g>
    </svg>
  );
}

export function MapPicker({ value, onPick, onClose }: { value: string; onPick: (id: string) => void; onClose: () => void }) {
  const t = useT();
  const [id, setId] = useState(value);
  const packs = openPacks();
  const pack = LOCATION_PACK_REGISTRY[id];
  const sights = [...new Set(pack.tiles.filter((x) => x.type === 'PROPERTY').map((x) => x.visualKey))].slice(0, 6);
  return (
    <Sheet title={t('chooseMap')} onClose={onClose} className="map-sheet">
      <div className="map-list" role="radiogroup" aria-label={t('map')}>
        {packs.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === id} className={p.id === id ? 'on' : ''} onClick={() => { void play('ui-click'); setId(p.id); }} onDoubleClick={() => onPick(p.id)}>
            {holidayOfPack(p.id) && <em>{t('eventBadge')}</em>}<MapArt pack={p} /><b>{t.text(p.title)}</b><small>{t('tilesCount', { n: p.tiles.length })}</small>
          </button>
        ))}
      </div>
      <div className="map-foot">
        <div><b>{t.text(pack.title)}</b><small>{t('tilesCount', { n: pack.tiles.length })} · {t('mapGroups', { n: pack.groups.filter((g) => pack.tiles.some((x) => x.type === 'PROPERTY' && x.groupId === g.id)).length })}</small></div>
        <span className="sights">{sights.map((k) => <img key={k} src={imageUrl(`tiles/${k}`)} alt="" />)}</span>
        <Button look="red" big onClick={() => onPick(id)}>{t('useMap')}</Button>
      </div>
    </Sheet>
  );
}

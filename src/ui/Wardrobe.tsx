import React, { useEffect, useMemo, useState } from 'react';
import { play } from '../game/audio';
import { COUNTS, decodeLook, DYES, encodeLook, ItemSlot, Look, randomLook, SKINS, Slot } from '../character/look';
import { thumbnail } from '../character/studio';
import { MessageKey } from '../i18n';
import { itemNames } from '../i18n/outfit';
import { Model, Part } from './Theater';
import { Button, Choice, Icon, Sheet, useT } from './shared';

interface Tab { slot: ItemSlot; label: MessageKey; part: Part; dyes: readonly Slot[] }
const TABS: readonly Tab[] = [
  { slot: 'hair', label: 'tabSkin', part: 'head', dyes: ['hairC'] },
  { slot: 'top', label: 'tabTop', part: 'top', dyes: ['topC', 'topC2'] },
  { slot: 'bottom', label: 'tabBottom', part: 'legs', dyes: ['bottomC'] },
  { slot: 'shoes', label: 'tabShoes', part: 'feet', dyes: ['shoesC'] },
  { slot: 'hat', label: 'tabHat', part: 'head', dyes: ['hatC'] },
  { slot: 'face', label: 'tabFace', part: 'head', dyes: ['faceC'] },
  { slot: 'neck', label: 'tabNeck', part: 'back', dyes: ['neckC'] },
  { slot: 'ring', label: 'tabRing', part: 'hand', dyes: ['ringC'] },
];

/** Pictures are taken one at a time, so opening a tab never freezes the screen. */
const jobs: (() => void)[] = [];
let working = false;
function work(): void {
  const job = jobs.shift();
  if (!job) { working = false; return; }
  job();
  setTimeout(work, 0);
}
function Thumb({ slot, item }: { slot: ItemSlot; item: number }) {
  const [src, setSrc] = useState(() => thumbnail(slot, item, true));
  useEffect(() => {
    if (src) return;
    const job = () => setSrc(thumbnail(slot, item));
    jobs.push(job);
    if (!working) { working = true; setTimeout(work, 0); }
    return () => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); };
  }, []);
  return src ? <img src={src} alt="" draggable={false} /> : <span className="thumb-wait" />;
}

function Swatches({ label, colors, value, onChange }: { label: string; colors: readonly string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {colors.map((c, i) => <button key={c} type="button" role="radio" aria-checked={i === value} aria-label={`${label} ${i + 1}`} className={i === value ? 'on' : ''} style={{ background: c }} onClick={() => { void play('ui-click', 1.2, 0.5); onChange(i); }} />)}
      </div>
    </div>
  );
}

export function Wardrobe({ tokenId, photo, usePhoto, onSave, onPhoto, onClose }: {
  tokenId: string; photo: string | null; usePhoto: boolean;
  onSave: (tokenId: string, usePhoto: boolean) => void;
  onPhoto: (tokenId: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [past, setPast] = useState<Look[]>([decodeLook(tokenId)]);
  const [tab, setTab] = useState(TABS[1]);
  const [whole, setWhole] = useState(true);
  const [showPhoto, setShowPhoto] = useState(usePhoto && !!photo);
  const look = past[past.length - 1];
  const code = encodeLook(look);
  const names = useMemo(() => itemNames(tab.slot, t.lang), [tab, t.lang]);
  const change = (patch: Partial<Look>) => setPast((p) => [...p.slice(-40), { ...p[p.length - 1], ...patch }]);
  const nothing = tab.slot !== 'hair' && names.length && look[tab.slot] === 0 && ['hat', 'face', 'neck', 'ring'].includes(tab.slot);

  return (
    <Sheet title={t('wardrobe')} onClose={onClose} className="wardrobe">
      <div className="w-model">
        <Model look={code} part={whole ? 'all' : tab.part} />
        <small>{t('turnHint')}</small>
        <div className="row">
          <Button onClick={() => { setWhole(true); change(randomLook()); }}><Icon name="dice" />{t('randomOutfit')}</Button>
          <Button disabled={past.length < 2} aria-label={t('undo')} title={t('undo')} onClick={() => setPast((p) => p.slice(0, -1))}><Icon name="undo" /></Button>
        </div>
      </div>
      <div className="w-side">
        <div className="w-tabs" role="tablist">
          {TABS.map((x) => (
            <button key={x.slot} type="button" role="tab" aria-selected={x === tab} className={x === tab ? 'on' : ''} onClick={() => { void play('ui-click'); setTab(x); setWhole(false); }}>{t(x.label)}</button>
          ))}
        </div>
        <div className="w-body" key={tab.slot} role="tabpanel">
          <div className="w-items" role="radiogroup" aria-label={t(tab.label)}>
            {Array.from({ length: COUNTS[tab.slot] }, (_, i) => (
              <button key={i} type="button" role="radio" aria-checked={look[tab.slot] === i} className={look[tab.slot] === i ? 'on' : ''} onClick={() => { void play('ui-click'); setWhole(false); change({ [tab.slot]: i }); }}>
                <Thumb slot={tab.slot} item={i} /><span>{names[i]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={`w-dyes n${(nothing ? 0 : tab.dyes.length) + (tab.slot === 'hair' ? 1 : 0)}`}>
          {tab.slot === 'hair' && <Swatches label={t('skinTone')} colors={SKINS} value={look.skin} onChange={(skin) => { setWhole(false); change({ skin }); }} />}
          {tab.dyes.map((slot, i) => (nothing ? null
            : <Swatches key={slot} label={t(i ? 'color2' : 'color')} colors={DYES} value={look[slot]} onChange={(c) => change({ [slot]: c })} />))}
        </div>
        <footer>
          <div className="w-face"><span>{t('plateFace')}</span>
            <Choice label={t('plateFace')} value={showPhoto ? 'photo' : 'own'} onChange={(v) => { if (v === 'photo' && !photo) onPhoto(code); else setShowPhoto(v === 'photo'); }} options={[{ value: 'own', label: t('faceOwn') }, { value: 'photo', label: t('facePhoto') }]} />
            {showPhoto && <button type="button" className="mini" onClick={() => onPhoto(code)}>{t('photoPick')}</button>}
          </div>
          <Button look="red" big onClick={() => onSave(code, showPhoto)}>{t('wearIt')}</Button>
        </footer>
      </div>
    </Sheet>
  );
}

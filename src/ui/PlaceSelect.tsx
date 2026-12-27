import React from 'react';
import { PlaceId, placeName, PLACES } from '../game/places';
import { settings } from '../game/settings';
import { useStore } from '../game/store';
import { Select } from './Select';
import { Icon, useT } from './shared';

/** Picks what lies around the board. It is this player's own choice, so it can change during a match. */
export function PlaceSelect() {
  const { place } = useStore(settings);
  const t = useT();
  return (
    <Select<PlaceId> label={t('place')} icon={<Icon name="land" />} value={place} onChange={(v) => settings.set({ place: v })}
      options={PLACES.map((id) => ({ value: id, label: t.text(placeName(id)) }))} />
  );
}

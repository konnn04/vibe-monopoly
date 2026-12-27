import React from 'react';
import { changedRules, HouseRules, houseOf } from '../game/rules';
import type { MessageKey } from '../i18n';
import type { RulesOptions } from '../packages/game-core/types';
import { Toggle } from './Panels';
import { Select } from './Select';
import { Button, Sheet, useT } from './shared';

const NAME: Record<keyof HouseRules, MessageKey> = {
  festivalGrowth: 'ruleFestival', bankruptLand: 'ruleBankrupt', auctionOnDecline: 'ruleAuction', sellLand: 'ruleSell',
  allowTrading: 'ruleTrade', startingMoney: 'ruleStart', passGoSalary: 'ruleSalary',
};
const VALUE: Record<string, MessageKey> = { FIXED: 'festFixed', ADD: 'festAdd', DOUBLE: 'festDouble', CREDITOR: 'bankCreditor', FREE: 'bankFree' };

/** Choose the rules of the next match. */
export function RulesSheet({ value, onChange, onClose }: { value: HouseRules; onChange: (rules: HouseRules) => void; onClose: () => void }) {
  const t = useT();
  const set = (patch: Partial<HouseRules>) => onChange({ ...value, ...patch });
  const pick = <K extends 'festivalGrowth' | 'bankruptLand'>(key: K, list: [HouseRules[K], MessageKey][]) => (
    <Select<string> label={t(NAME[key])} value={value[key]} onChange={(v) => set({ [key]: v })} options={list.map(([v, note]) => ({ value: v, label: t(VALUE[v]), note: t(note) }))} />
  );
  const money = (key: 'startingMoney' | 'passGoSalary', list: number[]) => (
    <Select label={t(NAME[key])} value={value[key]} onChange={(v) => set({ [key]: v })} options={list.map((n) => ({ value: n, label: t.money(n) }))} />
  );
  const toggle = (key: 'auctionOnDecline' | 'sellLand' | 'allowTrading', note?: MessageKey) => (
    <div><Toggle label={t(NAME[key])} value={value[key]} onChange={(v) => set({ [key]: v })} />{note && <p className="hint">{t(note)}</p>}</div>
  );
  return (
    <Sheet title={t('houseRules')} onClose={onClose}>
      <div className="settings rules">
        {pick('festivalGrowth', [['FIXED', 'festFixedNote'], ['ADD', 'festAddNote'], ['DOUBLE', 'festDoubleNote']])}
        {pick('bankruptLand', [['CREDITOR', 'bankCreditorNote'], ['FREE', 'bankFreeNote']])}
        {toggle('auctionOnDecline', value.auctionOnDecline ? 'ruleAuctionOn' : 'ruleAuctionOff')}
        {toggle('sellLand', 'ruleSellNote')}
        {toggle('allowTrading')}
        {money('startingMoney', [1000, 1500, 2000, 3000])}
        {money('passGoSalary', [100, 200, 300, 400])}
      </div>
      <div className="row wrap menu-actions">
        <Button look="ghost" disabled={changedRules(value).length === 0} onClick={() => onChange(houseOf(undefined))}>{t('rulesReset')}</Button>
        <Button look="jade" big onClick={onClose}>{t('done')}</Button>
      </div>
    </Sheet>
  );
}

/** The changed rules of this match, so that everyone at the table knows them. Nothing when none were. */
export function RulesNote({ rules }: { rules: Partial<RulesOptions> }) {
  const t = useT();
  const house = houseOf(rules), changed = changedRules(house);
  if (!changed.length) return null;
  const show = (v: HouseRules[keyof HouseRules]) => typeof v === 'number' ? t.money(v) : typeof v === 'boolean' ? t(v ? 'on' : 'off') : t(VALUE[v]);
  return (
    <section className="rules-note">
      <h4>{t('rulesHere')}</h4>
      <dl className="facts">{changed.map((k) => <React.Fragment key={k}><dt>{t(NAME[k])}</dt><dd>{show(house[k])}</dd></React.Fragment>)}</dl>
    </section>
  );
}

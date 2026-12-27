import { DEFAULT_RULES_OPTIONS } from '../packages/game-core/engine';
import type { RulesOptions } from '../packages/game-core/types';

/** The rules players can change before a match. */
export const HOUSE_KEYS = ['festivalGrowth', 'bankruptLand', 'auctionOnDecline', 'sellLand', 'allowTrading', 'startingMoney', 'passGoSalary'] as const;
export type HouseRules = Pick<RulesOptions, (typeof HOUSE_KEYS)[number]>;

export const houseOf = (rules: Partial<RulesOptions> | undefined): HouseRules =>
  Object.fromEntries(HOUSE_KEYS.map((k) => [k, rules?.[k] ?? DEFAULT_RULES_OPTIONS[k]])) as unknown as HouseRules;

/** The ones that differ from the usual rules. */
export const changedRules = (rules: HouseRules): (typeof HOUSE_KEYS)[number][] => HOUSE_KEYS.filter((k) => rules[k] !== DEFAULT_RULES_OPTIONS[k]);

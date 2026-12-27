/**
 * Pure TypeScript Domain Model for Tỷ Phú 2.5D (game-core)
 * Zero dependencies on React, Three.js, NestJS, Express, or Socket.IO.
 *
 * Domain Hierarchy:
 * Game
 *  ├── Room
 *  ├── Player
 *  ├── Board (LocationPack, Tile[], BoardSkin)
 *  ├── Ruleset (Phase, Action, Event, Effect)
 *  ├── Economy (Money, Property, House, Hotel)
 *  ├── Cards
 *  ├── Bot
 *  └── Realtime
 */

export type LocaleCode = 'vi' | 'en' | 'zh' | 'ja' | 'ko' | 'es';
export type LanguageCode = LocaleCode;

/** Vietnamese and English are always authored; other locales fall back to English. */
export interface LocalizedText {
  readonly vi: string;
  readonly en: string;
  readonly zh?: string;
  readonly ja?: string;
  readonly ko?: string;
  readonly es?: string;
}

// ============================================================================
// 1. BRANDED / TYPED IDENTIFIERS
// ============================================================================
export type RoomCode = string;
export type PlayerId = string;
export type SeatIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type TileId = string;
export type PropertyId = string;
export type GroupId = string;
export type CardId = string;
export type DeckId = 'chance' | 'community';
export type CommandId = string;
export type LocationPackId = 'vn_provinces' | 'vn_streets' | 'international' | string;
export type RulesetId = 'classic' | 'festival' | string;
export type BoardSkinId = 'diamond_isometric' | 'classic_square' | string;
export type TokenId = string;

// ============================================================================
// 2. RANDOM SOURCE (DETERMINISTIC RNG ABSTRACTION)
// ============================================================================
export interface RandomSource {
  /** Returns deterministic integer in [min, max] inclusive */
  nextInt(min: number, max: number): number;
  /** Current internal seed state for deterministic snapshots/tests */
  getSeedState(): number;
}

// ============================================================================
// 3. BOARD: LOCATION PACK, TILE DISCRIMINATED UNIONS & BOARD SKIN
// ============================================================================
export interface CurrencyDefinition {
  readonly code: string;
  readonly symbol: string;
  readonly label: LocalizedText;
  readonly displayMultiplier?: number;
}

export interface PropertyGroupDefinition {
  readonly id: GroupId;
  readonly name: LocalizedText;
  readonly colorHex: string;
  readonly accentHex: string;
  readonly tileIds: readonly TileId[];
}

interface BaseTileDefinition {
  readonly id: TileId;
  readonly index: number;
  readonly name: LocalizedText;
  readonly description?: LocalizedText;
  readonly visualKey: string;
  readonly pathNodeId: string;
}

export interface StartTile extends BaseTileDefinition {
  readonly type: 'START';
  readonly salaryBonus?: number;
}

export interface PropertyTile extends BaseTileDefinition {
  readonly type: 'PROPERTY';
  readonly groupId: GroupId;
  readonly price: number;
  /** [base, 1house, 2houses, 3houses, 4houses, hotel] */
  readonly rent: readonly [number, number, number, number, number, number];
  readonly buildingCost: number;
  readonly mortgageValue: number;
}

export interface TransportTile extends BaseTileDefinition {
  readonly type: 'TRANSPORT';
  readonly groupId: GroupId;
  readonly price: number;
  /** Rent by count owned [1, 2, 3, 4] */
  readonly rentByCount: readonly [number, number, number, number];
  readonly mortgageValue: number;
}

export interface UtilityTile extends BaseTileDefinition {
  readonly type: 'UTILITY';
  readonly groupId: GroupId;
  readonly price: number;
  /** Multiplier applied to dice sum for [1 utility, 2 utilities] */
  readonly diceMultipliers: readonly [number, number];
  readonly mortgageValue: number;
}

export interface TaxTile extends BaseTileDefinition {
  readonly type: 'TAX';
  readonly fixedAmount: number;
}

export interface CardTile extends BaseTileDefinition {
  readonly type: 'CARD';
  readonly deckId: DeckId;
}

export interface JailTile extends BaseTileDefinition {
  readonly type: 'JAIL';
}

export interface GoToJailTile extends BaseTileDefinition {
  readonly type: 'GO_TO_JAIL';
  readonly targetJailTileId: TileId;
}

export interface FreeParkingTile extends BaseTileDefinition {
  readonly type: 'FREE_PARKING';
}

export interface FestivalEventTile extends BaseTileDefinition {
  readonly type: 'FESTIVAL_EVENT';
  readonly multiplierBoost: number;
}

export interface IslandTile extends BaseTileDefinition {
  readonly type: 'ISLAND';
  readonly stayTurns: number;
  readonly bailAmount: number;
}

export interface AirportTile extends BaseTileDefinition {
  readonly type: 'AIRPORT';
  readonly travelFee: number;
}

export type TileDefinition =
  | StartTile
  | PropertyTile
  | TransportTile
  | UtilityTile
  | TaxTile
  | CardTile
  | JailTile
  | GoToJailTile
  | FreeParkingTile
  | FestivalEventTile
  | IslandTile
  | AirportTile;

export type OwnableTileDefinition = PropertyTile | TransportTile | UtilityTile;

export interface BoardNode {
  readonly id: string;
  readonly tileIndex: number;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly isCorner: boolean;
  readonly sideIndex: 0 | 1 | 2 | 3;
  readonly tokenAnchors: readonly (readonly [number, number, number])[];
  readonly labelAnchor: readonly [number, number, number];
  readonly buildingAnchor: readonly [number, number, number];
}

export interface BoardLayoutDefinition {
  readonly id: string;
  readonly projection: 'ORTHOGRAPHIC' | 'ISOMETRIC';
  readonly tileCount: number;
  readonly boardRadius: number;
  readonly nodes: readonly BoardNode[];
}

export interface BoardSkin {
  readonly id: BoardSkinId;
  readonly version: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  readonly projection: 'ORTHOGRAPHIC' | 'ISOMETRIC';
  readonly boardRotationY: number;
  readonly cameraElevationDeg: number;
  readonly themePalette: {
    readonly grassHex: string;
    readonly boardTrimHex: string;
    readonly tileSurfaceHex: string;
    readonly cornerSurfaceHex: string;
    readonly waterHex: string;
  };
}

export interface ContentValidationIssue {
  readonly code: string;
  readonly message: string;
  readonly field?: string;
}

export interface ContentValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ContentValidationIssue[];
}

export interface LocationPack {
  readonly id: LocationPackId;
  readonly version: string;
  readonly effectiveDate: string;
  readonly title: LocalizedText;
  readonly subtitle: LocalizedText;
  readonly currency: CurrencyDefinition;
  readonly groups: readonly PropertyGroupDefinition[];
  readonly tiles: readonly TileDefinition[];
  readonly decks: readonly CardDeckDefinition[];
  readonly compatibleRulesets: readonly RulesetId[];
  readonly defaultBoardSkinId: BoardSkinId;
}

// ============================================================================
// 4. CARDS & EFFECTS
// ============================================================================
export type CardEffect =
  | { readonly type: 'GAIN_MONEY'; readonly amount: number }
  | { readonly type: 'PAY_BANK'; readonly amount: number }
  | { readonly type: 'PAY_EACH_PLAYER'; readonly amountPerPlayer: number }
  | { readonly type: 'COLLECT_FROM_EACH_PLAYER'; readonly amountPerPlayer: number }
  | { readonly type: 'MOVE_TO_TILE'; readonly targetTileIndex: number; readonly collectGoSalary: boolean }
  | { readonly type: 'MOVE_STEPS'; readonly steps: number }
  | { readonly type: 'GO_TO_JAIL' }
  | { readonly type: 'HOLD_JAIL_FREE_CARD' }
  | { readonly type: 'REPAIR_BUILDINGS'; readonly perHouse: number; readonly perHotel: number }
  | { readonly type: 'FESTIVAL_CITY_BOOST'; readonly multiplier: number };

export interface CardDefinition {
  readonly id: CardId;
  readonly deckId: DeckId;
  readonly title: LocalizedText;
  readonly body: LocalizedText;
  readonly artKey: string;
  readonly effect: CardEffect;
}

export interface CardDeckDefinition {
  readonly id: DeckId;
  readonly name: LocalizedText;
  readonly cards: readonly CardDefinition[];
}

export interface CardDeckRuntime {
  readonly deckId: DeckId;
  readonly drawPile: readonly CardId[];
  readonly discardPile: readonly CardId[];
}

// ============================================================================
// 5. ECONOMY: MONEY, PROPERTY, HOUSE, HOTEL & LEDGER
// ============================================================================
export type MoneyAmount = number; // Strictly integer

export interface PropertyState {
  readonly tileId: TileId;
  readonly ownerId: PlayerId | null;
  /** 0 to 4 houses */
  readonly houses: number;
  /** true when upgraded from 4 houses to 1 hotel */
  readonly hasHotel: boolean;
  readonly isMortgaged: boolean;
  /** Used in Festival / Business Tour ruleset (default 1) */
  readonly festivalMultiplier: number;
}

export interface EconomyBankState {
  readonly housesRemaining: number;
  readonly hotelsRemaining: number;
  readonly freeParkingJackpot: MoneyAmount;
}

export interface LedgerEntry {
  readonly seq: number;
  readonly turnNumber: number;
  readonly from: PlayerId | 'BANK';
  readonly to: PlayerId | 'BANK' | 'FREE_PARKING';
  readonly amount: MoneyAmount;
  readonly reason: string;
}

// ============================================================================
// 6. PLAYER & TOKEN CATALOGUE
// ============================================================================
export interface TokenCatalogueItem {
  readonly id: TokenId;
  readonly name: LocalizedText;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly accessory: 'crown' | 'hat' | 'glasses' | 'cape' | 'headphones' | 'star' | 'briefcase' | 'helm';
}

export type ConnectionStatus =
  | 'CONNECTED'
  | 'SUSPECTED'
  | 'DISCONNECTED_GRACE'
  | 'BOT_TAKEOVER'
  /** Still connected, but did nothing for a while: a bot moves for them until they say they are back. */
  | 'AWAY'
  | 'KICKED_TO_BOT'
  | 'LEFT';

export type BotDifficulty = 'EASY' | 'NORMAL' | 'HARD';

export interface PlayerState {
  readonly id: PlayerId;
  readonly seatIndex: SeatIndex;
  readonly name: string;
  readonly tokenId: TokenId;
  readonly avatarDataUrl?: string;
  readonly isBot: boolean;
  readonly botDifficulty: BotDifficulty;
  readonly connectionStatus: ConnectionStatus;
  readonly money: MoneyAmount;
  readonly positionIndex: number;
  readonly inJail: boolean;
  readonly jailTurnsRemaining: number;
  readonly consecutiveDoubles: number;
  readonly jailFreeCards: number;
  readonly isBankrupt: boolean;
  readonly shieldActive: boolean;
}

// ============================================================================
// 7. RULESET: PHASES, ACTIONS, EVENTS & DECISIONS
// ============================================================================
export type GamePhase =
  | 'WAITING_ROOM'
  | 'SETUP'
  | 'PRE_ROLL'
  | 'ROLLING'
  | 'MOVING'
  | 'RESOLVING_TILE'
  | 'DECISION'
  | 'AUCTION'
  | 'TRADE'
  | 'DEBT'
  | 'END_TURN'
  | 'GAME_OVER';

export interface AuctionState {
  readonly tileId: TileId;
  readonly currentBid: MoneyAmount;
  readonly highestBidderId: PlayerId | null;
  readonly eligiblePlayerIds: readonly PlayerId[];
  readonly passedPlayerIds: readonly PlayerId[];
  readonly activeBidderId: PlayerId;
  readonly minIncrement: MoneyAmount;
}

export interface TradeProposal {
  readonly id: string;
  readonly fromPlayerId: PlayerId;
  readonly toPlayerId: PlayerId;
  readonly offerCash: MoneyAmount;
  readonly offerTileIds: readonly TileId[];
  readonly requestCash: MoneyAmount;
  readonly requestTileIds: readonly TileId[];
  // Backwards compatibility aliases
  readonly offeredMoney?: MoneyAmount;
  readonly requestedMoney?: MoneyAmount;
  readonly offeredTileIds?: readonly TileId[];
  readonly requestedTileIds?: readonly TileId[];
}

export type PendingDecision =
  | {
      readonly type: 'BUY_OR_DECLINE';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly price: MoneyAmount;
    }
  | {
      readonly type: 'CARD_ACKNOWLEDGE';
      readonly playerId: PlayerId;
      readonly card: CardDefinition;
    }
  | {
      readonly type: 'FESTIVAL_SELECT_CITY';
      readonly playerId: PlayerId;
      readonly eligibleTileIds: readonly TileId[];
      readonly multiplierBoost: number;
    }
  | {
      readonly type: 'AIRPORT_DESTINATION';
      readonly playerId: PlayerId;
      readonly fee: MoneyAmount;
      readonly destinationTileIds: readonly TileId[];
    }
  | {
      readonly type: 'SETTLE_DEBT';
      readonly playerId: PlayerId;
      readonly creditor: PlayerId | 'BANK';
      readonly amountOwed: MoneyAmount;
      readonly reason: string;
    };

export type GameAction =
  | { readonly type: 'ROLL_DICE'; readonly commandId: CommandId }
  | { readonly type: 'BUY_PROPERTY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'DECLINE_PROPERTY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'PLACE_BID'; readonly amount: MoneyAmount; readonly commandId: CommandId }
  | { readonly type: 'PASS_AUCTION'; readonly commandId: CommandId }
  | { readonly type: 'BUILD_HOUSE'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'BUILD_HOTEL'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'SELL_BUILDING'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'SELL_PROPERTY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'MORTGAGE_PROPERTY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'UNMORTGAGE_PROPERTY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'PAY_JAIL_BAIL'; readonly commandId: CommandId }
  | { readonly type: 'USE_JAIL_CARD'; readonly commandId: CommandId }
  | { readonly type: 'ATTEMPT_JAIL_DOUBLES'; readonly commandId: CommandId }
  | { readonly type: 'ACKNOWLEDGE_CARD'; readonly commandId: CommandId }
  | { readonly type: 'SELECT_FESTIVAL_CITY'; readonly tileId: TileId; readonly commandId: CommandId }
  | { readonly type: 'SELECT_AIRPORT_DESTINATION'; readonly tileId: TileId; readonly commandId: CommandId }
  | {
      readonly type: 'PROPOSE_TRADE';
      readonly toPlayerId: PlayerId;
      readonly offeredMoney: MoneyAmount;
      readonly offeredTileIds: readonly TileId[];
      readonly requestedMoney: MoneyAmount;
      readonly requestedTileIds: readonly TileId[];
      readonly commandId: CommandId;
    }
  | { readonly type: 'RESPOND_TRADE'; readonly tradeId?: string; readonly accept: boolean; readonly commandId: CommandId }
  | { readonly type: 'PAY_DEBT'; readonly commandId: CommandId }
  | { readonly type: 'DECLARE_BANKRUPTCY'; readonly commandId: CommandId }
  | { readonly type: 'END_TURN'; readonly commandId: CommandId };

export type GameActionType = GameAction['type'];

export type GameDomainEvent =
  | {
      /** Every balance change, in the exact order it happens. */
      readonly type: 'MONEY_MOVED';
      readonly from: PlayerId | 'BANK';
      readonly to: PlayerId | 'BANK' | 'FREE_PARKING';
      readonly amount: MoneyAmount;
      readonly reason: string;
    }
  | {
      readonly type: 'DEBT_INCURRED';
      readonly playerId: PlayerId;
      readonly creditor: PlayerId | 'BANK';
      readonly amount: MoneyAmount;
      readonly reason: string;
    }
  | { readonly type: 'PROPERTY_DECLINED'; readonly playerId: PlayerId; readonly tileId: TileId }
  | { readonly type: 'AUCTION_PASSED'; readonly playerId: PlayerId; readonly tileId: TileId }
  | {
      readonly type: 'JAIL_ROLL_FAILED';
      readonly playerId: PlayerId;
      readonly turnsRemaining: number;
    }
  | { readonly type: 'TRADE_PROPOSED'; readonly fromPlayerId: PlayerId; readonly toPlayerId: PlayerId }
  | { readonly type: 'TRADE_DECLINED'; readonly fromPlayerId: PlayerId; readonly toPlayerId: PlayerId }
  | {
      readonly type: 'GAME_STARTED';
      readonly locationPackId: LocationPackId;
      readonly rulesetId: RulesetId;
      readonly firstPlayerId: PlayerId;
    }
  | {
      readonly type: 'DICE_ROLLED';
      readonly playerId: PlayerId;
      readonly dice: readonly [number, number];
      readonly sum: number;
      readonly isDoubles: boolean;
    }
  | {
      readonly type: 'PLAYER_MOVED';
      readonly playerId: PlayerId;
      readonly fromIndex: number;
      readonly toIndex: number;
      readonly pathIndices: readonly number[];
      readonly passedGo: boolean;
    }
  | {
      readonly type: 'PASSED_GO_SALARY';
      readonly playerId: PlayerId;
      readonly amount: MoneyAmount;
    }
  | {
      readonly type: 'PROPERTY_BOUGHT';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly price: MoneyAmount;
    }
  | {
      readonly type: 'AUCTION_STARTED';
      readonly tileId: TileId;
      readonly openingBid: MoneyAmount;
    }
  | {
      readonly type: 'AUCTION_BID_PLACED';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly amount: MoneyAmount;
    }
  | {
      readonly type: 'AUCTION_WON';
      readonly winnerId: PlayerId | null;
      readonly tileId: TileId;
      readonly amount: MoneyAmount;
    }
  | {
      readonly type: 'RENT_PAID';
      readonly payerId: PlayerId;
      readonly ownerId: PlayerId;
      readonly tileId: TileId;
      readonly amount: MoneyAmount;
    }
  | {
      readonly type: 'TAX_PAID';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly amount: MoneyAmount;
    }
  | {
      readonly type: 'BUILDING_CHANGED';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly houses: number;
      readonly hasHotel: boolean;
    }
  | {
      readonly type: 'PROPERTY_SOLD';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly refund: MoneyAmount;
    }
  | {
      readonly type: 'PROPERTY_MORTGAGE_CHANGED';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly isMortgaged: boolean;
    }
  | {
      readonly type: 'CARD_DRAWN';
      readonly playerId: PlayerId;
      readonly deckId: DeckId;
      readonly cardId: CardId;
      readonly title: LocalizedText;
      readonly body: LocalizedText;
    }
  | {
      readonly type: 'PLAYER_JAILED';
      readonly playerId: PlayerId;
      readonly reason: 'THREE_DOUBLES' | 'GO_TO_JAIL_TILE' | 'CARD' | 'ISLAND';
    }
  | {
      readonly type: 'PLAYER_RELEASED_FROM_JAIL';
      readonly playerId: PlayerId;
      readonly method: 'BAIL' | 'CARD' | 'DOUBLES' | 'EXPIRED';
    }
  | {
      readonly type: 'FESTIVAL_MULTIPLIER_APPLIED';
      readonly playerId: PlayerId;
      readonly tileId: TileId;
      readonly multiplier: number;
    }
  | {
      readonly type: 'TRADE_COMPLETED';
      readonly fromPlayerId: PlayerId;
      readonly toPlayerId: PlayerId;
    }
  | {
      readonly type: 'PLAYER_BANKRUPT';
      readonly playerId: PlayerId;
      readonly creditor: PlayerId | 'BANK';
    }
  | {
      readonly type: 'TURN_CHANGED';
      readonly previousPlayerId: PlayerId;
      readonly activePlayerId: PlayerId;
      readonly turnNumber: number;
    }
  | {
      readonly type: 'GAME_OVER';
      readonly winnerId: PlayerId | null;
      readonly reason: 'LAST_SOLVENT_PLAYER' | 'TURN_LIMIT' | 'FESTIVAL_MONOPOLY_LINE';
    };

// ============================================================================
// 8. ROOM & CONFIGURATION
// ============================================================================
export interface RulesOptions {
  readonly startingMoney: MoneyAmount;
  readonly passGoSalary: MoneyAmount;
  readonly jailBail: MoneyAmount;
  readonly maxJailTurns: number;
  readonly consecutiveDoublesToJail: number;
  readonly auctionOnDecline: boolean;
  readonly auctionMinBid: MoneyAmount;
  readonly auctionMinIncrement: MoneyAmount;
  readonly freeParkingJackpot: boolean;
  readonly allowTrading: boolean;
  readonly allowMortgage: boolean;
  readonly mortgageInterestRate: number; // e.g. 0.10 (10%)
  readonly maxHousesInventory: number;
  readonly maxHotelsInventory: number;
  readonly turnLimit: number;
  /** What a festival does to a space that already had one: nothing more, one step more, or twice as much. */
  readonly festivalGrowth: FestivalGrowth;
  /** Who gets the land of a bankrupt player: the one they owed, or nobody, so that it can be bought again. */
  readonly bankruptLand: BankruptLand;
  /** Players may sell land back to the bank; it is then free for anyone to buy. */
  readonly sellLand: boolean;
}

export type FestivalGrowth = 'FIXED' | 'ADD' | 'DOUBLE';
export type BankruptLand = 'CREDITOR' | 'FREE';

export interface GameConfig {
  readonly locationPackId: LocationPackId;
  readonly rulesetId: RulesetId;
  readonly boardSkinId: BoardSkinId;
  readonly playerCount: number;
  readonly language: LocaleCode;
  readonly rulesOptions: RulesOptions;
}

export interface PlayerSetupInput {
  readonly id: PlayerId;
  readonly seatIndex: SeatIndex;
  readonly name: string;
  readonly tokenId: TokenId;
  readonly avatarDataUrl?: string;
  readonly isBot: boolean;
  readonly botDifficulty?: BotDifficulty;
}

export interface GameSetup {
  readonly roomCode: RoomCode;
  readonly config: GameConfig;
  readonly players: readonly PlayerSetupInput[];
  readonly initialSeed: number;
}

// ============================================================================
// 9. COMPLETE GAME STATE & RULESET INTERFACE
// ============================================================================
export interface PlayerRankingSummary {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly rank: number;
  readonly cash: MoneyAmount;
  readonly propertyCount: number;
  readonly houseCount: number;
  readonly hotelCount: number;
  readonly netWorth: MoneyAmount;
  readonly isBankrupt: boolean;
}

export interface GameState {
  readonly roomCode: RoomCode;
  readonly stateVersion: number;
  readonly eventSeq: number;
  readonly config: GameConfig;
  readonly phase: GamePhase;
  readonly turnNumber: number;
  readonly activePlayerId: PlayerId;
  readonly lastDice: readonly [number, number] | null;
  readonly hasRolledThisTurn: boolean;
  readonly extraTurnGranted: boolean;
  /** Tour rulesets: the one upgrade allowed on the city you are standing on was used. */
  readonly stopUpgradeUsed?: boolean;
  readonly players: readonly PlayerState[];
  readonly properties: Readonly<Record<TileId, PropertyState>>;
  readonly bank: EconomyBankState;
  readonly decks: Readonly<Record<DeckId, CardDeckRuntime>>;
  readonly pendingDecision: PendingDecision | null;
  readonly activeAuction: AuctionState | null;
  readonly activeTrade: TradeProposal | null;
  readonly ledger: readonly LedgerEntry[];
  readonly recentEvents: readonly GameDomainEvent[];
  readonly processedCommandIds: readonly CommandId[];
  readonly winnerId: PlayerId | null;
  readonly endReason: 'LAST_SOLVENT_PLAYER' | 'TURN_LIMIT' | 'FESTIVAL_MONOPOLY_LINE' | null;
}

export type DomainErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_ALREADY_STARTED'
  | 'INVALID_ROOM_SETTINGS'
  | 'NOT_ROOM_HOST'
  | 'PLAYER_NOT_IN_ROOM'
  | 'SEAT_TOKEN_INVALID'
  | 'NOT_ACTIVE_PLAYER'
  | 'INVALID_GAME_PHASE'
  | 'ILLEGAL_ACTION'
  | 'INSUFFICIENT_FUNDS'
  | 'STALE_STATE_VERSION'
  | 'COMMAND_DUPLICATE'
  | 'PROPERTY_NOT_FOUND'
  | 'EVEN_BUILD_VIOLATION'
  | 'INVENTORY_EXHAUSTED'
  | 'TRADE_INVALID'
  | 'CANNOT_KICK_HOST';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: LocalizedText;
}

export interface GameTransition {
  readonly state: GameState;
  readonly events: readonly GameDomainEvent[];
}

export type ActionResult =
  | { readonly ok: true; readonly transition: GameTransition }
  | { readonly ok: false; readonly error: DomainError };

export interface Ruleset {
  readonly id: RulesetId;
  readonly version: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  supportsLocation(location: LocationPack): boolean;
  createInitialState(setup: GameSetup, location: LocationPack, rng: RandomSource): GameState;
  getLegalActions(state: GameState, location: LocationPack, actorId: PlayerId): readonly GameActionType[];
  applyAction(
    state: GameState,
    location: LocationPack,
    actorId: PlayerId,
    action: GameAction,
    rng: RandomSource
  ): ActionResult;
  isGameOver(state: GameState): boolean;
  getRankings(state: GameState, location: LocationPack): readonly PlayerRankingSummary[];
}

// ============================================================================
// 10. BOT POLICY INTERFACE
// ============================================================================
export interface PlayerPublicView {
  readonly config: GameConfig;
  readonly stopUpgradeUsed?: boolean;
  readonly stateVersion: number;
  readonly phase: GamePhase;
  readonly turnNumber: number;
  readonly activePlayerId: PlayerId;
  readonly selfId: PlayerId;
  readonly players: readonly PlayerState[];
  readonly properties: Readonly<Record<TileId, PropertyState>>;
  readonly bank: EconomyBankState;
  readonly pendingDecision: PendingDecision | null;
  readonly activeAuction: AuctionState | null;
  readonly activeTrade: TradeProposal | null;
}

export interface BotPolicy {
  readonly id: string;
  chooseAction(
    view: PlayerPublicView,
    location: LocationPack,
    legalActionTypes: readonly GameActionType[],
    difficulty: BotDifficulty
  ): GameAction;
}

// ============================================================================
// 11. REALTIME & ROOM RUNTIME TYPES
// ============================================================================
export interface RoomSeat {
  readonly seatIndex: SeatIndex;
  readonly playerId: PlayerId;
  readonly name: string;
  readonly tokenId: TokenId;
  readonly avatarDataUrl?: string;
  readonly isBot: boolean;
  readonly botDifficulty: BotDifficulty;
  readonly isReady: boolean;
  readonly isHost: boolean;
  readonly connectionStatus: ConnectionStatus;
}

export interface RoomSnapshot {
  readonly code: RoomCode;
  readonly hostPlayerId: PlayerId;
  readonly status: 'LOBBY' | 'IN_GAME' | 'RESULT';
  readonly config: GameConfig;
  readonly seats: readonly RoomSeat[];
  readonly createdAt: number;
}

export interface GameCommandEnvelope {
  readonly commandId: CommandId;
  readonly roomCode: RoomCode;
  readonly actorId: PlayerId;
  readonly expectedStateVersion: number;
  readonly action: GameAction;
}

export interface GameEventEnvelope {
  readonly roomCode: RoomCode;
  readonly stateVersion: number;
  readonly eventSeq: number;
  readonly events: readonly GameDomainEvent[];
  readonly state: GameState;
  readonly occurredAt: number;
}

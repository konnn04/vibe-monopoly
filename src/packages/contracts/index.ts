import { z } from 'zod';

/**
 * Zod Network Contracts (Section 10 — Network Contracts & Socket Events).
 * Validates all Client -> Server payloads at the gateway boundary.
 */

export const LocaleCodeSchema = z.enum(['vi', 'en', 'zh', 'ja', 'ko', 'es']);

/** Only inline pictures: a remote URL would let one player track the others. */
const AvatarSchema = z.string().max(150000).regex(/^data:image\/(webp|png|jpeg);base64,/);

export const RulesOptionsPatchSchema = z
  .object({
    startingMoney: z.number().int().min(500).max(10000).optional(),
    passGoSalary: z.number().int().min(50).max(1000).optional(),
    jailBail: z.number().int().min(10).max(500).optional(),
    auctionOnDecline: z.boolean().optional(),
    freeParkingJackpot: z.boolean().optional(),
    allowTrading: z.boolean().optional(),
    allowMortgage: z.boolean().optional(),
    turnLimit: z.number().int().min(15).max(200).optional(),
    festivalGrowth: z.enum(['FIXED', 'ADD', 'DOUBLE']).optional(),
    bankruptLand: z.enum(['CREDITOR', 'FREE']).optional(),
    sellLand: z.boolean().optional(),
  })
  .strict();

export const CreateRoomSchema = z
  .object({
    playerName: z.string().trim().min(1).max(28),
    tokenId: z.string().min(1).max(32),
    avatarDataUrl: AvatarSchema.optional(),
    locationPackId: z.string().min(1).max(40),
    rulesetId: z.string().min(1).max(40),
    boardSkinId: z.string().min(1).max(40),
    playerCount: z.number().int().min(2).max(8),
    botCount: z.number().int().min(0).max(7),
    language: LocaleCodeSchema,
    rulesOptions: RulesOptionsPatchSchema.optional(),
  })
  .strict();

export const JoinRoomSchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/, 'Room code must be 6 digits'),
    playerName: z.string().trim().min(1).max(28),
    tokenId: z.string().min(1).max(32),
    avatarDataUrl: AvatarSchema.optional(),
  })
  .strict();

/** Discord: the ticket says who and which channel, so no name or room code is sent. */
export const DiscordWatchSchema = z.object({ ticket: z.string().min(1).max(1500) }).strict();
export const DiscordEnterSchema = z
  .object({
    ticket: z.string().min(1).max(1500),
    tokenId: z.string().min(1).max(32),
    avatarDataUrl: AvatarSchema.optional(),
    /** Settings for a new table, used only when the channel has none yet. */
    room: CreateRoomSchema.omit({ playerName: true, tokenId: true, avatarDataUrl: true }).optional(),
  })
  .strict();

export const ReconnectRoomSchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/),
    seatToken: z.string().min(8),
  })
  .strict();

export const GameActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ROLL_DICE'), commandId: z.string().min(1) }),
  z.object({
    type: z.literal('BUY_PROPERTY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('DECLINE_PROPERTY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('PLACE_BID'),
    amount: z.number().int().positive(),
    commandId: z.string().min(1),
  }),
  z.object({ type: z.literal('PASS_AUCTION'), commandId: z.string().min(1) }),
  z.object({
    type: z.literal('BUILD_HOUSE'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('BUILD_HOTEL'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('SELL_BUILDING'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('SELL_PROPERTY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('MORTGAGE_PROPERTY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('UNMORTGAGE_PROPERTY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({ type: z.literal('PAY_JAIL_BAIL'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('USE_JAIL_CARD'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('ATTEMPT_JAIL_DOUBLES'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('ACKNOWLEDGE_CARD'), commandId: z.string().min(1) }),
  z.object({
    type: z.literal('SELECT_FESTIVAL_CITY'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('SELECT_AIRPORT_DESTINATION'),
    tileId: z.string().min(1),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('PROPOSE_TRADE'),
    toPlayerId: z.string().min(1),
    offeredMoney: z.number().int().min(0),
    offeredTileIds: z.array(z.string()),
    requestedMoney: z.number().int().min(0),
    requestedTileIds: z.array(z.string()),
    commandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('RESPOND_TRADE'),
    tradeId: z.string().optional(),
    accept: z.boolean(),
    commandId: z.string().min(1),
  }),
  z.object({ type: z.literal('PAY_DEBT'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('DECLARE_BANKRUPTCY'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('END_TURN'), commandId: z.string().min(1) }),
]);

export const KickPlayerSchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/),
    targetPlayerId: z.string().min(1),
  })
  .strict();

export const ToggleReadySchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/),
  })
  .strict();

export const ChangeBotDifficultySchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/),
    botSeatIndex: z.number().int().min(0).max(7),
    difficulty: z.enum(['EASY', 'NORMAL', 'HARD']),
  })
  .strict();

export const GameCommandEnvelopeSchema = z
  .object({
    commandId: z.string().min(1),
    roomCode: z.string().regex(/^\d{6}$/),
    actorId: z.string().min(1),
    expectedStateVersion: z.number().int().min(1),
    action: GameActionSchema,
  })
  .strict();

export const NetProbeSchema = z
  .object({
    nonce: z.string().min(1),
    clientSentAt: z.number(),
  })
  .strict();

export const CHAT_MAX = 140;
/** What someone wrote, on one line and without invisible control characters. */
export const ChatSchema = z
  .object({
    roomCode: z.string().regex(/^\d{6}$/),
    text: z.string().max(CHAT_MAX * 2).transform((s) => s.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim()).pipe(z.string().min(1).max(CHAT_MAX)),
  })
  .strict();
export interface ChatLine { readonly id: number; readonly playerId: string; readonly text: string }

/** The player touched something, or came back after being away. */
export const PlayerActiveSchema = z.object({ roomCode: z.string().regex(/^\d{6}$/) }).strict();
export const LeaveRoomSchema = z.object({ roomCode: z.string().regex(/^\d{6}$/) }).strict();

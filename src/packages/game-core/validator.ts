import {
  BoardSkin,
  ContentValidationIssue,
  ContentValidationResult,
  GameConfig,
  LocationPack,
  Ruleset,
} from './types';

/**
 * Validates a LocationPack against schema and balance invariants (Section 10 & 14 of Spec).
 */
export function validateLocationPack(pack: LocationPack): ContentValidationResult {
  const issues: ContentValidationIssue[] = [];

  if (!pack.id || pack.id.trim().length === 0) {
    issues.push({ code: 'INVALID_PACK_ID', message: 'Location pack ID must be non-empty.' });
  }

  if (!pack.version || !/^\d+\.\d+\.\d+$/.test(pack.version)) {
    issues.push({
      code: 'INVALID_VERSION',
      message: `Location pack version "${pack.version}" must follow semver (x.y.z).`,
    });
  }

  if (!pack.title.vi || !pack.title.en) {
    issues.push({
      code: 'MISSING_LOCALIZATION',
      message: 'Location pack title requires both vi and en translations.',
    });
  }

  if (pack.tiles.length < 16) {
    issues.push({
      code: 'INSUFFICIENT_TILES',
      message: `Location pack must have at least 16 tiles, found ${pack.tiles.length}.`,
    });
  }

  const seenTileIds = new Set<string>();
  const groupIds = new Set(pack.groups.map((g) => g.id));

  pack.tiles.forEach((tile, expectedIdx) => {
    if (tile.index !== expectedIdx) {
      issues.push({
        code: 'NON_CONTINUOUS_INDEX',
        message: `Tile "${tile.id}" has index ${tile.index}, expected ${expectedIdx}.`,
        field: tile.id,
      });
    }

    if (seenTileIds.has(tile.id)) {
      issues.push({
        code: 'DUPLICATE_TILE_ID',
        message: `Duplicate tile ID "${tile.id}".`,
        field: tile.id,
      });
    }
    seenTileIds.add(tile.id);

    if (!tile.name.vi || !tile.name.en) {
      issues.push({
        code: 'MISSING_TILE_LOCALIZATION',
        message: `Tile "${tile.id}" is missing vi or en localization.`,
        field: tile.id,
      });
    }

    if (tile.type === 'PROPERTY' || tile.type === 'TRANSPORT' || tile.type === 'UTILITY') {
      if (!groupIds.has(tile.groupId)) {
        issues.push({
          code: 'UNKNOWN_GROUP_ID',
          message: `Tile "${tile.id}" references unknown group "${tile.groupId}".`,
          field: tile.id,
        });
      }
      if (!Number.isInteger(tile.price) || tile.price <= 0) {
        issues.push({
          code: 'INVALID_TILE_PRICE',
          message: `Tile "${tile.id}" must have a positive integer price.`,
          field: tile.id,
        });
      }
      if (!Number.isInteger(tile.mortgageValue) || tile.mortgageValue <= 0) {
        issues.push({
          code: 'INVALID_MORTGAGE_VALUE',
          message: `Tile "${tile.id}" must have a positive integer mortgage value.`,
          field: tile.id,
        });
      }
    }

    if (tile.type === 'PROPERTY') {
      if (tile.rent.length !== 6 || tile.rent.some((r) => !Number.isInteger(r) || r <= 0)) {
        issues.push({
          code: 'INVALID_PROPERTY_RENT',
          message: `Property "${tile.id}" must define 6 positive integer rent tiers.`,
          field: tile.id,
        });
      }
    }
  });

  const hasStart = pack.tiles.some((t) => t.type === 'START' && t.index === 0);
  if (!hasStart) {
    issues.push({
      code: 'MISSING_START_TILE',
      message: 'Tile at index 0 must be of type START.',
    });
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Validates that a GameConfig combination (LocationPack × Ruleset × BoardSkin) is compatible.
 */
export function validateGameConfig(
  config: GameConfig,
  location: LocationPack | undefined,
  ruleset: Ruleset | undefined,
  skin: BoardSkin | undefined
): ContentValidationResult {
  const issues: ContentValidationIssue[] = [];

  if (!location) {
    issues.push({
      code: 'UNKNOWN_LOCATION_PACK',
      message: `Location pack "${config.locationPackId}" does not exist.`,
    });
  }
  if (!ruleset) {
    issues.push({
      code: 'UNKNOWN_RULESET',
      message: `Ruleset "${config.rulesetId}" does not exist.`,
    });
  }
  if (!skin) {
    issues.push({
      code: 'UNKNOWN_BOARD_SKIN',
      message: `Board skin "${config.boardSkinId}" does not exist.`,
    });
  }

  if (config.playerCount < 2 || config.playerCount > 8 || !Number.isInteger(config.playerCount)) {
    issues.push({
      code: 'INVALID_PLAYER_COUNT',
      message: `Player count must be an integer between 2 and 8 (received ${config.playerCount}).`,
    });
  }

  if (location && ruleset) {
    if (!location.compatibleRulesets.includes(ruleset.id) || !ruleset.supportsLocation(location)) {
      issues.push({
        code: 'INCOMPATIBLE_COMBINATION',
        message: `Location pack "${location.id}" is not compatible with ruleset "${ruleset.id}".`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

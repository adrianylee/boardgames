// FROZEN CONTRACT: ids taken verbatim from the Reset Kit sticker sheet, rule cards and packet list.

export const MUTATION_IDS = ['commonStructure', 'efficientSequencing', 'easierAgents', 'suppressed'] as const;
export type MutationId = (typeof MUTATION_IDS)[number];

export const CODA_IDS = ['coda403a', 'coda403b', 'coda403c', 'coda403d'] as const;
export type CodaId = (typeof CODA_IDS)[number];

export const SCAR_IDS = [
  'ptsd', 'insomniac', 'overcautious', 'fearOfSmallPlanes', 'obsessed', 'intimidated', 'demoralized', 'germaphobic', 'regretful',
  'exhausted', 'panicky', 'hobbled', 'terrified', 'feeble', 'paranoid', 'monophobic', 'indecisive', 'weakened', 'fearOfNeedles', 'hopeless', 'pyrophobic',
] as const;
export type ScarId = (typeof SCAR_IDS)[number];

export const UPGRADE_IDS = [
  'grizzled', 'flexible', 'forecaster', 'archiveAccess', 'pilot', 'localConnections',
  'localPressure', 'formidable', 'veteran', 'chopperPilot', 'determined', 'hacker',
  'shadyBackground', 'hero', 'multipleIdentities', 'paramilitaryEscort',
] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];

export const RELATIONSHIP_KINDS = ['friends', 'rivals', 'coworkers', 'family'] as const;
export type RelationshipKind = (typeof RELATIONSHIP_KINDS)[number];

/** Rules unlocked by rule stickers or cards. Base game has none. */
export const RULE_IDS = [
  'panicLevels', 'scars', 'quarantine', 'militaryShuttle', 'buildRoadblocks', 'acceleratedIncubation',
  'equip', 'search', 'selfSacrifice', 'sabotage', 'theirNetworkIsExpanding', 'vaccinate', 'fadedFigures', 'timeTicksOn',
] as const;
export type RuleId = (typeof RULE_IDS)[number];

export const EVENT_IDS = [
  // base game
  'airlift', 'forecast', 'governmentGrant', 'oneQuietNight', 'resilientPopulation',
  // legacy funded (names from the rulebook and kit; effects partly assumed, see docs/rules-decisions)
  'remoteTreatment',
  // legacy unfunded (kit)
  'grassrootsProgram', 'trendingDataExperimentalProgram', 'airStrike', 'tacticalCentersNowOnline', 'nuclearOption',
] as const;
export type EventId = (typeof EVENT_IDS)[number];

export const EQUIPMENT_IDS = [
  'hazmatSuit', 'grenadeBelt', 'droneEscort', 'fieldHospital', 'inducedPluripotentStemCells',
  'binoculars', 'medKit', 'riotGear', 'parachute', 'c4', 'aerosolUnit', 'bioReactor',
] as const;
export type EquipmentId = (typeof EQUIPMENT_IDS)[number];

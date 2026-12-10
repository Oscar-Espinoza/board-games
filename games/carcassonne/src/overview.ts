import { figureSupply, points, type Feature } from './features.js';
import type { View } from './index.js';

type PublicState = View['public'];
const WATCHED_LIMIT = 12;

export const scoreSources = [
  'city',
  'road',
  'sanctuary',
  'field',
  'final',
  'bonus',
] as const;
export type ScoreSource = (typeof scoreSources)[number];
export type FeatureScope = 'mine' | 'rivals' | 'unclaimed';

export type PlayerOverview = {
  id: string;
  score: number;
  behind: number;
  placedTiles: number;
  standardAvailable: number;
  standardDeployed: number;
  farmers: number;
  largeAvailable: number;
  largeDeployed: number;
  abbotAvailable: number;
  abbotDeployed: number;
  builderActive: boolean;
  pigActive: boolean;
  goods: number[];
  gold: number;
  robberActive: boolean;
  messages: number;
  extraTurns: number;
  points: Record<ScoreSource, number>;
};

function emptyPoints(): Record<ScoreSource, number> {
  return Object.fromEntries(
    scoreSources.map((source) => [source, 0]),
  ) as Record<ScoreSource, number>;
}

function sourceForEvent(
  event: PublicState['events'][number],
): ScoreSource | null {
  if (!event.points || event.points < 1) return null;
  if (event.kind === 'final') return 'final';
  if (event.kind === 'pig' || !event.feature) return 'bonus';
  if (event.feature === 'city') return 'city';
  if (event.feature === 'road') return 'road';
  if (event.feature === 'field') return 'field';
  if (event.feature === 'monastery' || event.feature === 'garden')
    return 'sanctuary';
  return 'bonus';
}

export function playerOverviews(
  state: PublicState,
  features: Feature[],
  playerIds: string[],
): PlayerOverview[] {
  const scores = playerIds.map(
    (id) => (state.scores[id]?.[0] ?? 0) + (state.scores[id]?.[1] ?? 0),
  );
  const high = Math.max(0, ...scores);
  const featureByNode = new Map<string, Feature>();
  for (const feature of features)
    for (const n of feature.nodes) featureByNode.set(n, feature);

  // Single O(F + E) pass across figures and events instead of O(P * (F + 4E)).
  const perPlayer = new Map<
    string,
    {
      standard: number;
      large: number;
      abbots: number;
      farmers: number;
      builderActive: boolean;
      pigActive: boolean;
      placedTiles: number;
      messages: number;
      extraTurns: number;
      points: Record<ScoreSource, number>;
    }
  >();
  for (const id of playerIds) {
    perPlayer.set(id, {
      standard: 0,
      large: 0,
      abbots: 0,
      farmers: 0,
      builderActive: false,
      pigActive: false,
      placedTiles: 0,
      messages: 0,
      extraTurns: 0,
      points: emptyPoints(),
    });
  }
  for (const figure of state.figures) {
    const acc = perPlayer.get(figure.owner);
    if (!acc) continue;
    if (figure.type === 'meeple') acc.standard++;
    else if (figure.type === 'large') acc.large++;
    else if (figure.type === 'abbot') acc.abbots++;
    if (figure.attachment === 'builder') acc.builderActive = true;
    else if (figure.attachment === 'pig') acc.pigActive = true;
    if (featureByNode.get(`${figure.tile}/${figure.region}`)?.kind === 'field')
      acc.farmers++;
  }
  for (const event of state.events) {
    if (!event.player) continue;
    const acc = perPlayer.get(event.player);
    if (!acc) continue;
    if (event.kind === 'place') acc.placedTiles++;
    else if (event.kind === 'message') acc.messages++;
    else if (event.kind === 'extra') acc.extraTurns++;
    const source = sourceForEvent(event);
    if (source) acc.points[source] += event.points!;
  }

  return playerIds.map((id, index) => {
    const acc = perPlayer.get(id)!;
    return {
      id,
      score: scores[index],
      behind: high - scores[index],
      placedTiles: acc.placedTiles,
      standardAvailable: figureSupply('meeple') - acc.standard,
      standardDeployed: acc.standard,
      farmers: acc.farmers,
      largeAvailable: figureSupply('large') - acc.large,
      largeDeployed: acc.large,
      abbotAvailable: figureSupply('abbot') - acc.abbots,
      abbotDeployed: acc.abbots,
      builderActive: acc.builderActive,
      pigActive: acc.pigActive,
      goods: [...(state.goods[id] ?? [0, 0, 0])],
      gold: state.gold[id] ?? 0,
      robberActive:
        state.robbers[id] !== null && state.robbers[id] !== undefined,
      messages: acc.messages,
      extraTurns: acc.extraTurns,
      points: acc.points,
    };
  });
}

export function featureOwners(feature: Feature) {
  return Object.entries(feature.strength)
    .filter(([, strength]) => strength > 0)
    .sort(([a, aStrength], [b, bStrength]) =>
      bStrength === aStrength ? a.localeCompare(b) : bStrength - aStrength,
    );
}

export function watchedFeatures(
  features: Feature[],
  playerId: string,
  scope: FeatureScope,
) {
  return features
    .filter((feature) => {
      if (feature.complete) return false;
      const owners = featureOwners(feature).map(([owner]) => owner);
      if (feature.kind === 'field' && !owners.length && !feature.cities.length)
        return false;
      if (scope === 'mine') return owners.includes(playerId);
      if (scope === 'rivals')
        return owners.length > 0 && !owners.includes(playerId);
      return owners.length === 0;
    })
    .sort((a, b) => {
      const value = points(b, true) - points(a, true);
      if (value) return value;
      if (a.open !== b.open) return a.open - b.open;
      if (a.tiles.length !== b.tiles.length)
        return b.tiles.length - a.tiles.length;
      return a.id.localeCompare(b.id);
    })
    .slice(0, WATCHED_LIMIT);
}

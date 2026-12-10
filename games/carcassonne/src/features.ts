import { tiles, edge, type Kind, type Region } from './tiles.js';
export type Placed = {
  id: string;
  x: number;
  y: number;
  rotation: number;
  turn: number;
  ferry?: [string, string];
};
export type Figure = {
  id: number;
  owner: string;
  tile: string;
  region: string;
  type: 'meeple' | 'large' | 'abbot';
  attachment?: 'builder' | 'pig';
};
export type Landscape = {
  board: Record<string, Placed>;
  figures: Figure[];
  magic: { mage: string | null; witch: string | null };
};
export type Feature = {
  id: string;
  kind: Kind;
  nodes: string[];
  tiles: string[];
  open: number;
  complete: boolean;
  figures: Figure[];
  leaders: string[];
  strength: Record<string, number>;
  shields: number;
  goods: number[];
  inn: boolean;
  cathedral: boolean;
  mage: boolean;
  witch: boolean;
  cities: string[];
};
export const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
export const key = (x: number, y: number) => `${x},${y}`;
/** Whether two tiles are the same or touch, diagonals included (a monastery's reach). */
export const adjacent = (
  a: { x: number; y: number },
  b: { x: number; y: number },
) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
/** Meeples come in sevens; every other figure is one per player. */
export const figureSupply = (type: Figure['type']) =>
  type === 'meeple' ? 7 : 1;
/** The figures a table offers, with the large meeple and abbot as their modules allow. */
export const figureTypes = (
  modules: readonly string[],
  fly = false,
): Figure['type'][] => [
  'meeple',
  ...(modules.includes('inns') ? (['large'] as const) : []),
  ...(!fly && modules.includes('abbot') ? (['abbot'] as const) : []),
];
export function supply(s: Landscape, who: string, type: Figure['type']) {
  let used = 0;
  for (let i = 0; i < s.figures.length; i++) {
    const f = s.figures[i];
    if (f.owner === who && f.type === type) used++;
  }
  return figureSupply(type) - used;
}
export const node = (tile: string, region: string) => `${tile}/${region}`;
export function split(ref: string) {
  const slash = ref.indexOf('/');
  return { tile: ref.slice(0, slash), region: ref.slice(slash + 1) };
}
export function regionAt(s: Landscape, ref: string): Region {
  const { tile, region } = split(ref);
  return tiles[s.board[tile].id].regions.find((r) => r.id === region)!;
}

// Precomputed static per-tile lookup tables (tiles never mutate at runtime).
type TileMeta = {
  byKindPort: Record<string, (Region | undefined)[]>;
  hasRiver: boolean;
  riverPorts: number[] | null;
};
const tileMeta: Record<string, TileMeta> = Object.create(null);
for (const [id, tile] of Object.entries(tiles)) {
  const byKindPort: Record<string, (Region | undefined)[]> =
    Object.create(null);
  let riverPorts: number[] | null = null;
  for (const r of tile.regions) {
    if (r.kind === 'river') riverPorts = r.ports;
    let table = byKindPort[r.kind];
    if (!table) byKindPort[r.kind] = table = [];
    for (const p of r.ports) table[p] = r;
  }
  tileMeta[id] = {
    byKindPort,
    hasRiver: tile.edges.includes('V'),
    riverPorts,
  };
}

export function graph(s: Landscape): Feature[] {
  const regions = new Map<string, { r: Region; p: Placed; k: string }>();
  const boardKeys = Object.keys(s.board);
  for (let i = 0; i < boardKeys.length; i++) {
    const k = boardKeys[i];
    const p = s.board[k];
    const rs = tiles[p.id].regions;
    for (let j = 0; j < rs.length; j++) {
      const r = rs[j];
      if (r.kind === 'river') continue;
      regions.set(`${k}/${r.id}`, { r, p, k });
    }
  }

  // Index figures by tile/region node once: O(M) instead of O(Features * M * Nodes).
  const figuresByNode = new Map<string, Figure[]>();
  for (let i = 0; i < s.figures.length; i++) {
    const f = s.figures[i];
    const id = `${f.tile}/${f.region}`;
    let list = figuresByNode.get(id);
    if (!list) {
      list = [];
      figuresByNode.set(id, list);
    }
    list.push(f);
  }

  const links = new Map<string, string[]>();
  const openings = new Map<string, number>();
  for (const [id, { r, p, k }] of regions) {
    const adj: string[] = [];
    let open = 0;
    const isField = r.kind === 'field';
    const ports = r.ports;
    for (let i = 0; i < ports.length; i++) {
      const port = ports[i];
      const side = isField ? port >> 1 : port;
      const world = (side + p.rotation) & 3;
      const [dx, dy] = directions[world];
      const otherKey = `${p.x + dx},${p.y + dy}`;
      const other = s.board[otherKey];
      if (!other) {
        open++;
        continue;
      }
      const local = (world + 2 - other.rotation + 4) & 3;
      const targetPort = isField ? local * 2 + (1 - (port & 1)) : local;
      const target = tileMeta[other.id].byKindPort[r.kind]?.[targetPort];
      if (target) adj.push(`${otherKey}/${target.id}`);
      else open++;
    }
    if (r.kind === 'road' && p.ferry) {
      if (p.ferry[0] === r.id) adj.push(`${k}/${p.ferry[1]}`);
      else if (p.ferry[1] === r.id) adj.push(`${k}/${p.ferry[0]}`);
    }
    links.set(id, adj);
    openings.set(id, open);
  }

  const seen = new Set<string>();
  const result: Feature[] = [];
  const byNode = new Map<string, Feature>();
  const fields: Feature[] = [];
  const mageRef = s.magic.mage;
  const witchRef = s.magic.witch;

  for (const [id, { r, p }] of regions) {
    if (seen.has(id)) continue;
    const nodes: string[] = [];
    const tileSet = new Set<string>();
    const figures: Figure[] = [];
    const strength: Record<string, number> = {};
    let open = 0;
    let shields = 0;
    let g0 = 0,
      g1 = 0,
      g2 = 0;
    let inn = false;
    let cathedral = false;
    let mage = false;
    let witch = false;
    let minId = id;

    const queue = [id];
    seen.add(id);
    while (queue.length) {
      const v = queue.pop()!;
      nodes.push(v);
      if (v < minId) minId = v;
      if (v === mageRef) mage = true;
      if (v === witchRef) witch = true;

      const entry = regions.get(v)!;
      tileSet.add(entry.k);
      open += openings.get(v)!;

      const vr = entry.r;
      shields += vr.shields;
      g0 += vr.goods[0];
      g1 += vr.goods[1];
      g2 += vr.goods[2];
      if (vr.inn) inn = true;
      if (vr.cathedral) cathedral = true;

      const figs = figuresByNode.get(v);
      if (figs) {
        for (let i = 0; i < figs.length; i++) {
          const f = figs[i];
          figures.push(f);
          strength[f.owner] =
            (strength[f.owner] ?? 0) + (f.type === 'large' ? 2 : 1);
        }
      }

      const next = links.get(v)!;
      for (let i = 0; i < next.length; i++) {
        const nb = next[i];
        if (!seen.has(nb)) {
          seen.add(nb);
          queue.push(nb);
        }
      }
    }

    if (r.kind === 'monastery' || r.kind === 'garden') {
      // O(1) 3x3 neighborhood check instead of O(T) scan over entire board.
      open = 9;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (s.board[`${p.x + dx},${p.y + dy}`]) open--;
    }

    let max = 0;
    const owners = Object.keys(strength);
    for (let i = 0; i < owners.length; i++) {
      const v = strength[owners[i]];
      if (v > max) max = v;
    }
    const leaders: string[] = [];
    if (max > 0) {
      for (let i = 0; i < owners.length; i++) {
        if (strength[owners[i]] === max) leaders.push(owners[i]);
      }
    }

    const feat: Feature = {
      id: minId,
      kind: r.kind,
      nodes,
      tiles: [...tileSet],
      open,
      complete: r.kind !== 'field' && open === 0,
      figures,
      leaders,
      strength,
      shields,
      goods: [g0, g1, g2],
      inn,
      cathedral,
      mage,
      witch,
      cities: [],
    };
    result.push(feat);
    for (let i = 0; i < nodes.length; i++) byNode.set(nodes[i], feat);
    if (r.kind === 'field') fields.push(feat);
  }

  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const citySet = new Set<string>();
    for (let j = 0; j < f.nodes.length; j++) {
      const v = regions.get(f.nodes[j])!;
      const cs = v.r.cities;
      for (let k = 0; k < cs.length; k++) {
        const c = byNode.get(`${v.k}/${cs[k]}`);
        if (c?.complete) citySet.add(c.id);
      }
    }
    if (citySet.size) f.cities = [...citySet];
  }
  return result;
}

export function points(f: Feature, final = false) {
  let n =
    f.kind === 'field'
      ? 3 * f.cities.length
      : f.kind === 'city'
        ? (f.tiles.length + f.shields) * (final ? 1 : f.cathedral ? 3 : 2)
        : f.kind === 'road'
          ? f.tiles.length * (!final && f.inn ? 2 : 1)
          : 9 - f.open;
  if (f.mage) n += f.tiles.length;
  if (f.witch) n = Math.ceil(n / 2);
  return n;
}

export function goldTiles(s: Landscape, f: Feature) {
  if (f.kind !== 'monastery' && f.kind !== 'garden') return f.tiles;
  const p = s.board[f.tiles[0]];
  const out: string[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const k = `${p.x + dx},${p.y + dy}`;
      if (s.board[k]) out.push(k);
    }
  return out;
}

export function frontier(board: Landscape['board']): [number, number][] {
  const seen = new Set<number>();
  const out: [number, number][] = [];
  for (const k in board) {
    const p = board[k];
    for (let d = 0; d < 4; d++) {
      const nx = p.x + directions[d][0];
      const ny = p.y + directions[d][1];
      const packed = (nx + 1024) * 2048 + (ny + 1024);
      if (seen.has(packed)) continue;
      if (!board[`${nx},${ny}`]) {
        seen.add(packed);
        out.push([nx, ny]);
      }
    }
  }
  return out;
}

function findRiverSourceBack(board: Landscape['board']): number {
  for (const k in board) {
    const p = board[k];
    if (tiles[p.id].source) {
      return (tileMeta[p.id].riverPorts![0] + p.rotation + 2) & 3;
    }
  }
  return -1;
}

export function legalPlacement(
  board: Landscape['board'],
  id: string,
  x: number,
  y: number,
  rotation: number,
  riverBack?: number,
) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    !Number.isInteger(rotation) ||
    rotation < 0 ||
    rotation > 3 ||
    board[`${x},${y}`]
  )
    return false;
  const tile = tiles[id];
  const meta = tileMeta[id];
  let touches = false,
    riverTouches = 0;
  for (let side = 0; side < 4; side++) {
    const p = board[`${x + directions[side][0]},${y + directions[side][1]}`];
    if (!p) continue;
    touches = true;
    const a = edge(tile, rotation, side);
    if (a !== edge(tiles[p.id], p.rotation, (side + 2) & 3)) return false;
    if (a === 'V') riverTouches++;
  }
  if (!touches) return false;
  if (meta.hasRiver) {
    if (riverTouches !== 1) return false;
    const rawPorts = meta.riverPorts!;
    const p0 = (rawPorts[0] + rotation) & 3;
    const p1 = rawPorts.length === 2 ? (rawPorts[1] + rotation) & 3 : -1;
    let connected = -1;
    if (board[`${x + directions[p0][0]},${y + directions[p0][1]}`])
      connected = p0;
    else if (
      p1 >= 0 &&
      board[`${x + directions[p1][0]},${y + directions[p1][1]}`]
    )
      connected = p1;
    if (connected >= 0 && p1 >= 0) {
      const out = connected === p0 ? p1 : p0;
      const sourceBack =
        riverBack !== undefined ? riverBack : findRiverSourceBack(board);
      if (sourceBack >= 0 && out === sourceBack) return false;
      const prev =
        board[
          `${x + directions[connected][0]},${y + directions[connected][1]}`
        ];
      const prevRaw = tileMeta[prev.id].riverPorts!;
      if (prevRaw.length === 2) {
        const pp0 = (prevRaw[0] + prev.rotation) & 3;
        const pp1 = (prevRaw[1] + prev.rotation) & 3;
        const back = pp0 === ((connected + 2) & 3) ? pp1 : pp0;
        if (back === out) return false;
      }
    }
  }
  return true;
}

export function placements(board: Landscape['board'], id: string) {
  const cells = frontier(board);
  const riverBack = tileMeta[id].hasRiver ? findRiverSourceBack(board) : -1;
  const out: { x: number; y: number; rotation: number }[] = [];
  for (let i = 0; i < cells.length; i++) {
    const [x, y] = cells[i];
    for (let r = 0; r < 4; r++) {
      if (legalPlacement(board, id, x, y, r, riverBack))
        out.push({ x, y, rotation: r });
    }
  }
  return out;
}

/** Fast O(1)-best-case check used when drawing tiles: stops at the first legal fit. */
export function hasPlacement(board: Landscape['board'], id: string): boolean {
  const riverBack = tileMeta[id].hasRiver ? findRiverSourceBack(board) : -1;
  const seen = new Set<number>();
  for (const k in board) {
    const p = board[k];
    for (let d = 0; d < 4; d++) {
      const nx = p.x + directions[d][0];
      const ny = p.y + directions[d][1];
      const packed = (nx + 1024) * 2048 + (ny + 1024);
      if (seen.has(packed)) continue;
      if (board[`${nx},${ny}`]) continue;
      seen.add(packed);
      for (let r = 0; r < 4; r++) {
        if (legalPlacement(board, id, nx, ny, r, riverBack)) return true;
      }
    }
  }
  return false;
}

import { readOnly } from 'lifetimes';

import type { Position, PositionId, PositionKey, PositionType } from './types.ts';

// The original palette was defined in HSL and then darkened by 20 points of
// lightness; we keep that exact transform but emit native CSS colors.
const hsl = (h: number, s: number, l: number): string => `hsl(${h} ${s}% ${Math.max(0, l - 20)}%)`;

const p = (
  key: PositionKey,
  abbreviation: string,
  name: string,
  plural: string,
  type: PositionType,
  color: string,
): Position => ({ key, id: abbreviation, abbreviation, name, plural, type, color });

/**
 * Position keys are hierarchical: a position's ancestors are the positions whose
 * keys are prefixes of its own (HB 2212 → RB 221 → BALL 22 → SKILL 2), and every
 * position descends from ATH. Mirrored in the t_position table, which the
 * eligibility view (v_player_position) uses; test/sql.test.ts keeps them in sync.
 */
export const positions: readonly Position[] = readOnly(() => [
  p(1, 'ATH', 'Athlete', 'Athletes', 'GROUP', hsl(0, 0, 0)),
  p(2, 'SKILL', 'Skill Position Player', 'Skill Position Players', 'GROUP', hsl(352, 45, 50)),
  p(21, 'QB', 'Quarterback', 'Quarterbacks', 'PRIMARY', hsl(0, 0, 75)),
  p(22, 'BALL', 'Ball Carrier', 'Ball Carriers', 'GROUP', hsl(352, 90, 60)),
  p(221, 'RB', 'Running Back', 'Running Backs', 'PRIMARY', hsl(312, 90, 60)),
  p(2211, 'FB', 'Fullback', 'Fullbacks', 'PRIMARY', hsl(300, 90, 65)),
  p(2212, 'HB', 'Halfback', 'Halfbacks', 'PRIMARY', hsl(325, 90, 65)),
  p(22121, 'SYB', 'Short Yardage Back', 'Short Yardage Backs', 'ROLE', hsl(320, 90, 70)),
  p(22122, '3DB', 'Third Down Back', 'Third Down Backs', 'ROLE', hsl(330, 90, 70)),
  p(222, 'OW', 'Offensive Weapon', 'Offensive Weapons', 'PRIMARY', hsl(350, 90, 60)),
  p(223, 'WR', 'Wide Receiver', 'Wide Receivers', 'PRIMARY', hsl(3, 90, 60)),
  p(2231, 'SR', 'Slot Receiver', 'Slot Receivers', 'ROLE', hsl(0, 90, 65)),
  p(2232, 'OR', 'Outside Receiver', 'Outside Receivers', 'ROLE', hsl(7, 90, 65)),
  p(22321, 'Z', 'Flanker Receiver', 'Flanker Receivers', 'ROLE', hsl(5, 90, 70)),
  p(22322, 'X', 'Split End Receiver', 'Split End Receivers', 'ROLE', hsl(10, 90, 70)),
  p(224, 'TE', 'Tight End', 'Tight Ends', 'PRIMARY', hsl(25, 90, 60)),
  p(2241, 'JKR', 'Joker Tight End', 'Joker Tight Ends', 'ROLE', hsl(15, 90, 65)),
  p(2242, 'HTE', 'H-Back', 'H-Backs', 'ROLE', hsl(20, 90, 60)),
  p(2243, 'FTE', 'Receiving Tight End', 'Receiving Tight Ends', 'ROLE', hsl(30, 90, 65)),
  p(2244, 'YTE', 'Blocking Tight End', 'Blocking Tight Ends', 'ROLE', hsl(35, 90, 65)),
  p(3, 'OL', 'Offensive Line', 'Offensive Linemen', 'GROUP', hsl(53, 90, 50)),
  p(31, 'OT', 'Offensive Tackle', 'Offensive Tackles', 'PRIMARY', hsl(45, 90, 55)),
  p(311, 'LT', 'Left Tackle', 'Left Tackles', 'ROLE', hsl(45, 90, 60)),
  p(312, 'SWT', 'Swing Tackle', 'Swing Tackles', 'ROLE', hsl(50, 90, 60)),
  p(313, 'RT', 'Right Tackle', 'Right Tackles', 'ROLE', hsl(55, 90, 60)),
  p(32, 'IOL', 'Interior Offensive Line', 'Interior Offensive Linemen', 'GROUP', hsl(61, 90, 55)),
  p(321, 'OG', 'Offensive Guard', 'Offensive Guards', 'PRIMARY', hsl(57, 90, 60)),
  p(3211, 'LG', 'Left Guard', 'Left Guards', 'ROLE', hsl(60, 90, 65)),
  p(3212, 'RG', 'Right Guard', 'Right Guards', 'ROLE', hsl(55, 90, 65)),
  p(322, 'OC', 'Offensive Center', 'Offensive Centers', 'PRIMARY', hsl(65, 90, 60)),
  p(4, 'DL', 'Defensive Line', 'Defensive Linemen', 'GROUP', hsl(140, 90, 50)),
  p(41, 'IDL', 'Interior Defensive Line', 'Interior Defensive Linemen', 'GROUP', hsl(119, 90, 55)),
  p(411, 'DT', 'Defensive Tackle', 'Defensive Tackles', 'PRIMARY', hsl(102, 90, 60)),
  p(4111, 'NT', 'Nose Tackle', 'Nose Tackles', 'PRIMARY', hsl(90, 90, 65)),
  p(41111, '0T', 'Two-Gap Nose Tackle', 'Two-Gap Nose Tackles', 'ROLE', hsl(85, 90, 70)),
  p(41112, '1T', 'One-Gap Nose Tackle', 'One-Gap Nose Tackles', 'ROLE', hsl(95, 90, 70)),
  p(4112, '3T', '3 Technique Defensive Tackle', '3 Technique Defensive Tackles', 'ROLE', hsl(115, 90, 65)),
  p(412, '5T', 'Two-Gap Defensive End', 'Two-Gap Defensive Ends', 'PRIMARY', hsl(135, 90, 60)),
  p(42, 'DE', 'One-Gap Defensive End', 'One-Gap Defensive Ends', 'PRIMARY', hsl(162, 90, 55)),
  p(421, 'LDE', 'Left Defensive End', 'Left Defensive Ends', 'ROLE', hsl(160, 90, 60)),
  p(422, 'RDE', 'Right Defensive End', 'Right Defensive Ends', 'ROLE', hsl(165, 90, 60)),
  p(5, 'EDGE', 'Edge Defender', 'Edge Defenders', 'GROUP', hsl(167, 90, 50)),
  p(6, 'LB', 'Linebacker', 'Linebackers', 'GROUP', hsl(181, 90, 50)),
  p(61, '34B', '3-4 Outside Linebacker', '3-4 Outside Linebackers', 'PRIMARY', hsl(172, 90, 55)),
  p(611, 'SLB34', '3-4 Strongside Linebacker', '3-4 Strongside Linebackers', 'ROLE', hsl(170, 90, 60)),
  p(612, 'WLB34', '3-4 Weakside Linebacker', '3-4 Weakside Linebackers', 'ROLE', hsl(175, 90, 60)),
  p(62, 'OBLB', 'Off-Ball Linebacker', 'Off-Ball Linebackers', 'GROUP', hsl(200, 90, 55)),
  p(621, 'ILB', 'Inside Linebacker', 'Inside Linebackers', 'PRIMARY', hsl(187, 90, 60)),
  p(6211, 'HIT', 'Hit Linebacker', 'Hit Linebackers', 'ROLE', hsl(185, 90, 65)),
  p(6212, 'MIKE', 'MIKE Linebacker', 'MIKE Linebackers', 'ROLE', hsl(190, 90, 65)),
  p(6213, 'COVER', 'Coverage Linebacker', 'Coverage Linebackers', 'ROLE', hsl(195, 90, 65)),
  p(622, 'OLB', 'Outside Linebacker', 'Outside Linebackers', 'PRIMARY', hsl(205, 90, 60)),
  p(6221, 'SLB', 'Strongside Linebacker', 'Strongside Linebackers', 'ROLE', hsl(200, 90, 65)),
  p(6222, 'WLB', 'Weakside Linebacker', 'Weakside Linebackers', 'ROLE', hsl(210, 90, 65)),
  p(623, 'HSL', 'Hybrid Safety/Linebacker', 'Hybrid Safety/Linebackers', 'PRIMARY', hsl(257, 90, 55)),
  p(7, 'DB', 'Defensive Back', 'Defensive Backs', 'GROUP', hsl(257, 90, 55)),
  p(71, 'S', 'Safety', 'Safeties', 'PRIMARY', hsl(240, 90, 55)),
  p(711, 'SS', 'Box/Strong Safety', 'Box/Strong Safeties', 'ROLE', hsl(235, 90, 60)),
  p(712, 'FS', 'Deep/Free Safety', 'Deep/Free Safeties', 'ROLE', hsl(245, 90, 60)),
  p(72, 'CB', 'Cornerback', 'Cornerbacks', 'PRIMARY', hsl(275, 90, 55)),
  p(721, 'SCB', 'Slot Cornerback', 'Slot Cornerbacks', 'ROLE', hsl(260, 90, 60)),
  p(722, 'C2CB', 'Cover 2 Cornerback', 'Cover 2 Cornerbacks', 'ROLE', hsl(275, 90, 60)),
  p(723, 'PCB', 'Press Cornerback', 'Press Cornerbacks', 'ROLE', hsl(285, 90, 60)),
  p(8, 'ST', 'Special Teams', 'Special Teams Players', 'GROUP', hsl(0, 0, 50)),
  p(801, 'K', 'Kicker', 'Kickers', 'PRIMARY', hsl(30, 10, 55)),
  p(8011, 'KOS', 'Kickoff Specialist', 'Kickoff Specialists', 'ROLE', hsl(30, 10, 60)),
  p(802, 'P', 'Punter', 'Punters', 'PRIMARY', hsl(250, 10, 55)),
  p(803, 'LS', 'Long Snapper', 'Long Snappers', 'PRIMARY', hsl(250, 10, 55)),
  p(804, 'GUN', 'Gunner', 'Gunners', 'ROLE', hsl(320, 10, 55)),
  p(805, 'PP', 'Punt Protector', 'Punt Protectors', 'ROLE', hsl(170, 5, 55)),
  p(806, 'VICE', 'Vice', 'Vices', 'ROLE', hsl(40, 5, 55)),
  p(807, 'H', 'Holder', 'Holders', 'ROLE', hsl(30, 5, 55)),
  p(808, 'U', 'Upback', 'Upbacks', 'ROLE', hsl(95, 5, 55)),
  p(809, 'PR', 'Punt Returner', 'Punt Returners', 'ROLE', hsl(350, 10, 55)),
  p(810, 'KR', 'Kick Returner', 'Kick Returners', 'ROLE', hsl(10, 10, 55)),
]);

export const ATH: PositionId = 'ATH';
const ATH_KEY = 1;
const EDGE_KEY = 5;

const byId = readOnly(() => new Map(positions.map((pos) => [pos.id, pos])));
const byKey = readOnly(() => new Map(positions.map((pos) => [pos.key, pos])));
const order = readOnly(() => new Map(positions.map((pos, i) => [pos.id, i])));

export const getPositionById = (id: PositionId): Position | undefined => byId.get(id);
export const getPositionByKey = (key: PositionKey): Position | undefined => byKey.get(key);

/** Sorts position ids into canonical (hierarchical, depth-first) order. */
export const sortPositionIds = (ids: readonly PositionId[]): PositionId[] =>
  ids.toSorted((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity));

/** The nearest existing ancestor of a position (ATH for top-level groups); undefined for ATH. */
export const parentOf = (pos: Position): Position | undefined => {
  if (pos.key === ATH_KEY) return undefined;
  const key = String(pos.key);
  for (let len = key.length - 1; len > 0; len -= 1) {
    const parent = byKey.get(Number(key.slice(0, len)));
    if (parent) return parent;
  }
  return byKey.get(ATH_KEY);
};

/** Ancestors from the root (ATH) down to, but excluding, `pos`. */
export const ancestorsOf = (pos: Position): Position[] => {
  const chain: Position[] = [];
  for (let cur = parentOf(pos); cur; cur = parentOf(cur)) chain.unshift(cur);
  return chain;
};

export const childrenOf = (pos: Position): Position[] =>
  positions.filter((candidate) => parentOf(candidate)?.id === pos.id);

/** Finds the nearest known position at or above a (possibly non-existent) key prefix. */
const nearestPosition = (keyPrefix: string): Position => {
  for (let len = keyPrefix.length; len > 0; len -= 1) {
    const pos = byKey.get(Number(keyPrefix.slice(0, len)));
    if (pos) return pos;
  }
  return byKey.get(ATH_KEY)!;
};

/**
 * A player's default position is the most specific position shared by all of
 * their PRIMARY positions. `eligible` comes from the v_player_position view, in
 * implied_order: that order is the final tiebreaker. DL/LB hybrids default to EDGE. If nothing is shared,
 * fall back to the first non-ATH position they're eligible for.
 */
export const defaultPosition = (eligible: readonly Position[]): Position => {
  const primaryKeys = eligible.filter((pos) => pos.type === 'PRIMARY').map((pos) => String(pos.key));
  let common = '';
  for (const key of primaryKeys) {
    if (common === '') {
      common = key;
      continue;
    }
    let i = 0;
    while (i < Math.min(common.length, key.length) && common[i] === key[i]) i += 1;
    if (i === Math.min(common.length, key.length)) {
      // One key is a prefix of the other (e.g. FB 2211 vs RB 221): keep the
      // position found first, which is the more specific one in implied order.
      continue;
    }
    if (i === 0) {
      const pair = new Set([common[0], key[0]]);
      common = pair.has('4') && pair.has('6') ? String(EDGE_KEY) : String(ATH_KEY);
    } else {
      common = common.slice(0, i);
    }
  }

  const pos = common === '' ? byKey.get(ATH_KEY)! : nearestPosition(common);
  if (pos.key === ATH_KEY) {
    return eligible.find((candidate) => candidate.key !== ATH_KEY) ?? pos;
  }
  return pos;
};

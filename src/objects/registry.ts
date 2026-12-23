// Object registry. Adding a type means adding a file and listing it here —
// the main loop never changes.
import type { ObjectTypeDef } from '../types';
import { baubleDef } from './bauble';
import { bellDef } from './bell';
import { crackerDef } from './cracker';
import { gingerbreadDef } from './gingerbread';
import { penguinDef } from './penguin';
import { presentDef } from './present';
import { snowballDef } from './snowball';
import { snowmanDef } from './snowman';
import { sproutDef } from './sprout';
import { starDef } from './star';

const defs: ObjectTypeDef[] = [
  baubleDef,
  presentDef,
  snowballDef,
  bellDef,
  sproutDef,
  crackerDef,
  gingerbreadDef,
  starDef,
  snowmanDef,
  penguinDef,
];

export const REGISTRY: Record<string, ObjectTypeDef> = Object.fromEntries(
  defs.map((d) => [d.type, d]),
);

export function getDef(type: string): ObjectTypeDef {
  const def = REGISTRY[type];
  if (!def) throw new Error(`Unknown object type: ${type}`);
  return def;
}

export function allDefs(): readonly ObjectTypeDef[] {
  return defs;
}

export function commonDefs(): readonly ObjectTypeDef[] {
  return defs.filter((d) => !d.special);
}

export function specialDefs(): readonly ObjectTypeDef[] {
  return defs.filter((d) => d.special);
}
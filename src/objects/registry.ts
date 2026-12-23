// Object registry. Adding a type means adding a file and listing it here —
// the main loop never changes.
import type { ObjectTypeDef } from '../types';
import { baubleDef } from './bauble';

const defs: ObjectTypeDef[] = [baubleDef];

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
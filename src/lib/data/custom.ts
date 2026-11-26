/**
 * Values of the user's own, the ones the catalogue lacks.
 */
import type { CustomAnalyte } from './types';

/** Values of the user's own count as the same when name and unit match */
export const customKey = (name: string, unit: string) => `custom:${name.trim().toLowerCase()}|${unit.trim()}`;

export const findCustom = (list: CustomAnalyte[], name: string, unit: string) => list.find((c) => customKey(c.name, c.unit) === customKey(name, unit));

const slug = (s: string) =>
	s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Reuses a value with the same name and unit, or adds one under a free id */
export function ensureCustom(list: CustomAnalyte[], c: Omit<CustomAnalyte, 'id'> & { id?: string }): CustomAnalyte {
	const same = findCustom(list, c.name, c.unit);
	if (same) return same;

	const name = c.name.trim();
	const base = c.id ?? `x-${slug(name) || 'value'}`;
	let id = base;
	for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}-${n}`;
	const made: CustomAnalyte = { id, name, unit: c.unit.trim() };
	if (c.group) made.group = c.group;
	list.push(made);
	return made;
}

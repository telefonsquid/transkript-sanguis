import { acceptUnit, customKey, ensureCustom, findCustom, parseNum, parseValue, unitFactor } from './data';
import type { Analyte, CustomAnalyte, Result } from './data/types';

/** One result as typed into manual entry or the import preview, every field a string until saved */
export interface EditRow {
	key: string;
	analyte: string | null;
	/** Name of a value of the user's own, created on save when it does not exist yet */
	custom?: string;
	value: string;
	/** A unit the app accepts for the analyte, free text for a value of the user's own */
	unit: string;
	low: string;
	high: string;
	rangeNote: string;
	flag: string;
	note: string;
	/** Name as printed on the report */
	printed?: string;
	/** Kept through edits, no form shows it */
	suspect?: string;
}

export type RowProblem = 'value' | 'range' | 'unit' | 'confirm' | 'analyte' | 'duplicate';

type Lookup = (id: string) => Analyte | undefined;

/** Bounds that are not numbers, or a lower bound above the upper one */
function rangeProblem(low: string, high: string): boolean {
	const [l, h] = [parseNum(low.trim()), parseNum(high.trim())];
	if ((low.trim() && l === undefined) || (high.trim() && h === undefined)) return true;
	return l !== undefined && h !== undefined && l > h;
}

/** What a row stands for | a new value of the user's own is the stored one with the same name and unit */
function identity(row: EditRow, own: CustomAnalyte[]): string | null {
	if (!row.custom) return row.analyte;
	return findCustom(own, row.custom, row.unit)?.id ?? customKey(row.custom, row.unit);
}

/**
 * First problem that blocks saving a row. `siblings` are the other rows of the same draw,
 * `own` the values of the user's own already stored.
 */
export function rowProblem(row: EditRow, siblings: EditRow[], lookup: Lookup, own: CustomAnalyte[] = []): RowProblem | undefined {
	const target = row.custom ? 'custom' : row.analyte ? lookup(row.analyte) : undefined;
	if (!target) return 'analyte';
	if (!parseValue(row.value)) return 'value';
	if (rangeProblem(row.low, row.high)) return 'range';
	if (target !== 'custom' && (!row.unit.trim() || unitFactor(target, row.unit.trim()) === undefined)) return 'unit';

	const id = identity(row, own);
	if (siblings.some((r) => r !== row && identity(r, own) === id)) return 'duplicate';
	return undefined;
}

/** The canonical unit is left out, like everywhere else in stored results */
export function toResult(row: EditRow, analyte: string, canonical?: string): Result {
	const r: Result = { analyte, value: row.value.trim() };
	const unit = row.unit.trim();
	if (unit && unit !== canonical) r.unit = unit;

	const [low, high] = [parseNum(row.low.trim()), parseNum(row.high.trim())];
	if (low !== undefined) r.low = low;
	if (high !== undefined) r.high = high;

	for (const k of ['rangeNote', 'flag', 'printed', 'note', 'suspect'] as const) {
		const v = row[k]?.trim();
		if (v) r[k] = v;
	}
	return r;
}

/** Like `toResult`, a value of the user's own missing from `own` is added to it */
export function saveRow(row: EditRow, own: CustomAnalyte[], lookup: Lookup): Result {
	if (!row.custom) return toResult(row, row.analyte!, lookup(row.analyte!)?.unit);
	const c = ensureCustom(own, { name: row.custom, unit: row.unit });
	return toResult(row, c.id, c.unit);
}

/** A stored result without a unit is in the canonical one */
export function fromResult(r: Result, a: Analyte | undefined, key: string): EditRow {
	const unit = a && r.unit ? (acceptUnit(a, r.unit) ?? r.unit) : (r.unit ?? a?.unit ?? '');
	const bound = (v?: number) => (v === undefined ? '' : String(v));
	return {
		key,
		analyte: r.analyte,
		value: r.value,
		unit,
		low: bound(r.low),
		high: bound(r.high),
		rangeNote: r.rangeNote ?? '',
		flag: r.flag ?? '',
		note: r.note ?? '',
		printed: r.printed,
		suspect: r.suspect
	};
}

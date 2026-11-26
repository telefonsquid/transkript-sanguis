/**
 * Building and joining blood draws.
 */
import type { Draw, Result, Sex } from './types';

/** Draws stay in the order they were taken */
export const byDate = (a: Draw, b: Draw) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`);

/** Draw details as a form holds them, empty fields stay out of the draw */
export interface DrawFields {
	date: string;
	time?: string;
	lab?: string;
	rangesFor?: Sex;
	fasting?: boolean;
	notes?: string[];
	report?: string;
}

export function newDraw(id: string, f: DrawFields, results: Result[]): Draw {
	const draw: Draw = { id, date: f.date, results };
	const lab = f.lab?.trim();
	const notes = (f.notes ?? []).map((n) => n.trim()).filter(Boolean);

	if (f.time) draw.time = f.time;
	if (lab) draw.lab = lab;
	if (f.rangesFor) draw.rangesFor = f.rangesFor;
	if (f.fasting !== undefined) draw.fasting = f.fasting;
	if (notes.length) draw.notes = notes;
	if (f.report) draw.report = f.report;
	return draw;
}

/** Joins a draw read later into the stored one of the same date | stored details stay, newly read values win */
export function mergeDraw(stored: Draw, incoming: Draw): Draw {
	const fresh = new Set(incoming.results.map((r) => r.analyte));
	const notes = [...new Set([...(stored.notes ?? []), ...(incoming.notes ?? [])])];
	const out: Draw = {
		...stored,
		time: stored.time ?? incoming.time,
		lab: stored.lab ?? incoming.lab,
		rangesFor: stored.rangesFor ?? incoming.rangesFor,
		fasting: stored.fasting ?? incoming.fasting,
		notes: notes.length ? notes : undefined,
		results: [...stored.results.filter((r) => !fresh.has(r.analyte)), ...incoming.results]
	};

	// Unset details stay out like in a new draw
	for (const k of ['time', 'lab', 'rangesFor', 'fasting', 'notes'] as const) if (out[k] === undefined) delete out[k];
	return out;
}

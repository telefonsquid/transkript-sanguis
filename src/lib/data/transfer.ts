/**
 * Picking parts of a profile for an export, and adding picked parts of an exported profile to a stored one.
 */
import { ensureCustom } from './custom';
import { byDate } from './draws';
import type { Draw, Profile, ReportMeta } from './types';

/** Parts of a profile that can travel on their own */
export type Part = 'details' | 'phases' | 'draws';

const PARTS: Part[] = ['details', 'phases', 'draws'];

/** A profile in an export file, holding only the parts that were picked */
export type SharedProfile = Partial<Profile> &
	Pick<Profile, 'id' | 'name'> & {
		/** Missing in files from before parts could be picked, those always hold everything */
		parts?: Part[];
	};

/** What of one profile goes into a file or comes out of one */
export interface Picked {
	details: boolean;
	phases: boolean;
	/** Draw ids */
	draws: string[];
}

export const partsOf = (p: SharedProfile): Part[] => p.parts ?? PARTS;

/** Holds only some parts, not a whole profile */
export const isPartial = (p: SharedProfile) => partsOf(p).length < PARTS.length;

export function pickAll(p: SharedProfile): Picked {
	const parts = partsOf(p);
	return {
		details: parts.includes('details'),
		phases: parts.includes('phases'),
		draws: parts.includes('draws') ? (p.draws ?? []).map((d) => d.id) : []
	};
}

export const pickedNothing = (s: Picked) => !s.details && !s.phases && !s.draws.length;

/** Only a profile exported whole counts as backed up */
export const pickedWhole = (p: Profile, s: Picked) => s.details && s.phases && p.draws.every((d) => s.draws.includes(d.id));

export function slice(p: Profile, s: Picked): SharedProfile {
	const out: SharedProfile = { id: p.id, name: p.name, created: p.created, parts: [] };

	if (s.details) {
		out.parts!.push('details');
		Object.assign(out, { therapy: p.therapy, sex: p.sex, birth: p.birth, height: p.height });
	}
	if (s.phases) {
		out.parts!.push('phases');
		out.phases = p.phases;
	}

	// Draws take the reports and own values they point to along
	const draws = p.draws.filter((d) => s.draws.includes(d.id));
	if (draws.length) {
		const used = new Set(draws.flatMap((d) => d.results.map((r) => r.analyte)));
		const reports = new Set(draws.map((d) => d.report));
		out.parts!.push('draws');
		out.draws = draws;
		out.reports = p.reports.filter((r) => reports.has(r.id));
		out.custom = p.custom.filter((c) => used.has(c.id));
	}
	return out;
}

/** How an incoming draw relates to the draws of the profile it goes into */
export type DrawState = 'new' | 'stored' | 'changed' | 'sameDate';

export function drawState(target: Profile | undefined, d: Draw): DrawState {
	const twin = target?.draws.find((x) => x.id === d.id);
	if (twin) return JSON.stringify(twin) === JSON.stringify(d) ? 'stored' : 'changed';
	return target?.draws.some((x) => x.date === d.date) ? 'sameDate' : 'new';
}

/** Everything in the file, minus what the target already holds as is | details only on a new profile */
export function pickForImport(incoming: SharedProfile, target: Profile | undefined): Picked {
	const all = pickAll(incoming);
	if (!target) return all;
	const stored = new Set((incoming.draws ?? []).filter((d) => drawState(target, d) === 'stored').map((d) => d.id));
	return { details: false, phases: all.phases, draws: all.draws.filter((id) => !stored.has(id)) };
}

/**
 * Adds the picked parts of an exported profile to a copy of the target.
 * Draws and phases with the same id replace the stored ones, `pdfs` holds the report ids whose files come along.
 */
export function mergeProfile(target: Profile, incoming: SharedProfile, picked: Picked, pdfs: Set<string>): Profile {
	const out: Profile = { ...target, phases: [...target.phases], reports: [...target.reports], draws: [...target.draws], custom: [...target.custom] };
	const parts = partsOf(incoming);

	if (picked.details && parts.includes('details')) {
		const { name, therapy, sex, birth, height } = incoming;
		Object.assign(out, { name: name || out.name, therapy: therapy ?? 'none', sex, birth, height });
	}

	// The same phase counts once, even under another id
	if (picked.phases && parts.includes('phases')) {
		for (const p of incoming.phases ?? []) {
			const i = out.phases.findIndex((x) => x.id === p.id || (x.start === p.start && x.label === p.label));
			if (i >= 0) out.phases[i] = p;
			else out.phases.push(p);
		}
		out.phases.sort((a, b) => a.start.localeCompare(b.start));
	}

	if (!parts.includes('draws')) return out;
	const draws = (incoming.draws ?? []).filter((d) => picked.draws.includes(d.id));

	// Own values of the target with the same name and unit take over, clashing ids get a new one
	const used = new Set(draws.flatMap((d) => d.results.map((r) => r.analyte)));
	const ids: Record<string, string> = {};
	for (const c of incoming.custom ?? []) if (used.has(c.id)) ids[c.id] = ensureCustom(out.custom, c).id;

	for (const d of draws) {
		const draw: Draw = { ...d, results: d.results.map((r) => ({ ...r, analyte: ids[r.analyte] ?? r.analyte })) };
		const i = out.draws.findIndex((x) => x.id === d.id);
		if (i >= 0) out.draws[i] = draw;
		else out.draws.push(draw);

		const meta = incoming.reports?.find((r) => r.id === d.report);
		if (meta) addReport(out.reports, meta, pdfs.has(meta.id));
	}
	out.draws.sort(byDate);
	return out;
}

/** A stored PDF stays linked unless the import brings its own */
function addReport(list: ReportMeta[], meta: ReportMeta, withFile: boolean) {
	const i = list.findIndex((r) => r.id === meta.id);
	const next = { ...meta, file: withFile ? meta.file : list[i]?.file };
	if (i >= 0) list[i] = next;
	else list.push(next);
}

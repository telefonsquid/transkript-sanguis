import { SLUG } from './app';
import { acceptUnit, analytes, cleanUnit, isIsoDate, parseNum, parseRange, parseValue, suggestUnit, type SharedProfile } from './data';
import type { Analyte, Profile, Sex } from './data/types';
import { desktop, saveFile } from './desktop';
import { fileKey, getFile, putFile } from './files';
import { rowProblem, type EditRow, type RowProblem } from './rows';

const EXPORT_FORMAT = `${SLUG}/export`;
export const DRAWS_FORMAT = `${SLUG}/draws`;

/** Saves a file, false when the desktop save dialog was cancelled */
export async function download(name: string, data: string | Blob, type = 'application/json'): Promise<boolean> {
	const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
	if (desktop) return saveFile(name, blob);

	const url = URL.createObjectURL(blob);
	const link = Object.assign(document.createElement('a'), { href: url, download: name });
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	return true;
}

/* Full backups */

export interface ExportedFile {
	profile: string;
	report: string;
	name: string;
	type: string;
	/** Base64 */
	data: string;
}

export interface ExportFile {
	format: typeof EXPORT_FORMAT;
	/** Version 3 lets a profile carry only some of its parts */
	version: 1 | 2 | 3;
	exported: string;
	profiles: SharedProfile[];
	files?: ExportedFile[];
}

function toBase64(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(bin);
}

function fromBase64(data: string, type: string): Blob {
	const bin = atob(data);
	const bytes = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
	return new Blob([bytes], { type });
}

export async function buildExport(profiles: SharedProfile[], withFiles: boolean): Promise<ExportFile> {
	const out: ExportFile = { format: EXPORT_FORMAT, version: 3, exported: new Date().toISOString(), profiles };
	if (!withFiles) return out;

	out.files = [];
	for (const p of profiles) {
		for (const r of (p.reports ?? []).filter((r) => r.file)) {
			const blob = await getFile(fileKey(p.id, r.id)).catch(() => undefined);
			if (!blob) continue;
			out.files.push({ profile: p.id, report: r.id, name: r.file!.name, type: blob.type || r.file!.type, data: toBase64(await blob.arrayBuffer()) });
		}
	}
	return out;
}

/** Report ids of one exported profile whose PDFs the file carries */
export const carriedFiles = (file: ExportFile, profile: string) => new Set((file.files ?? []).filter((f) => f.profile === profile).map((f) => f.report));

/** Puts the picked PDFs of one exported profile back, under the profile id it was imported into */
export async function restoreFiles(file: ExportFile, from: string, to: string, reports: Set<string>) {
	for (const f of file.files ?? []) {
		if (f.profile === from && reports.has(f.report)) await putFile(fileKey(to, f.report), fromBase64(f.data, f.type));
	}
}

/* Reading pasted or uploaded JSON */

export interface AgentResult {
	analyte?: string | null;
	printed?: string | null;
	value: string | number;
	unit?: string | null;
	low?: number | string | null;
	high?: number | string | null;
	rangeText?: string | null;
	/** Range as one text, version 1 of the format */
	ref?: string | null;
	flag?: string | null;
	note?: string | null;
}

export interface AgentDraw {
	date: string;
	time?: string | null;
	lab?: string | null;
	rangesFor?: Sex | null;
	fasting?: boolean | null;
	notes?: string[] | null;
	results: AgentResult[];
}

export interface DrawsFile {
	format: typeof DRAWS_FORMAT;
	version: 1 | 2;
	draws: AgentDraw[];
	notes?: string[];
}

export type Identified = { kind: 'export'; file: ExportFile } | { kind: 'draws'; file: DrawsFile } | { kind: 'error'; reason: 'json' | 'format' };

/** Chat replies can put prose with braces before the JSON, so a few opening braces get a try */
function findJson(text: string): unknown {
	const end = text.lastIndexOf('}');
	let start = text.indexOf('{');

	// Capped, a broken large file would otherwise be parsed once per brace
	for (let tries = 0; tries < 10 && start >= 0 && start < end; tries++) {
		try {
			return JSON.parse(text.slice(start, end + 1));
		} catch {
			start = text.indexOf('{', start + 1);
		}
	}
	return undefined;
}

/** Accepts the raw answer of a chat assistant, code fences and chatter around the JSON included */
export function identify(text: string): Identified {
	const data = findJson(text);
	if (data === undefined) return { kind: 'error', reason: 'json' };
	if (!data || typeof data !== 'object') return { kind: 'error', reason: 'format' };

	const obj = data as Record<string, unknown>;
	if (obj.format === EXPORT_FORMAT && Array.isArray(obj.profiles)) return { kind: 'export', file: obj as unknown as ExportFile };
	if (Array.isArray(obj.draws) && (obj.format === DRAWS_FORMAT || obj.format === undefined)) {
		const draws = (obj.draws as unknown[]).filter((d): d is AgentDraw => !!d && typeof d === 'object' && Array.isArray((d as AgentDraw).results));
		return { kind: 'draws', file: { format: DRAWS_FORMAT, version: obj.version === 1 ? 1 : 2, draws, notes: Array.isArray(obj.notes) ? (obj.notes as string[]) : undefined } };
	}
	return { kind: 'error', reason: 'format' };
}

/* Matching printed names to the catalogue */

export const normName = (s: string) =>
	s
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.normalize('NFKD')
		.replace(/[^a-z0-9µ]+/g, '');

let nameIndex: Map<string, string> | undefined;

function index(): Map<string, string> {
	if (nameIndex) return nameIndex;
	nameIndex = new Map();
	for (const a of analytes) {
		for (const n of [a.id, a.name.en, a.name.de, ...(a.aliases ?? [])]) {
			const key = normName(n);
			if (key && !nameIndex.has(key)) nameIndex.set(key, a.id);
		}
	}
	return nameIndex;
}

function matchName(name: string | null | undefined): string | undefined {
	if (!name) return undefined;
	return index().get(normName(name));
}

/* Import preview */

export interface PreviewRow extends EditRow {
	printed: string;
	/** Unit as the assistant read it */
	printedUnit: string;
	/** Unit guessed from the value, waits for the user to confirm it */
	suggested: boolean;
	drop?: boolean;
}

export type RowAction = 'import' | 'custom' | 'drop';

export const actionOf = (row: PreviewRow): RowAction => (row.drop ? 'drop' : row.custom ? 'custom' : 'import');

export interface PreviewDraw {
	key: string;
	date: string;
	time: string;
	lab: string;
	rangesFor?: Sex;
	fasting?: boolean;
	notes: string[];
	rows: PreviewRow[];
	/** Merge joins the first draw on the same date, stored or imported before this one */
	mode: 'new' | 'merge' | 'skip';
}

type Lookup = (id: string) => Analyte | undefined;

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

/** Picks the accepted spelling of the printed unit, or a guess the user has to confirm */
export function resolveUnit(row: PreviewRow, lookup: Lookup) {
	const a = row.analyte && !row.custom ? lookup(row.analyte) : undefined;
	if (!a) {
		[row.unit, row.suggested] = [cleanUnit(row.printedUnit), false];
		return;
	}
	const accepted = acceptUnit(a, row.printedUnit);
	const guess = accepted ?? suggestUnit(a, row.printedUnit, [parseValue(row.value)?.value, parseNum(row.low), parseNum(row.high)]);
	[row.unit, row.suggested] = [guess ?? '', !accepted && !!guess];
}

/** A row kept as a value of the user's own is named as printed */
export function setAction(row: PreviewRow, action: RowAction, lookup: Lookup) {
	row.drop = action === 'drop';
	if (action === 'custom') row.custom ??= row.printed || row.analyte || '?';
	if (action === 'import') row.custom = undefined;
	resolveUnit(row, lookup);
}

/** Bounds as numbers win, a range given as text fills them or stays behind as a note */
function rangeOf(r: AgentResult): Pick<PreviewRow, 'low' | 'high' | 'rangeNote'> {
	const text = parseRange(str(r.rangeText ?? r.ref));
	let low = parseNum(r.low);
	let high = parseNum(r.high);
	if (low === undefined && high === undefined) [low, high] = [text?.low, text?.high];
	return { low: low === undefined ? '' : String(low), high: high === undefined ? '' : String(high), rangeNote: text?.note ?? '' };
}

/** Another draw on the same date, stored or kept earlier in the import */
export function clashes(d: PreviewDraw, draws: PreviewDraw[], profile: Profile | null): boolean {
	const before = draws.slice(0, draws.indexOf(d)).filter((x) => x.mode !== 'skip');
	return !!d.date && (!!profile?.draws.some((x) => x.date === d.date) || before.some((x) => x.date === d.date));
}

export function toPreview(file: DrawsFile, profile: Profile | null, lookup: Lookup): PreviewDraw[] {
	const draws = file.draws.map((d, i): PreviewDraw => {
		const rows = (d.results ?? []).map((r, j): PreviewRow => {
			const given = str(r.analyte);
			const id = given && lookup(given) ? given : (matchName(given) ?? matchName(r.printed));
			const printed = str(r.printed) || (id ? '' : given);
			const row: PreviewRow = {
				key: `${i}-${j}`,
				printed,
				analyte: id ?? null,
				custom: id ? undefined : printed || '?',
				value: str(r.value),
				unit: '',
				printedUnit: str(r.unit),
				suggested: false,
				...rangeOf(r),
				flag: str(r.flag),
				note: str(r.note)
			};
			resolveUnit(row, lookup);
			return row;
		});
		return {
			key: String(i),
			date: str(d.date).slice(0, 10),
			time: str(d.time),
			lab: str(d.lab),
			rangesFor: d.rangesFor === 'female' || d.rangesFor === 'male' ? d.rangesFor : undefined,
			fasting: typeof d.fasting === 'boolean' ? d.fasting : undefined,
			notes: (d.notes ?? []).map(str).filter(Boolean),
			rows,
			mode: 'new'
		};
	});
	for (const d of draws) if (clashes(d, draws, profile)) d.mode = 'merge';
	return draws;
}

/** Row checks plus the unit guess that waits for a confirmation */
export function previewProblem(row: PreviewRow, rows: PreviewRow[], lookup: Lookup, profile: Profile): RowProblem | undefined {
	if (row.drop) return undefined;
	const kept = rows.filter((r) => !r.drop);
	return rowProblem(row, kept, lookup, profile.custom) ?? (row.suggested ? 'confirm' : undefined);
}

export function drawProblem(d: PreviewDraw): 'date' | undefined {
	return isIsoDate(d.date) ? undefined : 'date';
}

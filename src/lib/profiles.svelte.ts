import { SLUG } from './app';
import { ageAt, analyteById, analytes as catalogue, buildProfile, byDate, customToAnalyte, mergeProfile, nowIso, parseRange, todayIso, toTime, type Built, type Picked, type SharedProfile, type Subject } from './data';
import type { Analyte, Draw, Phase, Profile, Result, Sex, Therapy } from './data/types';
import { DEMO_IDS, DEMO_VERSION, demoProfiles } from './demo';
import { deleteProfileFiles } from './files';
import { both } from './i18n';

interface Db {
	profiles: Profile[];
	active: string | null;
	/** When both disclaimers were accepted */
	consent: string | null;
	/** Last backup per profile id */
	exported: Record<string, string>;
	demoVersion: number;
}

const KEY = `${SLUG}:db:v1`;

function load(): Db {
	const empty: Db = { profiles: [], active: null, consent: null, exported: {}, demoVersion: 0 };
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		if (!saved || !Array.isArray(saved.profiles)) return withDemos(empty);

		// Older builds kept one date for all profiles, which said nothing about any single one
		delete saved.lastExport;
		return withDemos({ ...empty, ...saved, profiles: saved.profiles.map(normalizeProfile) });
	} catch {
		return withDemos(empty);
	}
}

/** Demo profiles always exist, and an app update with new demo data replaces the stored copies */
function withDemos(db: Db): Db {
	const kept = db.demoVersion === DEMO_VERSION ? db.profiles : db.profiles.filter((p) => !p.demo);
	const missing = demoProfiles().filter((d) => !kept.some((p) => p.id === d.id));
	return { ...db, profiles: [...kept, ...missing], demoVersion: DEMO_VERSION };
}

/** Ranges were stored as one printed text before they got their own bounds */
function migrateRange(r: Result & { ref?: string }): Result {
	if (typeof r.ref !== 'string') return r;
	const { ref, ...rest } = r;
	const range = parseRange(ref);
	return { ...rest, low: rest.low ?? range?.low, high: rest.high ?? range?.high, rangeNote: rest.rangeNote ?? range?.note };
}

/** Fills fields older or hand written data may lack */
export function normalizeProfile(p: Partial<Profile> & { id: string; name: string }): Profile {
	return {
		created: nowIso(),
		therapy: 'none',
		...p,
		phases: p.phases ?? [],
		reports: p.reports ?? [],
		draws: (p.draws ?? []).map((d) => ({ ...d, results: (d.results ?? []).map(migrateRange) })),
		custom: p.custom ?? [],
		demo: DEMO_IDS.includes(p.id) || undefined
	};
}

export const db: Db = $state(load());

let saveError = $state<string | null>(null);

export function persistDb() {
	try {
		localStorage.setItem(KEY, JSON.stringify($state.snapshot(db)));
		saveError = null;
	} catch (e) {
		saveError = e instanceof Error ? e.message : String(e);
	}
}

export const storage = {
	get error() {
		return saveError;
	}
};

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export interface NewProfile {
	name: string;
	therapy: Therapy;
	sex?: Sex;
	birth?: string;
	height?: number;
	hrtStart?: string;
	hrtStartApprox?: boolean;
}

export function createProfile(input: NewProfile): Profile {
	const phases: Phase[] = input.hrtStart
		? [{ id: newId('phase'), label: 'HRT', start: input.hrtStart, approx: input.hrtStartApprox }]
		: [];
	const profile = normalizeProfile({
		id: newId('profile'),
		name: input.name.trim(),
		created: nowIso(),
		therapy: input.therapy,
		sex: input.sex ?? (input.therapy === 'feminizing' ? 'male' : input.therapy === 'masculinizing' ? 'female' : undefined),
		birth: input.birth || undefined,
		height: input.height || undefined,
		phases
	});
	db.profiles.push(profile);
	db.active = profile.id;
	return profile;
}

export function profileById(id: string | null | undefined): Profile | undefined {
	return db.profiles.find((p) => p.id === id);
}

/** Own profiles in the order they were made, demos in their fixed order */
export const lists = {
	get own() {
		return db.profiles.filter((p) => !p.demo);
	},
	get demos() {
		return DEMO_IDS.map(profileById).filter((p) => p !== undefined);
	}
};

export async function deleteProfile(id: string) {
	if (profileById(id)?.demo) return;
	db.profiles = db.profiles.filter((p) => p.id !== id);
	delete db.exported[id];

	// Without an own profile left the start page offers the demo or a new profile
	if (db.active === id) db.active = db.profiles.find((p) => !p.demo)?.id ?? null;

	await deleteFiles(id);
}

/** Puts a demo profile back the way it shipped */
export async function resetDemo(id: string) {
	const fresh = demoProfiles().find((p) => p.id === id);
	const i = db.profiles.findIndex((p) => p.id === id);
	if (!fresh || i < 0) return;
	db.profiles[i] = fresh;
	await deleteFiles(id);
}

async function deleteFiles(profileId: string) {
	try {
		await deleteProfileFiles(profileId);
	} catch {
		// Missing file store only means there were no PDFs
	}
}

export function setActive(id: string) {
	if (profileById(id)) db.active = id;
}

/** Inserts a draw or replaces the one with the same id, kept in date order */
export function saveDraw(profile: Profile, draw: Draw) {
	const i = profile.draws.findIndex((d) => d.id === draw.id);
	if (i >= 0) profile.draws[i] = draw;
	else profile.draws.push(draw);
	profile.draws.sort(byDate);
}

export function deleteDraw(profile: Profile, drawId: string) {
	profile.draws = profile.draws.filter((d) => d.id !== drawId);
}

/**
 * Takes the picked parts of an exported profile in. `into` is an own profile to add to, or 'replace'
 * for a fresh copy in place of the stored one with the same id.
 */
export async function importProfile(incoming: SharedProfile, picked: Picked, pdfs: Set<string>, into: Profile | 'new' | 'replace'): Promise<Profile> {
	if (typeof into === 'object') {
		const merged = normalizeProfile(mergeProfile($state.snapshot(into) as Profile, incoming, picked, pdfs));
		db.profiles[db.profiles.findIndex((p) => p.id === into.id)] = merged;
		return merged;
	}

	if (into === 'replace') {
		db.profiles = db.profiles.filter((p) => p.id !== incoming.id);
		await deleteFiles(incoming.id);
	}
	const id = profileById(incoming.id) ? newId('profile') : incoming.id;
	const base = normalizeProfile({ id, name: incoming.name, created: incoming.created });
	const merged = normalizeProfile(mergeProfile(base, incoming, picked, pdfs));
	db.profiles.push(merged);
	return merged;
}

/** Everything derived from the active profile */
class Current {
	profile = $derived(db.profiles.find((p) => p.id === db.active) ?? null);

	custom = $derived(new Map((this.profile?.custom ?? []).map((c) => [c.id, customToAnalyte(c, both((d) => d.customInfo))])));

	/** Catalogue plus the profile's own values */
	analytes: Analyte[] = $derived([...catalogue, ...this.custom.values()]);

	therapy: Therapy = $derived(this.profile?.therapy ?? 'none');

	age = $derived(ageAt(this.profile?.birth, todayIso()));

	/** Who values are judged for */
	subject: Subject = $derived({ therapy: this.therapy, sex: this.profile?.sex, age: this.age, height: this.profile?.height });

	built: Built = $derived(buildProfile(this.profile, (id) => this.lookup(id)));

	/** First phase start as a time, only on HRT profiles */
	hrtStart = $derived(this.built.hrtStart ? toTime(this.built.hrtStart) : undefined);

	phase(id: string) {
		return this.built.phases.find((p) => p.id === id);
	}

	lookup(id: string): Analyte | undefined {
		return analyteById.get(id) ?? this.custom.get(id);
	}
}

export const current = new Current();

export const lookup = (id: string) => current.lookup(id);

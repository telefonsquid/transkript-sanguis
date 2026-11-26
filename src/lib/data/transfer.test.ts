/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { drawState, mergeProfile, pickAll, pickForImport, pickedWhole, slice } from './transfer';
import type { Draw, Profile } from './types';

const draw = (id: string, date: string, extra: Partial<Draw> = {}): Draw => ({ id, date, results: [{ analyte: 'estradiol', value: '100', unit: 'pg/mL' }], ...extra });

const profile = (extra: Partial<Profile> = {}): Profile => ({
	id: 'p',
	name: 'Test',
	created: '2026-01-01',
	therapy: 'feminizing',
	sex: 'male',
	birth: '1990',
	height: 170,
	phases: [{ id: 'ph1', label: 'Oral', start: '2025-04-01' }],
	reports: [
		{ id: 'r1', lab: 'Lab', file: { name: 'a.pdf', type: 'application/pdf', size: 1 } },
		{ id: 'r2', lab: 'Lab' }
	],
	draws: [draw('d1', '2025-03-01', { report: 'r1' }), draw('d2', '2025-06-01', { report: 'r2', results: [{ analyte: 'x-zinc', value: '5', unit: 'µg/dL' }] })],
	custom: [{ id: 'x-zinc', name: 'Zinc', unit: 'µg/dL' }],
	...extra
});

const empty = (extra: Partial<Profile> = {}): Profile => ({ id: 'q', name: 'Other', created: '2026-01-01', therapy: 'none', phases: [], reports: [], draws: [], custom: [], ...extra });

describe('slice', () => {
	test('keeps only the picked parts and what the picked draws point to', () => {
		const out = slice(profile(), { details: false, phases: false, draws: ['d2'] });
		expect(out.parts).toEqual(['draws']);
		expect(out.therapy).toBeUndefined();
		expect(out.phases).toBeUndefined();
		expect(out.draws?.map((d) => d.id)).toEqual(['d2']);
		expect(out.reports?.map((r) => r.id)).toEqual(['r2']);
		expect(out.custom?.map((c) => c.id)).toEqual(['x-zinc']);
	});

	test('a whole pick round trips', () => {
		const p = profile();
		expect(pickedWhole(p, pickAll(p))).toBe(true);
		expect(slice(p, pickAll(p))).toMatchObject({ therapy: 'feminizing', phases: p.phases, draws: p.draws });
	});

	test('older files without parts count as whole', () => {
		expect(pickAll({ id: 'p', name: 'x', draws: [draw('d1', '2025-01-01')] })).toEqual({ details: true, phases: true, draws: ['d1'] });
	});
});

describe('import picks', () => {
	test('draws already stored as they are start unpicked, details stay put on a merge', () => {
		const target = profile();
		const newer = profile({ draws: [...target.draws, draw('d3', '2025-09-01')] });
		const incoming = slice(newer, pickAll(newer));
		expect(pickForImport(incoming, target)).toEqual({ details: false, phases: true, draws: ['d3'] });
		expect(pickForImport(incoming, undefined).details).toBe(true);
	});

	test('draw states', () => {
		const target = profile();
		expect(drawState(target, target.draws[0])).toBe('stored');
		expect(drawState(target, { ...target.draws[0], lab: 'Changed' })).toBe('changed');
		expect(drawState(target, draw('other', '2025-03-01'))).toBe('sameDate');
		expect(drawState(target, draw('other', '2025-03-02'))).toBe('new');
	});
});

describe('mergeProfile', () => {
	test('a timeline alone leaves draws and details untouched', () => {
		const target = empty({ draws: [draw('t1', '2024-01-01')] });
		const out = mergeProfile(target, slice(profile(), { details: false, phases: true, draws: [] }), { details: true, phases: true, draws: [] }, new Set());
		expect(out.phases.map((p) => p.id)).toEqual(['ph1']);
		expect(out.draws.map((d) => d.id)).toEqual(['t1']);
		expect(out.therapy).toBe('none');
		expect(target.phases).toEqual([]);
	});

	test('the same phase under another id counts once', () => {
		const target = empty({ phases: [{ id: 'mine', label: 'Oral', start: '2025-04-01' }] });
		const out = mergeProfile(target, slice(profile(), pickAll(profile())), { details: false, phases: true, draws: [] }, new Set());
		expect(out.phases).toHaveLength(1);
	});

	test('own values are reused by name and unit, clashing ids get a new one', () => {
		const target = empty({ custom: [{ id: 'x-zinc', name: 'Copper', unit: 'µg/dL' }] });
		const out = mergeProfile(target, slice(profile(), pickAll(profile())), { details: false, phases: false, draws: ['d2'] }, new Set());
		expect(out.custom.map((c) => c.id)).toEqual(['x-zinc', 'x-zinc-2']);
		expect(out.draws[0].results[0].analyte).toBe('x-zinc-2');

		const again = mergeProfile(out, slice(profile(), pickAll(profile())), { details: false, phases: false, draws: ['d2'] }, new Set());
		expect(again.custom).toHaveLength(2);
	});

	test('draws with the same id replace the stored ones and stay in date order', () => {
		const target = profile();
		const incoming = slice(profile({ draws: [draw('d0', '2024-01-01'), { ...target.draws[0], lab: 'New lab' }] }), { details: false, phases: false, draws: ['d0', 'd1'] });
		const out = mergeProfile(target, incoming, { details: false, phases: false, draws: ['d0', 'd1'] }, new Set());
		expect(out.draws.map((d) => [d.id, d.lab])).toEqual([
			['d0', undefined],
			['d1', 'New lab'],
			['d2', undefined]
		]);
	});

	test('a PDF link only comes along with its file, a stored one stays', () => {
		const incoming = slice(profile(), pickAll(profile()));
		const without = mergeProfile(empty(), incoming, { details: false, phases: false, draws: ['d1'] }, new Set());
		expect(without.reports[0].file).toBeUndefined();
		const withFile = mergeProfile(empty(), incoming, { details: false, phases: false, draws: ['d1'] }, new Set(['r1']));
		expect(withFile.reports[0].file?.name).toBe('a.pdf');
		const stored = mergeProfile(profile(), incoming, { details: false, phases: false, draws: ['d1'] }, new Set());
		expect(stored.reports.find((r) => r.id === 'r1')?.file?.name).toBe('a.pdf');
	});
});

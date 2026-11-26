/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { byDate, mergeDraw, newDraw } from './draws';
import type { Draw } from './types';

describe('newDraw', () => {
	test('leaves empty details out', () => {
		expect(newDraw('d', { date: '2026-01-01', time: '', lab: ' ', notes: [' ', ''] }, [])).toEqual({ id: 'd', date: '2026-01-01', results: [] });
		expect(newDraw('d', { date: '2026-01-01', lab: ' Lab ', fasting: false, notes: [' a '] }, [])).toEqual({ id: 'd', date: '2026-01-01', lab: 'Lab', fasting: false, notes: ['a'], results: [] });
	});
});

describe('mergeDraw', () => {
	const stored: Draw = { id: 's', date: '2026-01-01', lab: 'Old', notes: ['a'], results: [{ analyte: 'tsh', value: '1' }, { analyte: 'ft4', value: '10' }] };

	test('stored details stay, missing ones are filled, notes join once', () => {
		const out = mergeDraw(stored, { id: 'i', date: '2026-01-01', lab: 'New', time: '08:00', notes: ['a', 'b'], results: [] });
		expect(out).toMatchObject({ id: 's', lab: 'Old', time: '08:00', notes: ['a', 'b'] });
		expect('fasting' in out).toBe(false);
	});

	test('newly read values replace the stored ones of the same analyte', () => {
		const out = mergeDraw(stored, { id: 'i', date: '2026-01-01', results: [{ analyte: 'tsh', value: '2' }] });
		expect(out.results).toEqual([
			{ analyte: 'ft4', value: '10' },
			{ analyte: 'tsh', value: '2' }
		]);
	});
});

test('byDate sorts by date, then time', () => {
	const draws: Draw[] = [
		{ id: 'b', date: '2026-01-01', time: '09:00', results: [] },
		{ id: 'c', date: '2026-02-01', results: [] },
		{ id: 'a', date: '2026-01-01', results: [] }
	];
	expect(draws.sort(byDate).map((d) => d.id)).toEqual(['a', 'b', 'c']);
});

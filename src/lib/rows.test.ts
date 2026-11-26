/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { analyteById } from './data/catalogue';
import { fromResult, rowProblem, saveRow, toResult, type EditRow } from './rows';

const estradiol = analyteById.get('estradiol')!;
const lookup = (id: string) => analyteById.get(id);

const row = (extra: Partial<EditRow> = {}): EditRow => ({
	key: 'r',
	analyte: 'estradiol',
	value: '120',
	unit: 'pg/ml',
	low: '',
	high: '',
	rangeNote: '',
	flag: '',
	note: '',
	...extra
});

describe('rowProblem', () => {
	test('names the first thing that blocks saving', () => {
		expect(rowProblem(row({ analyte: null }), [], lookup)).toBe('analyte');
		expect(rowProblem(row({ value: 'high' }), [], lookup)).toBe('value');
		expect(rowProblem(row({ low: '40', high: '20' }), [], lookup)).toBe('range');
		expect(rowProblem(row({ unit: 'U/l' }), [], lookup)).toBe('unit');
		expect(rowProblem(row(), [row({ key: 'other' })], lookup)).toBe('duplicate');
		expect(rowProblem(row({ low: '20', high: '40' }), [], lookup)).toBeUndefined();
	});

	test("a value of the user's own skips the unit check", () => {
		expect(rowProblem(row({ analyte: null, custom: 'Zinc', unit: 'furlongs' }), [], lookup)).toBeUndefined();
	});

	test("a new value of the user's own clashes with a stored one of the same name and unit", () => {
		const own = [{ id: 'x-zinc', name: 'Zinc', unit: 'µg/dL' }];
		const typed = row({ analyte: null, custom: 'zinc', unit: 'µg/dL' });
		expect(rowProblem(typed, [typed, row({ key: 'other', analyte: 'x-zinc', unit: 'µg/dL' })], lookup, own)).toBe('duplicate');
		expect(rowProblem(typed, [typed, row({ key: 'other', analyte: null, custom: 'Zinc ', unit: 'µg/dL' })], lookup)).toBe('duplicate');
	});
});

describe('saveRow', () => {
	test("creates a missing value of the user's own once", () => {
		const own: { id: string; name: string; unit: string }[] = [];
		const typed = row({ analyte: null, custom: 'Zinc', unit: 'µg/dL' });
		expect(saveRow(typed, own, lookup)).toEqual({ analyte: 'x-zinc', value: '120' });
		expect(saveRow(typed, own, lookup).analyte).toBe('x-zinc');
		expect(own).toHaveLength(1);
	});
});

describe('toResult and fromResult', () => {
	test('round trip keeps what was printed', () => {
		const edited = row({ unit: 'pmol/l', low: '0,5', high: ' ', printed: 'Östradiol', note: ' ' });
		const r = toResult(edited, 'estradiol', estradiol.unit);
		expect(r).toEqual({ analyte: 'estradiol', value: '120', unit: 'pmol/l', low: 0.5, printed: 'Östradiol' });
		expect(fromResult(r, estradiol, 'r')).toEqual({ ...row({ unit: 'pmol/l', low: '0.5' }), printed: 'Östradiol' });
	});

	test('the canonical unit is left out', () => {
		expect(toResult(row({ unit: estradiol.unit }), 'estradiol', estradiol.unit).unit).toBeUndefined();
		expect(fromResult({ analyte: 'estradiol', value: '1' }, estradiol, 'r').unit).toBe(estradiol.unit);
	});

	test('a suspect flag survives an edit', () => {
		const r = { analyte: 'estradiol', value: '120', suspect: 'aged sample' };
		expect(toResult(fromResult(r, estradiol, 'r'), 'estradiol', estradiol.unit)).toEqual(r);
	});
});

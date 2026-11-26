/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { customKey, ensureCustom, findCustom } from './custom';

test('name matches without case and spaces, unit only without spaces', () => {
	expect(customKey(' Zinc ', 'µg/dL ')).toBe(customKey('zinc', 'µg/dL'));
	expect(customKey('Zinc', 'µg/dl')).not.toBe(customKey('Zinc', 'µg/dL'));
	expect(findCustom([{ id: 'x-zinc', name: 'Zinc', unit: 'µg/dL' }], 'zinc ', 'µg/dL')?.id).toBe('x-zinc');
});

test('ensureCustom keeps a free id and reuses a twin', () => {
	const list = [{ id: 'x-a', name: 'A', unit: 'mg' }];
	expect(ensureCustom(list, { name: 'a ', unit: 'mg' }).id).toBe('x-a');
	expect(ensureCustom(list, { name: 'A', unit: 'g' }).id).toBe('x-a-2');
	expect(ensureCustom(list, { id: 'x-b', name: 'B', unit: 'g' }).id).toBe('x-b');
	expect(ensureCustom(list, { name: ' C ', unit: ' l ' })).toMatchObject({ name: 'C', unit: 'l' });
});

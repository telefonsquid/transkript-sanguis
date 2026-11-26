<script lang="ts">
	import type { Snippet } from 'svelte';
	import { unitChoices } from '../data';
	import type { Analyte } from '../data/types';
	import { t } from '../i18n';
	import type { EditRow, RowProblem } from '../rows';

	interface Props {
		row: EditRow;
		/** Catalogue value of the row, its units come as a list | without one the unit is free text */
		analyte?: Analyte;
		problem?: RowProblem;
		onunit?: () => void;
		/** Below the unit, for hints about how it was read */
		unitNote?: Snippet;
	}

	let { row = $bindable(), analyte, problem, onunit, unitNote }: Props = $props();

	const cell = 'h-8 w-full rounded-md bg-surface px-2 text-sm';
	const edge = (field: RowProblem) => (problem === field ? 'border-[var(--critical)]' : field === 'unit' && problem === 'confirm' ? 'border-[var(--serious)]' : 'border-line');

	// A converted spelling outside the usual list stays pickable
	const units = $derived.by(() => {
		const list = analyte ? unitChoices(analyte) : [];
		return row.unit && !list.includes(row.unit) ? [row.unit, ...list] : list;
	});
</script>

<input bind:value={row.value} placeholder={t.manual.valueHint} inputmode="decimal" aria-label={t.manual.printedValue} class={['num', cell, edge('value')]} />
<div class="grid content-start gap-1">
	{#if analyte}
		<select bind:value={row.unit} onchange={onunit} aria-label={t.manual.unit} class={[cell, 'py-0 pr-7', !row.unit && 'empty', edge('unit')]}>
			{#if !row.unit}<option value="" disabled>{t.manual.pickUnit}</option>{/if}
			{#each units as u (u)}<option value={u}>{u}</option>{/each}
		</select>
	{:else}
		<input bind:value={row.unit} placeholder={t.manual.customUnit} aria-label={t.manual.unit} class={[cell, edge('unit')]} />
	{/if}
	{@render unitNote?.()}
</div>
<div class="grid content-start gap-1" title={t.manual.rangeHelp}>
	<div class="flex items-center gap-1">
		<input bind:value={row.low} placeholder={t.manual.low} inputmode="decimal" aria-label={t.manual.low} class={['num', cell, edge('range')]} />
		<span class="text-ink-3">–</span>
		<input bind:value={row.high} placeholder={t.manual.high} inputmode="decimal" aria-label={t.manual.high} class={['num', cell, edge('range')]} />
	</div>
	{#if row.rangeNote}<input bind:value={row.rangeNote} aria-label={t.manual.note} class="h-6 w-full rounded border-line bg-surface px-1.5 text-[11px] text-ink-2" />{/if}
</div>

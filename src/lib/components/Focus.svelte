<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { stats, unitOf } from '../analysis';
	import Chart from '../chart/Chart.svelte';
	import { groupById } from '../data';
	import { nameOf, t, tx } from '../i18n';
	import { current, lookup } from '../profiles.svelte';
	import { filtered, settings } from '../state.svelte';
	import { bandsFor, chartProps, seriesFor, useLog } from '../view.svelte';
	import Card from './Card.svelte';
	import FocusHeader from './focus/FocusHeader.svelte';
	import FocusInfo from './focus/FocusInfo.svelte';
	import FocusRefs from './focus/FocusRefs.svelte';
	import FocusResults from './focus/FocusResults.svelte';
	import FocusStats from './focus/FocusStats.svelte';

	interface Props {
		id: string;
	}

	let { id }: Props = $props();

	const a = $derived(lookup(id)!);
	const group = $derived(groupById.get(a.group)!);
	const unit = $derived(unitOf(a, settings.units));

	const series = $derived(seriesFor(a.id));
	const ms = $derived(filtered.byAnalyte.get(a.id) ?? []);
	const all = $derived(current.built.measurements.filter((m) => m.analyte === a.id));
	const hiddenCount = $derived(all.length - ms.length);
	const st = $derived(stats(ms));

	let highlight: string | null = $state(null);

	/** Bands switched on or off by hand, the rest follow the display setting */
	let shown: Record<string, boolean> = $state({});

	const bands = $derived(bandsFor(a.id).map((b) => ({ ...b, filled: shown[b.id] ?? b.filled })));

	function toggleBand(id: string) {
		shown[id] = !bands.find((b) => b.id === id)?.filled;
	}

	const order = $derived(filtered.visible.map((x) => x.id));
	const idx = $derived(order.indexOf(a.id));
	const prevId = $derived(idx > 0 ? order[idx - 1] : undefined);
	const nextId = $derived(idx >= 0 && idx < order.length - 1 ? order[idx + 1] : undefined);

	function onkeydown(e: KeyboardEvent) {
		if ((e.target as HTMLElement).closest('input, select, textarea')) return;
		if (e.key === ']' && nextId) goto(resolve('/analyte/[id]', { id: nextId }));
		if (e.key === '[' && prevId) goto(resolve('/analyte/[id]', { id: prevId }));
	}
</script>

<svelte:window {onkeydown} />

<div class="mx-auto max-w-[1500px] p-4">
	<div class="rise mb-3 flex items-center justify-between text-xs text-ink-3">
		<div class="flex items-center gap-1.5">
			<a href={resolve('/')} class="hover:text-ink">{t.focus.back}</a>
			<span>/</span>
			<span>{tx(group.label)}</span>
		</div>
		<div class="flex items-center gap-1">
			{#if prevId}
				<a href={resolve('/analyte/[id]', { id: prevId })} class="rounded-md border border-line px-2 py-0.5 hover:bg-hover hover:text-ink" title={t.focus.prevTitle}>← {nameOf(lookup(prevId)!)}</a>
			{/if}
			{#if nextId}
				<a href={resolve('/analyte/[id]', { id: nextId })} class="rounded-md border border-line px-2 py-0.5 hover:bg-hover hover:text-ink" title={t.focus.nextTitle}>{nameOf(lookup(nextId)!)} →</a>
			{/if}
		</div>
	</div>

	<FocusHeader {a} {st} />

	<div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
		<div class="min-w-0 space-y-4">
			<section class="rise rounded-lg border border-line bg-surface p-3" style:--i="2" data-hero={a.id}>
				{#if hiddenCount > 0}
					<div class="mb-2 text-[11px] text-ink-3">{t.focus.hidden(hiddenCount)}</div>
				{/if}
				<Chart
					series={[series]}
					{bands}
					{...chartProps([series])}
					height={400}
					rails
					log={useLog(a.id)}
					labels={settings.labels === 'last' ? 'all' : settings.labels}
					yTitle={unit}
					{highlight}
					onbandhover={(b) => (highlight = b)}
					onbandclick={toggleBand}
					ariaLabel={t.chart.ariaChart(`${nameOf(a)} (${unit})`)}
				/>
				<div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-3">
					<span>{t.focus.legend.measured}</span>
					<span>{t.focus.legend.censored}</span>
					<span>{t.focus.legend.derived}</span>
					<span>{t.focus.legend.suspect}</span>
					<span><span style:color="var(--high)">◯</span> {t.focus.legend.outside(t.basis[settings.basis])}</span>
					<span>{t.focus.legend.phase}</span>
				</div>
			</section>

			<FocusRefs {a} {ms} {bands} bind:highlight ontoggle={toggleBand} />
			<FocusResults {a} {ms} />
		</div>

		<aside class="space-y-4">
			<FocusInfo {a} />
			<FocusStats {a} {st} />
		</aside>
	</div>

	{#if a.related?.length}
		{const related = $derived(a.related.filter((r) => current.built.measurements.some((m) => m.analyte === r)))}
		{#if related.length}
			<section class="mt-6">
				<h2 class="mb-2 text-sm font-semibold">{t.focus.related}</h2>
				<div class="grid gap-3" style:grid-template-columns="repeat(auto-fill, minmax(280px, 1fr))">
					{#each related as r (r)}
						<Card analyte={lookup(r)!} height={110} />
					{/each}
				</div>
			</section>
		{/if}
	{/if}
</div>

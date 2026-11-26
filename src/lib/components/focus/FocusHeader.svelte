<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { boundsLabel, convert, decimalsOf, fmtBounds, fmtDate, fmtNum, fmtValue, unitOf, type Stats } from '../../analysis';
	import { groupById } from '../../data';
	import type { Analyte } from '../../data/types';
	import { altNameOf, nameOf, t, tx } from '../../i18n';
	import { fly } from '../../motion.svelte';
	import { settings, toggle } from '../../state.svelte';
	import StatusMark from '../../ui/StatusMark.svelte';
	import { hrtText, judge } from '../../view.svelte';

	interface Props {
		a: Analyte;
		st: Stats;
	}

	let { a, st }: Props = $props();

	const units = $derived(settings.units);
	const unit = $derived(unitOf(a, units));
	const dec = $derived(decimalsOf(a, units));
	const alt = $derived(altNameOf(a));
	const group = $derived(groupById.get(a.group)!);

	const last = $derived(st.last);
	const lastBounds = $derived(last ? judge(last).bounds : undefined);
	const lastStatus = $derived(last ? judge(last).status : 'none');

	function addToCompare() {
		settings.compare = [...new Set([...settings.compare, a.id])];
		settings.view = 'compare';
		goto(resolve('/'));
	}
</script>

<header class="rise mb-4 flex flex-wrap items-end justify-between gap-4" style:--i="1">
	<div class="min-w-0">
		<h1 class="text-2xl font-semibold tracking-tight text-ink">
			{nameOf(a)}
			{#if alt}<span class="ml-1 text-lg font-normal text-ink-3">{alt}</span>{/if}
		</h1>
		<div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
			<span class="rounded bg-surface-3 px-1.5 py-0.5">{tx(group.label)}</span>
			<span class="num rounded bg-surface-3 px-1.5 py-0.5">{unit}{a.si && units === 'conv' ? ` · ${t.focus.siHint(a.si.unit, fmtNum(a.si.factor, String(a.si.factor).split('.')[1]?.length ?? 0))}` : ''}</span>
			{#if a.derived}<span class="rounded bg-surface-3 px-1.5 py-0.5">{t.focus.computed}</span>{/if}
			{#each a.aliases ?? [] as alias (alias)}
				<span class="rounded border border-line px-1.5 py-0.5 text-ink-3">{alias}</span>
			{/each}
			<button type="button" onclick={() => (settings.pinned = toggle(settings.pinned, a.id))} class="rounded border border-line px-1.5 py-0.5 hover:bg-hover">
				{settings.pinned.includes(a.id) ? t.focus.pinned : t.focus.pin}
			</button>
			<button type="button" onclick={addToCompare} class="rounded border border-line px-1.5 py-0.5 hover:bg-hover">{t.focus.addCompare}</button>
		</div>
	</div>

	{#if last}
		<div class="text-right">
			<div class="flex items-baseline justify-end gap-2">
				{#key fmtValue(a, last, units)}
					<span class="text-5xl font-semibold tracking-tight text-ink" in:fly={{ y: 14, duration: 320 }}>{fmtValue(a, last, units)}</span>
				{/key}
				<span class="text-sm text-ink-3">{unit}</span>
			</div>
			<div class="mt-1 text-xs text-ink-2">
				<StatusMark status={lastStatus} />
				{lastStatus === 'none' ? t.focus.status.none : t.focus.status[lastStatus](lastBounds ? boundsLabel(lastBounds) : '')}
				{#if lastBounds}<span class="num text-ink-3">({fmtBounds(a, lastBounds, units)})</span>{/if}
			</div>
			<div class="num mt-0.5 text-[11px] text-ink-3">
				{fmtDate(last.t)}{#if hrtText(last.t)} · {hrtText(last.t)}{/if} · {last.lab || t.common.noLab}
				{#if st.prev && !last.censor && !st.prev.censor}
					{const d = $derived(convert(a, last.value, units) - convert(a, st.prev.value, units))}
					· {d >= 0 ? '+' : '−'}{fmtNum(Math.abs(d), dec)} {t.focus.vs(fmtDate(st.prev.t))}
				{/if}
			</div>
		</div>
	{/if}
</header>

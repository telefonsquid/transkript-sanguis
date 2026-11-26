<script lang="ts">
	import { convert, decimalsOf, fmtDate, fmtNum, fmtValue, unitOf, type Stats } from '../../analysis';
	import type { Analyte } from '../../data/types';
	import { t } from '../../i18n';
	import { current } from '../../profiles.svelte';
	import { settings } from '../../state.svelte';

	interface Props {
		a: Analyte;
		st: Stats;
	}

	let { a, st }: Props = $props();

	const units = $derived(settings.units);
	const dec = $derived(decimalsOf(a, units));
	const conv = (v: number | undefined) => (v === undefined ? '—' : fmtNum(convert(a, v, units), dec));
</script>

<section class="rise rounded-lg border border-line bg-surface p-4" style:--i="4">
	<h2 class="mb-2 text-sm font-semibold">{t.focus.stats.title} <span class="font-normal text-ink-3">· {unitOf(a, units)}</span></h2>
	<dl class="num grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
		<dt class="text-ink-3">{t.focus.stats.n}</dt><dd class="text-right text-ink">{st.n}</dd>
		<dt class="text-ink-3">{t.focus.stats.first}</dt><dd class="text-right text-ink">{st.first ? fmtDate(st.first.t) : '—'}</dd>
		<dt class="text-ink-3">{t.focus.stats.min}</dt><dd class="text-right text-ink">{st.min ? fmtValue(a, st.min, units) : '—'} <span class="text-ink-3">{st.min ? fmtDate(st.min.t) : ''}</span></dd>
		<dt class="text-ink-3">{t.focus.stats.max}</dt><dd class="text-right text-ink">{st.max ? fmtValue(a, st.max, units) : '—'} <span class="text-ink-3">{st.max ? fmtDate(st.max.t) : ''}</span></dd>
		<dt class="text-ink-3">{t.focus.stats.mean}</dt><dd class="text-right text-ink">{conv(st.mean)}{st.sd !== undefined ? ` ± ${conv(st.sd)}` : ''}</dd>
		<dt class="text-ink-3">{t.focus.stats.median}</dt><dd class="text-right text-ink">{conv(st.median)}</dd>
		{#if current.hrtStart !== undefined}
			<dt class="text-ink-3">{t.focus.stats.pre}</dt><dd class="text-right text-ink">{conv(st.preMean)}</dd>
			<dt class="text-ink-3">{t.focus.stats.hrt}</dt><dd class="text-right text-ink">{conv(st.hrtMean)}</dd>
			{#if st.preMean !== undefined && st.hrtMean !== undefined && st.preMean !== 0}
				{const diff = $derived(st.hrtMean - st.preMean)}
				<dt class="text-ink-3">{t.focus.stats.change}</dt>
				<dd class="text-right text-ink">{diff >= 0 ? '+' : '−'}{conv(Math.abs(diff))} <span class="text-ink-3">({diff >= 0 ? '+' : '−'}{fmtNum(Math.abs((diff / st.preMean) * 100), 0)} %)</span></dd>
			{/if}
			<dt class="text-ink-3" title={t.focus.stats.slopeTitle}>{t.focus.stats.slope}</dt>
			<dd class="text-right text-ink">{st.slopePerYear !== undefined ? `${st.slopePerYear >= 0 ? '+' : '−'}${conv(Math.abs(st.slopePerYear))} ${t.focus.stats.perYear}` : '—'}</dd>
		{/if}
	</dl>
	<p class="mt-3 text-[11px] text-ink-3">{t.focus.stats.note}</p>
</section>

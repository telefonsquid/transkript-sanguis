<script lang="ts">
	import { fmtBounds, fmtDate, fmtLabRef, sexName, unitOf } from '../../analysis';
	import type { ChartBand } from '../../chart/types';
	import { sourceById, KIND_ORDER, bestRef, refBounds, refsFor, statusOf } from '../../data';
	import type { Analyte, Measurement, Sex } from '../../data/types';
	import { t, tx } from '../../i18n';
	import { pop } from '../../motion.svelte';
	import { current } from '../../profiles.svelte';
	import { settings } from '../../state.svelte';
	import StatusMark from '../../ui/StatusMark.svelte';

	interface Props {
		a: Analyte;
		/** Shown measurements, oldest first */
		ms: Measurement[];
		bands: ChartBand[];
		/** Band lit on the chart and here */
		highlight: string | null;
		ontoggle: (id: string) => void;
	}

	let { a, ms, bands, highlight = $bindable(), ontoggle }: Props = $props();

	const unit = $derived(unitOf(a, settings.units));
	const refs = $derived([...refsFor(a, current.subject)].sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind)));
	const primary = $derived(bestRef(a, current.subject));
	const last = $derived(ms.at(-1));
	const labOn = $derived(!!bands.find((b) => b.id === 'lab')?.filled);

	/** Distinct printed lab ranges in order of appearance, a switch between male and female ranges shows here */
	const labRanges = $derived.by(() => {
		const out: { text: string; lab: string; sex?: string; from: number; to: number }[] = [];
		for (const m of ms) {
			if (!m.labRef) continue;
			const { low, high } = m.labRef.printed;
			const bounds = low !== undefined || high !== undefined;
			const text = `${fmtLabRef(m.labRef)}${bounds ? ` ${m.printedUnit ?? a.unit}` : ''}`;
			const key = `${text}|${m.lab}|${m.rangesFor}`;
			const prev = out.at(-1);
			if (prev && `${prev.text}|${prev.lab}|${prev.sex}` === key) prev.to = m.t;
			else out.push({ text, lab: m.lab || t.common.noLab, sex: m.rangesFor, from: m.t, to: m.t });
		}
		return out;
	});
</script>

{#snippet chip(id: string, on: boolean, label: string)}
	<td class="w-12 py-2 pl-3">
		<button
			type="button"
			role="switch"
			aria-checked={on}
			aria-label={label}
			class="band-chip"
			onclick={(e) => {
				e.stopPropagation();
				ontoggle(id);
			}}><span class="band-fill"></span></button
		>
	</td>
{/snippet}

<section class="rise rounded-lg border border-line bg-surface" style:--i="3">
	<h2 class="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2">
		<span class="text-sm font-semibold">{t.focus.references}</span>
		<span class="text-[11px] text-ink-3">{t.focus.referencesHint}</span>
	</h2>
	<table class="w-full text-xs">
		<tbody>
			{#if labRanges.length}
				<tr
					class={['ref-row cursor-pointer border-b border-line align-top', labOn && 'is-on', highlight === 'lab' && 'is-lit']}
					style:--kind="var(--ref-lab)"
					onpointerenter={() => (highlight = 'lab')}
					onpointerleave={() => (highlight = null)}
					onclick={() => ontoggle('lab')}
				>
					{@render chip('lab', labOn, t.focus.showLabOnChart)}
					<td class="px-2 py-2">
						<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium text-ink">
							<span class="ref-name">{t.focus.printedByLab}</span>
							{#if labOn}
								<span class="on-tag" in:pop={{ y: 0, from: 0.6 }}>{t.focus.onChart}</span>
							{/if}
						</div>
						<div class="text-ink-3">{t.focus.printedByLabNote(unit)}</div>
					</td>
					<td class="num px-2 py-2 text-ink-2" colspan="3">
						{#each labRanges as r, i (i)}
							<div>
								<span class="text-ink">{r.text}</span>
								<span class="text-ink-3">· {r.lab}{r.sex ? `, ${sexName(r.sex as Sex, current.therapy)}` : ''} · {fmtDate(r.from)}{r.to !== r.from ? ` – ${fmtDate(r.to)}` : ''}</span>
							</div>
						{/each}
					</td>
				</tr>
			{/if}
			{#each refs as r (r.id)}
				{const b = $derived(bands.find((x) => x.id === r.id))}
				{const s = $derived(last ? statusOf(last, refBounds(r)) : 'none')}
				{const src = $derived(sourceById.get(r.source))}
				{const on = $derived(!!b?.filled)}
				<tr
					class={['ref-row cursor-pointer border-b border-line align-top last:border-0', on && 'is-on', highlight === r.id && 'is-lit', !b && 'opacity-45']}
					style:--kind="var(--ref-{r.kind})"
					onpointerenter={() => (highlight = r.id)}
					onpointerleave={() => (highlight = null)}
					onclick={() => ontoggle(r.id)}
				>
					{@render chip(r.id, on, t.focus.showOnChart(tx(r.label)))}
					<td class="px-2 py-2">
						<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium text-ink">
							<span class="ref-name">{tx(r.label)}</span>
							{#if on}
								<span class="on-tag" in:pop={{ y: 0, from: 0.6 }}>{t.focus.onChart}</span>
							{/if}
							{#if r.id === primary?.id}<span class="rounded bg-surface-3 px-1 text-[10px] text-ink-2">{t.focus.defaultBasis}</span>{/if}
						</div>
						<div class="text-ink-3">{t.kind[r.kind]}{r.note ? ` · ${tx(r.note)}` : ''}</div>
					</td>
					<td class="num px-2 py-2 whitespace-nowrap text-ink">{fmtBounds(a, r, settings.units)} <span class="text-ink-3">{unit}</span></td>
					<td class="px-2 py-2 whitespace-nowrap text-ink-2">
						{#if s === 'high' || s === 'low'}
							<StatusMark status={s} /> {s === 'high' ? t.focus.latestAbove : t.focus.latestBelow}
						{:else if s === 'in'}
							<span class="text-ink-3">{t.focus.latestInside}</span>
						{/if}
					</td>
					<td class="py-2 pr-3 text-right whitespace-nowrap">
						{#if src?.url}
							<a href={src.url} target="_blank" rel="noreferrer" class="text-ink-3 underline decoration-line-strong underline-offset-2 hover:text-ink" onclick={(e) => e.stopPropagation()} title={src.title}>{src.short}</a>
						{:else}
							<span class="text-ink-3" title={src?.title}>{src?.short}</span>
						{/if}
					</td>
				</tr>
			{/each}
			{#if !refs.length && !labRanges.length}
				<tr><td class="px-3 py-3 text-ink-3">{t.focus.noRefs}</td></tr>
			{/if}
		</tbody>
	</table>
</section>

<style>
	/* A shown reference lights up its row in its own colour, with a bar on the left */
	.ref-row {
		transition:
			background-color 220ms,
			box-shadow 280ms cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.ref-row:hover,
	.ref-row.is-lit {
		background: var(--hover);
	}
	.ref-row.is-on {
		background: color-mix(in srgb, var(--kind) 9%, var(--surface));
		box-shadow: inset 4px 0 0 var(--kind);
	}
	.ref-row.is-on:hover,
	.ref-row.is-on.is-lit {
		background: color-mix(in srgb, var(--kind) 15%, var(--surface));
	}
	.ref-row.is-on .ref-name {
		font-weight: 650;
	}

	/* Chip that looks like the band it stands for, hollow while hidden */
	.band-chip {
		position: relative;
		display: block;
		width: 30px;
		height: 18px;
		margin-top: 1px;
		overflow: hidden;
		border-radius: 4px;
		border: 1.5px dashed color-mix(in srgb, var(--kind) 65%, transparent);
		transition: border-color 200ms;
	}
	.band-fill {
		position: absolute;
		inset: 0;
		background: color-mix(in srgb, var(--kind) 30%, transparent);
		border-block: 2px solid var(--kind);
		transform: scaleY(0);
		transition: transform 320ms cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.is-on .band-chip {
		border-style: solid;
		border-color: transparent;
	}
	.is-on .band-fill {
		transform: scaleY(1);
	}

	.on-tag {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border-radius: 999px;
		padding: 0 7px 0 5px;
		font-size: 10px;
		font-weight: 600;
		line-height: 16px;
		color: var(--ink);
		background: color-mix(in srgb, var(--kind) 22%, var(--surface));
	}
	.on-tag::before {
		content: '';
		width: 6px;
		height: 6px;
		border-radius: 999px;
		background: var(--kind);
	}
</style>

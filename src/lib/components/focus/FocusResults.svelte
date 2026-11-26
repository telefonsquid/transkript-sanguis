<script lang="ts">
	import { fmtDate, fmtInputs, fmtLabRef, fmtValue, sexName, unitOf } from '../../analysis';
	import type { Analyte, Measurement } from '../../data/types';
	import { fileKey, openFile } from '../../files';
	import { t, tx } from '../../i18n';
	import { current } from '../../profiles.svelte';
	import { settings } from '../../state.svelte';
	import StatusMark from '../../ui/StatusMark.svelte';
	import { hrtText, judge, phaseLabel } from '../../view.svelte';
	import FocusEditor from '../FocusEditor.svelte';

	interface Props {
		a: Analyte;
		/** Shown measurements, oldest first */
		ms: Measurement[];
	}

	let { a, ms }: Props = $props();

	const units = $derived(settings.units);
	const unit = $derived(unitOf(a, units));
	const start = $derived(current.hrtStart);
	const reports = $derived(new Map((current.profile?.reports ?? []).map((r) => [r.id, r])));

	/** Value whose results are being edited, moving to another value leaves the form */
	let editing: string | null = $state(null);
</script>

<section class="rise overflow-x-auto rounded-lg border border-line bg-surface" style:--i="4">
	<div class="flex items-center border-b border-line px-3 py-2">
		<h2 class="text-sm font-semibold">{t.focus.yourData}</h2>
		{#if current.profile?.draws.length && editing !== a.id}
			<button type="button" onclick={() => (editing = a.id)} class="ml-auto rounded-md border border-line px-2 py-0.5 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">{t.common.edit}</button>
		{/if}
	</div>
	{#if editing === a.id}
		<FocusEditor {a} ondone={() => (editing = null)} />
	{:else}
		<table class="num w-full text-xs">
			<thead class="text-left text-ink-3">
				<tr class="border-b border-line">
					<th class="px-3 py-1.5 font-medium">{t.focus.cols.date}</th>
					{#if start !== undefined}<th class="px-2 py-1.5 font-medium">{t.focus.cols.hrt}</th>{/if}
					<th class="px-2 py-1.5 text-right font-medium">{t.focus.cols.value}</th>
					<th class="px-2 py-1.5 font-medium">{t.focus.cols.status}</th>
					<th class="px-2 py-1.5 font-medium">{t.focus.cols.printed}</th>
					<th class="px-2 py-1.5 font-medium">{t.focus.cols.lab}</th>
					<th class="px-2 py-1.5 font-medium">{t.focus.cols.phase}</th>
					<th class="px-2 py-1.5 font-medium">{t.focus.cols.report}</th>
					<th class="px-3 py-1.5 font-medium">{t.focus.cols.notes}</th>
				</tr>
			</thead>
			<tbody>
				{#each [...ms].reverse() as m (m.drawId)}
					{const report = $derived(m.report ? reports.get(m.report) : undefined)}
					<tr class="border-b border-line align-top last:border-0 hover:bg-hover">
						<td class="px-3 py-1.5 whitespace-nowrap text-ink">{fmtDate(m.t)}</td>
						{#if start !== undefined}<td class="px-2 py-1.5 whitespace-nowrap text-ink-3">{hrtText(m.t)}</td>{/if}
						<td class="px-2 py-1.5 text-right font-semibold whitespace-nowrap text-ink">{fmtValue(a, m, units)} <span class="font-normal text-ink-3">{unit}</span></td>
						<td class="px-2 py-1.5 whitespace-nowrap"><StatusMark status={judge(m).status} label /></td>
						<td class={['px-2 py-1.5 whitespace-nowrap', m.labRef ? 'text-ink-2' : 'text-ink-3']}>
							{fmtLabRef(m.labRef)}{#if m.printedUnit}<span class="text-ink-3"> {m.printedUnit}</span>{/if}{#if m.labRef && m.rangesFor}<span class="text-ink-3"> ({sexName(m.rangesFor, current.therapy)})</span>{/if}{#if m.labFlag}<span class="ml-1 text-ink-3">[{m.labFlag}]</span>{/if}
						</td>
						<td class={['px-2 py-1.5 whitespace-nowrap', m.lab ? 'text-ink-2' : 'text-ink-3']}>{m.lab || '—'}</td>
						<td class="max-w-40 truncate px-2 py-1.5 whitespace-nowrap text-ink-2">{phaseLabel(m.phase)}</td>
						<td class="px-2 py-1.5 whitespace-nowrap">
							{#if report?.file && current.profile}
								{const key = $derived(fileKey(current.profile.id, report.id))}
								<button type="button" onclick={() => openFile(key, report.file?.name ?? '')} class="text-[11px] text-ink-3 underline decoration-line-strong underline-offset-2 hover:text-ink" title={report.file.name}>{t.focus.openPdf}</button>
							{/if}
						</td>
						<td class="max-w-md px-3 py-1.5 font-sans text-ink-2">
							{#if m.derived}<div>◇ {tx(m.derived)}</div>{/if}
							{#if m.inputs?.length}<div class="text-ink-3">{t.chart.from}: {fmtInputs(m.inputs, units)}</div>{/if}
							{#if m.note}<div>{m.note}</div>{/if}
							{#if m.suspect}<div style:color="var(--serious)">⚠ {m.suspect}</div>{/if}
							{#if m.censor}<div class="text-ink-3">{t.focus.censoredNote(m.raw)}</div>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</section>

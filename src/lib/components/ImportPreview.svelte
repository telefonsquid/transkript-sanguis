<script lang="ts">
	import { sexName } from '../analysis';
	import { mergeDraw, newDraw } from '../data';
	import { t } from '../i18n';
	import { actionOf, clashes, drawProblem, normName, previewProblem, resolveUnit, setAction, type PreviewDraw, type PreviewRow, type RowAction } from '../io';
	import { current, newId, saveDraw } from '../profiles.svelte';
	import { saveRow } from '../rows';
	import AnalytePicker from './AnalytePicker.svelte';
	import ResultRowFields from './ResultRowFields.svelte';

	interface Props {
		draws: PreviewDraw[];
		notes?: string[];
		ondone: (count: number) => void;
	}

	let { draws = $bindable(), notes = [], ondone }: Props = $props();

	const COLS = 'md:grid-cols-[minmax(0,2fr)_6rem_9rem_10rem_8rem]';

	/** The printed name only adds something when it differs from the catalogue name */
	function showPrinted(row: PreviewRow): boolean {
		if (!row.printed || row.custom) return false;
		const a = row.analyte ? current.lookup(row.analyte) : undefined;
		return !a || ![a.name.en, a.name.de].some((n) => normName(n) === normName(row.printed));
	}

	const clash = (d: PreviewDraw) => clashes(d, draws, current.profile);

	// A merge without a draw to join falls back to a new one
	$effect(() => {
		for (const d of draws) if (d.mode === 'merge' && !clash(d)) d.mode = 'new';
	});

	const problemOf = (row: PreviewRow, d: PreviewDraw) => (current.profile ? previewProblem(row, d.rows, current.lookup, current.profile) : undefined);

	const active = $derived(draws.filter((d) => d.mode !== 'skip'));
	const guessed = $derived(active.flatMap((d) => d.rows.filter((r) => r.suggested && actionOf(r) === 'import')));
	const problems = $derived(active.reduce((n, d) => n + (drawProblem(d) ? 1 : 0) + d.rows.filter((r) => problemOf(r, d)).length, 0));

	function doImport() {
		const profile = current.profile;
		if (!profile || problems) return;

		for (const d of active) {
			const results = d.rows.filter((r) => !r.drop).map((r) => saveRow(r, profile.custom, current.lookup));
			const target = d.mode === 'merge' ? profile.draws.find((x) => x.date === d.date) : undefined;
			const draw = newDraw(target?.id ?? newId('draw'), d, results);
			saveDraw(profile, target ? mergeDraw(target, draw) : draw);
		}
		ondone(active.length);
	}
</script>

<div class="space-y-4">
	{#if notes.length}
		<div class="rounded-lg border border-line bg-surface-2 p-3 text-xs">
			<div class="label mb-1">{t.agent.agentNotes}</div>
			<ul class="list-disc pl-4 text-ink-2">{#each notes as n, i (i)}<li>{n}</li>{/each}</ul>
		</div>
	{/if}

	{#each draws as d (d.key)}
		{const dp = $derived(drawProblem(d))}
		{const clashing = $derived(clash(d))}
		<section class={['rounded-lg border bg-surface', d.mode === 'skip' ? 'border-dashed border-line opacity-60' : 'border-line']}>
			<header class="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 text-sm">
				<input
					type="date"
					bind:value={d.date}
					onchange={() => d.mode !== 'skip' && (d.mode = clash(d) ? 'merge' : 'new')}
					class={['h-8 rounded-md bg-surface px-2 text-sm', !d.date && 'empty', dp ? 'border-[var(--critical)]' : 'border-line']}
					aria-label={t.manual.date}
				/>
				<input bind:value={d.lab} placeholder={t.manual.lab} class="h-8 w-48 rounded-md border-line bg-surface px-2 text-sm" aria-label={t.manual.lab} />
				<select bind:value={d.rangesFor} class={['h-8 rounded-md border-line bg-surface py-0 pr-7 pl-2 text-xs', !d.rangesFor && 'empty']} aria-label={t.manual.rangesFor}>
					<option value={undefined}>{t.manual.rangesFor}: {t.profile.sexes.unset}</option>
					<option value="female">{t.manual.rangesFor}: {sexName('female', current.therapy)}</option>
					<option value="male">{t.manual.rangesFor}: {sexName('male', current.therapy)}</option>
				</select>
				<span class="text-xs text-ink-3">{t.data.values(d.rows.filter((r) => !r.drop).length)}</span>
				<span class="ml-auto flex items-center gap-2 text-xs">
					{#if clashing}<span class="text-[var(--serious)]">{t.agent.duplicateDraw}</span>{/if}
					<select bind:value={d.mode} class="h-7 rounded-md border-line bg-surface py-0 pr-7 pl-2 text-xs">
						{#if clashing || d.mode === 'merge'}<option value="merge">{t.agent.merge}</option>{/if}
						<option value="new">{clashing ? t.agent.addSeparate : t.common.add}</option>
						<option value="skip">{t.agent.skip}</option>
					</select>
				</span>
			</header>
			{#if dp && d.mode !== 'skip'}<p class="px-4 pt-2 text-xs text-[var(--critical)]">{t.manual.errors.date}</p>{/if}
			{#if d.notes.length}<p class="px-4 pt-2 text-xs text-ink-2">{d.notes.join(' · ')}</p>{/if}

			{#if d.mode !== 'skip'}
				<div class={['hidden gap-2 px-4 pt-2 text-[11px] font-medium text-ink-3 md:grid', COLS]}>
					<span>{t.table.cols.analyte}</span>
					<span>{t.manual.printedValue}</span>
					<span>{t.manual.unit}</span>
					<span>{t.manual.range} <span class="font-normal">({t.manual.low} / {t.manual.high})</span></span>
					<span></span>
				</div>
				<ul class="divide-y divide-line">
					{#each d.rows as row, i (row.key)}
						{const p = $derived(problemOf(row, d))}
						{const a = $derived(row.analyte && !row.custom ? current.lookup(row.analyte) : undefined)}
						<li class={['grid gap-2 px-4 py-1.5 text-xs md:items-start', COLS, row.drop && 'opacity-45']}>
							<div>
								{#if row.custom}
									<div class="flex h-8 items-center gap-1.5 text-sm"><span class="rounded bg-surface-3 px-1 text-[10px] text-ink-2">{t.agent.unknown}</span> {row.custom}</div>
								{:else}
									<AnalytePicker
										value={row.analyte}
										invalid={p === 'analyte'}
										onpick={(id, custom) => {
											if (id) [row.analyte, row.custom] = [id, undefined];
											else if (custom) row.custom = custom;
											resolveUnit(row, current.lookup);
										}}
									/>
								{/if}
								{#if showPrinted(row)}<div class="mt-0.5 text-[11px] text-ink-3">{t.agent.printedAs} {row.printed}</div>{/if}
							</div>
							<ResultRowFields bind:row={d.rows[i]} analyte={a} problem={p} onunit={() => (row.suggested = false)}>
								{#snippet unitNote()}
									{#if row.suggested}
										<button type="button" onclick={() => (row.suggested = false)} class="h-6 justify-self-start rounded border border-[var(--serious)] px-2 text-[11px] text-ink-2 hover:bg-surface-2">{t.agent.confirm}</button>
									{/if}
									{#if row.printedUnit && row.printedUnit !== row.unit}
										<div class="text-[11px] text-ink-3">{t.agent.readAs(row.printedUnit)}{#if row.suggested} · <span class="text-[var(--serious)]">{t.agent.guessed}</span>{/if}</div>
									{/if}
								{/snippet}
							</ResultRowFields>
							<select value={actionOf(row)} onchange={(e) => setAction(row, e.currentTarget.value as RowAction, current.lookup)} aria-label={t.agent.importRow} class="h-8 rounded-md border-line bg-surface py-0 pr-7 pl-2 text-xs">
								<option value="import" disabled={!row.analyte}>{t.agent.importRow}</option>
								<option value="custom">{t.agent.keepCustom}</option>
								<option value="drop">{t.agent.drop}</option>
							</select>
							{#if p}<p class={['text-[11px] md:col-span-5', p === 'confirm' ? 'text-[var(--serious)]' : 'text-[var(--critical)]']}>{t.manual.errors[p]}</p>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	<div class="flex flex-wrap items-center gap-3">
		{#if guessed.length}
			<button type="button" onclick={() => guessed.forEach((r) => (r.suggested = false))} class="rounded-md border border-[var(--serious)] px-3 py-2 text-sm text-ink-2 hover:bg-surface-2">
				{t.agent.confirmAll(guessed.length)}
			</button>
		{/if}
		<button type="button" onclick={doImport} disabled={!!problems || !active.length || !current.profile} class="btn-primary">
			{t.agent.importDraws(active.length)}
		</button>
		{#if current.profile}<span class="text-xs text-ink-3">{t.agent.importInto} <strong class="text-ink-2">{current.profile.name}</strong></span>{/if}
		{#if problems}<span class="text-xs text-[var(--critical)]">{t.agent.issues(problems)}</span>{/if}
	</div>
</div>

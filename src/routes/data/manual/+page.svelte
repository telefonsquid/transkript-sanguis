<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { fmtIso, sexName } from '#lib/analysis.js';
	import AnalytePicker from '#lib/components/AnalytePicker.svelte';
	import ResultRowFields from '#lib/components/ResultRowFields.svelte';
	import { isIsoDate, newDraw } from '#lib/data/index.js';
	import type { Sex } from '#lib/data/types.js';
	import { fileKey, putFile } from '#lib/files.js';
	import { t } from '#lib/i18n/index.js';
	import { slide } from '#lib/motion.svelte.js';
	import { current, deleteDraw, newId, saveDraw } from '#lib/profiles.svelte.js';
	import { fromResult, rowProblem, saveRow, type EditRow, type RowProblem } from '#lib/rows.js';

	const PANELS: Record<keyof typeof t.manual.panels, string[]> = {
		bloodCount: ['leukocytes', 'erythrocytes', 'hemoglobin', 'hematocrit', 'mcv', 'mch', 'mchc', 'rdw', 'platelets'],
		hormonesFem: ['estradiol', 'testosterone', 'shbg', 'lh', 'fsh', 'prolactin'],
		hormonesMasc: ['testosterone', 'estradiol', 'shbg', 'lh', 'fsh'],
		liver: ['alt', 'ast', 'ggt', 'alp', 'bilirubin'],
		kidney: ['creatinine', 'egfr', 'urea', 'potassium', 'sodium'],
		lipids: ['cholesterol', 'hdl', 'ldl', 'triglycerides'],
		thyroid: ['tsh', 'ft4', 'ft3'],
		iron: ['ferritin', 'iron', 'transferrin', 'b12', 'folate', 'vitamin-d']
	};

	const profile = $derived(current.profile);

	// The draw being edited is read once, later profile changes must not reset the form
	const editing = untrack(() => current.profile?.draws.find((d) => d.id === page.url.searchParams.get('draw')));
	const editingReport = untrack(() => current.profile?.reports.find((r) => r.id === editing?.report));

	let date = $state(editing?.date ?? '');
	let time = $state(editing?.time ?? '');
	let lab = $state(editing?.lab ?? '');
	let rangesFor: Sex | '' = $state(editing?.rangesFor ?? '');
	let fasting: 'unknown' | 'yes' | 'no' = $state(editing?.fasting === undefined ? 'unknown' : editing.fasting ? 'yes' : 'no');
	let notes = $state(editing?.notes?.join('\n') ?? '');
	let file: File | null = $state(null);
	let rows: EditRow[] = $state(editing?.results.map((r) => fromResult(r, current.lookup(r.analyte), newId('row'))) ?? [blank()]);
	let tried = $state(false);
	let saving = $state(false);

	function blank(analyte: string | null = null): EditRow {
		const a = analyte ? current.lookup(analyte) : undefined;
		return { key: newId('row'), analyte, value: '', unit: a?.unit ?? '', low: '', high: '', rangeNote: '', flag: '', note: '' };
	}

	const labs = $derived([...new Set((profile?.draws ?? []).map((d) => d.lab).filter(Boolean))] as string[]);
	const sameDay = $derived(!editing && date ? profile?.draws.find((d) => d.date === date) : undefined);

	const filled = $derived(rows.filter((r) => r.analyte || r.custom || r.value.trim()));

	/** A value of the user's own needs a unit here, unlike one read from a report */
	function problem(row: EditRow): RowProblem | undefined {
		return rowProblem(row, filled, current.lookup, profile?.custom) ?? (row.custom && !row.unit.trim() ? 'unit' : undefined);
	}

	const errors = $derived(new Map(filled.map((r) => [r.key, problem(r)])));
	const dateError = $derived(!isIsoDate(date) ? t.manual.errors.date : undefined);
	const valid = $derived(!dateError && filled.length > 0 && [...errors.values()].every((p) => !p));

	function pick(row: EditRow, id: string | null, custom?: string) {
		row.analyte = id;
		row.custom = custom;
		const a = id ? current.lookup(id) : undefined;
		row.unit = a?.unit ?? '';
	}

	function addPanel(ids: string[]) {
		const have = new Set(rows.map((r) => r.analyte));
		const add = ids.filter((id) => !have.has(id) && current.lookup(id)).map((id) => blank(id));
		rows = [...rows.filter((r) => r.analyte || r.custom || r.value), ...add];
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		tried = true;
		if (!valid || !profile || saving) return;
		saving = true;

		let report = editing?.report;
		if (file) {
			report ??= newId('report');
			try {
				await putFile(fileKey(profile.id, report), file);
			} catch {
				alert(t.io.fileError);
				saving = false;
				return;
			}
			const meta = { id: report, lab: lab.trim() || undefined, issued: date, file: { name: file.name, type: file.type, size: file.size } };
			profile.reports = [...profile.reports.filter((r) => r.id !== report), meta];
		}

		const results = filled.map((row) => saveRow(row, profile.custom, current.lookup));
		const draw = newDraw(
			editing?.id ?? newId('draw'),
			{ date, time, lab, rangesFor: rangesFor || undefined, fasting: fasting === 'unknown' ? undefined : fasting === 'yes', notes: notes.split('\n'), report },
			results
		);
		saveDraw(profile, draw);
		goto(resolve('/data'));
	}

	function remove() {
		if (!profile || !editing || !confirm(t.common.confirmDelete)) return;
		deleteDraw(profile, editing.id);
		goto(resolve('/data'));
	}

	const field = 'h-9 w-full rounded-md border-line bg-surface px-2.5 text-sm';
	const cell = 'h-8 w-full rounded-md border-line bg-surface px-2 text-sm';
</script>

<svelte:head><title>{editing ? t.manual.editTitle : t.manual.title} · {t.app.name}</title></svelte:head>

<form onsubmit={save} class="mx-auto max-w-5xl space-y-5 p-6" novalidate>
	<header class="flex flex-wrap items-baseline justify-between gap-2">
		<div>
			<a href={resolve('/data')} class="text-xs text-ink-3 hover:text-ink">← {t.data.title}</a>
			<h1 class="text-2xl font-semibold tracking-tight">{editing ? t.manual.editTitle : t.manual.title}</h1>
			{#if profile}<p class="text-xs text-ink-3">{t.profile.title}: <strong class="text-ink-2">{profile.name}</strong></p>{/if}
		</div>
		{#if editing}
			<button type="button" onclick={remove} class="rounded-md border border-line px-3 py-1.5 text-xs text-[var(--critical)] hover:bg-hover">{t.manual.deleteDraw}</button>
		{/if}
	</header>

	<section class="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3">
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.date}</span>
			<input type="date" bind:value={date} class={[field, !date && 'empty', tried && dateError && 'border-[var(--critical)]']} required />
			<span class="text-xs text-ink-3">{tried && dateError ? dateError : t.manual.dateHint}</span>
			{#if sameDay}<span class="text-xs text-[var(--serious)]">{t.manual.existing(fmtIso(date))}</span>{/if}
		</label>
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.time} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<input type="time" bind:value={time} class={[field, !time && 'empty']} />
		</label>
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.lab} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<input bind:value={lab} list="labs" class={field} autocomplete="off" />
			<datalist id="labs">{#each labs as l (l)}<option value={l}></option>{/each}</datalist>
			<span class="text-xs text-ink-3">{t.manual.labHint}</span>
		</label>
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.rangesFor} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<select bind:value={rangesFor} class={[field, !rangesFor && 'empty']}>
				<option value="">{t.profile.sexes.unset}</option>
				<option value="female">{sexName('female', current.therapy)}</option>
				<option value="male">{sexName('male', current.therapy)}</option>
			</select>
			<span class="text-xs text-ink-3">{t.manual.rangesForHint}</span>
		</label>
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.fasting} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<select bind:value={fasting} class={[field, fasting === 'unknown' && 'empty']}>
				{#each ['unknown', 'yes', 'no'] as const as f (f)}<option value={f}>{t.manual.fastingOptions[f]}</option>{/each}
			</select>
		</label>
		<label class="grid content-start gap-1">
			<span class="text-sm font-medium">{t.manual.report} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<input type="file" accept="application/pdf,image/*" onchange={(e) => (file = e.currentTarget.files?.[0] ?? null)} class="text-xs file:mr-2 file:rounded-md file:border file:border-line file:bg-surface-2 file:px-2 file:py-1 file:text-xs" />
			<span class="text-xs text-ink-3">{editingReport?.file && !file ? `📎 ${editingReport.file.name}` : t.manual.reportHint}</span>
		</label>
		<label class="grid content-start gap-1 sm:col-span-2 lg:col-span-3">
			<span class="text-sm font-medium">{t.manual.notes} <span class="font-normal text-ink-3">({t.common.optional})</span></span>
			<textarea bind:value={notes} rows="2" class="w-full rounded-md border-line bg-surface px-2.5 py-1.5 text-sm" placeholder={t.manual.notesHint}></textarea>
		</label>
	</section>

	<section class="rounded-lg border border-line bg-surface">
		<div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
			<h2 class="text-sm font-semibold">{t.manual.results}</h2>
			<span class="ml-auto text-xs text-ink-3">{t.manual.addPanel}:</span>
			{#each Object.entries(PANELS) as [key, ids] (key)}
				<button type="button" onclick={() => addPanel(ids)} class="rounded-md bg-surface-2 px-2 py-1 text-xs text-ink-2 hover:text-ink">{t.manual.panels[key as keyof typeof PANELS]}</button>
			{/each}
		</div>

		<div class="hidden grid-cols-[minmax(0,2.2fr)_7rem_8rem_10rem_4rem_minmax(0,1.2fr)_2rem] gap-2 px-4 pt-2 text-[11px] font-medium text-ink-3 md:grid">
			<span>{t.manual.analyte}</span>
			<span>{t.manual.printedValue}</span>
			<span>{t.manual.unit}</span>
			<span>{t.manual.range} <span class="font-normal">({t.manual.low} / {t.manual.high})</span></span>
			<span>{t.manual.flag}</span>
			<span>{t.manual.note}</span>
			<span></span>
		</div>

		<ul class="divide-y divide-line">
			{#each rows as row, i (row.key)}
				{const a = $derived(row.analyte ? current.lookup(row.analyte) : undefined)}
				{const p = $derived(errors.get(row.key))}
				{const show = $derived(tried || !!row.value)}
				<li transition:slide class="grid gap-2 px-4 py-2 md:grid-cols-[minmax(0,2.2fr)_7rem_8rem_10rem_4rem_minmax(0,1.2fr)_2rem] md:items-start">
					<AnalytePicker
						value={row.analyte}
						custom={row.custom}
						exclude={rows.filter((r) => r !== row).map((r) => r.analyte ?? '')}
						invalid={show && p === 'analyte'}
						onpick={(id, custom) => pick(row, id, custom)}
					/>
					<ResultRowFields bind:row={rows[i]} analyte={a} problem={show ? p : undefined} />
					<input bind:value={row.flag} maxlength="4" aria-label={t.manual.flag} class={cell} />
					<input bind:value={row.note} aria-label={t.manual.note} class={cell} />
					<button type="button" onclick={() => (rows = rows.filter((r) => r !== row))} aria-label={t.common.remove} class="h-8 rounded-md text-ink-3 hover:bg-hover hover:text-ink">×</button>
					{#if show && p}<p transition:slide={{ duration: 160 }} class="text-xs text-[var(--critical)] md:col-span-7">{t.manual.errors[p]}</p>{/if}
				</li>
			{/each}
		</ul>

		<div class="border-t border-line px-4 py-2.5">
			<button type="button" onclick={() => (rows = [...rows, blank()])} class="rounded-md border border-line px-3 py-1 text-xs font-medium hover:bg-hover">+ {t.manual.addRow}</button>
		</div>
	</section>

	<div class="flex items-center gap-3">
		<button type="submit" disabled={saving} class="btn-primary">{t.manual.saveDraw}</button>
		{#if tried && !filled.length}<span class="text-xs text-[var(--critical)]">{t.manual.errors.empty}</span>{/if}
	</div>
</form>

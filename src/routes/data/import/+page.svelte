<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ImportPreview from '#lib/components/ImportPreview.svelte';
	import JsonInput from '#lib/components/JsonInput.svelte';
	import PartPicker from '#lib/components/PartPicker.svelte';
	import { TINT } from '#lib/components/TherapyName.svelte';
	import { isPartial, partsOf, pickedNothing, pickForImport, type Part, type Picked, type SharedProfile } from '#lib/data/index.js';
	import { t } from '#lib/i18n/index.js';
	import { carriedFiles, restoreFiles, toPreview, type ExportFile, type Identified, type PreviewDraw } from '#lib/io.js';
	import { current, db, importProfile, lists, profileById } from '#lib/profiles.svelte.js';

	/** A new profile, the stored one with the same id replaced, or the id of an own profile to add to */
	type Target = 'new' | 'replace' | (string & {});

	interface Entry {
		profile: SharedProfile;
		on: boolean;
		target: Target;
		picked: Picked;
	}

	let backup: ExportFile | null = $state(null);
	let entries: Entry[] = $state([]);
	let withPdfs = $state(true);
	let preview: PreviewDraw[] = $state([]);
	let notes: string[] = $state([]);
	let orphan = $state(false);
	let busy = $state(false);

	const targetOf = (e: Entry) => (e.target === 'new' || e.target === 'replace' ? undefined : profileById(e.target));

	function onresult(result: Identified) {
		backup = null;
		preview = [];
		orphan = false;
		if (result.kind === 'export') {
			backup = result.file;
			entries = result.file.profiles.map((p) => {
				// A profile already here gets the new parts added | single parts go into the open profile
				const own = (id: string | undefined) => lists.own.find((o) => o.id === id)?.id;
				const target = own(p.id) ?? (isPartial(p) ? own(current.profile?.id) ?? lists.own[0]?.id : undefined) ?? 'new';
				return { profile: p, on: true, target, picked: pickForImport(p, profileById(target)) };
			});
		} else if (result.kind === 'draws' && !current.profile) {
			orphan = true;
		} else if (result.kind === 'draws') {
			preview = toPreview(result.file, current.profile, current.lookup);
			notes = result.file.notes ?? [];
		}
	}

	function retarget(e: Entry) {
		e.picked = pickForImport(e.profile, targetOf(e));
	}

	const picks = $derived(entries.filter((e) => e.on && !pickedNothing(e.picked)));

	const partName = (p: Part) => ({ details: t.io.details, phases: t.data.phases, draws: t.data.draws })[p];

	async function importBackup() {
		if (!backup || busy || !picks.length) return;
		busy = true;
		try {
			await restore(backup, $state.snapshot(picks) as Entry[]);
		} finally {
			busy = false;
		}
		goto(resolve('/'));
	}

	async function restore(file: ExportFile, picks: Entry[]) {
		let failed = false;
		let first: string | undefined;

		for (const e of picks) {
			const pdfs = withPdfs ? carriedFiles(file, e.profile.id) : new Set<string>();
			const merged = await importProfile(e.profile, e.picked, pdfs, targetOf(e) ?? (e.target === 'replace' ? 'replace' : 'new'));
			first ??= merged.id;

			// Only PDFs of reports that made it in are stored
			const kept = new Set(merged.reports.filter((r) => r.file && pdfs.has(r.id)).map((r) => r.id));
			if (kept.size) await restoreFiles(file, e.profile.id, merged.id, kept).catch(() => (failed = true));
		}
		db.active = first ?? db.active;
		if (failed) alert(t.io.filesError);
	}
</script>

<svelte:head><title>{t.ingest.importTitle} · {t.app.name}</title></svelte:head>

<div class="mx-auto max-w-5xl space-y-4 p-6">
	<header>
		{#if current.profile}
			<a href={resolve('/data')} class="text-xs text-ink-3 hover:text-ink">← {t.data.title}</a>
		{:else}
			<a href={resolve('/welcome')} class="text-xs text-ink-3 hover:text-ink">← {t.common.back}</a>
		{/if}
		<h1 class="text-2xl font-semibold tracking-tight">{t.ingest.importTitle}</h1>
		<p class="mt-1 max-w-3xl text-sm text-ink-2">{t.ingest.importBody}</p>
	</header>

	{#if preview.length}
		<ImportPreview bind:draws={preview} {notes} ondone={() => goto(resolve('/'))} />
	{:else if backup}
		<p class="text-sm text-ink-2">
			{#if !entries.some((e) => isPartial(e.profile))}{t.io.found(backup.profiles.length, backup.profiles.reduce((n, p) => n + (p.draws?.length ?? 0), 0))} ·{/if}
			{t.io.importIntro}
		</p>
		{#each entries as e, i (i)}
			{const target = $derived(targetOf(e))}
			{const partial = $derived(isPartial(e.profile))}
			<section class={['rounded-lg border bg-surface', e.on ? 'border-line' : 'border-dashed border-line']}>
				<header class="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
					<label class="flex items-center gap-2">
						<input type="checkbox" bind:checked={e.on} class="rounded" />
						<span class="font-medium">{partial ? partsOf(e.profile).map(partName).join(', ') : e.profile.name}</span>
					</label>
					<span class="text-xs text-ink-3">
						{#if partial}
							{t.io.fromProfile(e.profile.name)}
						{:else}
							{#if e.profile.therapy && e.profile.therapy !== 'none'}<span class={TINT[e.profile.therapy]}>{t.profile.therapyShort[e.profile.therapy]}</span> ·&nbsp;{/if}{t.profile.draws(e.profile.draws?.length ?? 0)}
						{/if}
					</span>
					{#if e.on}
						<label class="ml-auto flex items-center gap-2 text-xs text-ink-3">
							{t.io.target}
							<select bind:value={e.target} onchange={() => retarget(e)} class="h-8 rounded-md border-line bg-surface py-0 pr-7 pl-2 text-xs text-ink">
								{#each lists.own as o (o.id)}<option value={o.id}>{t.io.addTo(o.name)}</option>{/each}
								<option value="new">{t.io.asNew}</option>
								{#if !partial && profileById(e.profile.id)}<option value="replace">{t.io.replace(profileById(e.profile.id)!.name)}</option>{/if}
							</select>
						</label>
					{/if}
				</header>
				{#if e.on}
					<div class="border-t border-line px-4 py-3">
						<PartPicker profile={e.profile} bind:picked={e.picked} {target} pdfs={withPdfs ? carriedFiles(backup, e.profile.id) : undefined} />
					</div>
				{/if}
			</section>
		{/each}

		{#if backup.files?.length}
			<label class="flex items-start gap-2 text-xs text-ink-2">
				<input type="checkbox" bind:checked={withPdfs} class="mt-0.5 rounded" />
				<span>{t.io.includePdfs}</span>
			</label>
		{/if}

		<div class="flex items-center gap-3">
			<button type="button" onclick={importBackup} disabled={busy || !picks.length} class="btn-primary">{t.io.importNow}</button>
			{#if !picks.length}<span class="text-xs text-ink-3">{t.io.nothing}</span>{/if}
		</div>
	{:else}
		<JsonInput paste={false} {onresult} />
		{#if orphan}<p class="text-xs text-[var(--critical)]">{t.io.needsProfile}</p>{/if}
	{/if}
</div>

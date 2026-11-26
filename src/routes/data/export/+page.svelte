<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import PartPicker from '#lib/components/PartPicker.svelte';
	import { TINT } from '#lib/components/TherapyName.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import { SLUG } from '#lib/app.js';
	import { pickAll, pickedNothing, pickedWhole, slice, type Picked } from '#lib/data/index.js';
	import type { Profile } from '#lib/data/types.js';
	import { t } from '#lib/i18n/index.js';
	import { buildExport, download } from '#lib/io.js';
	import { current, db, lists } from '#lib/profiles.svelte.js';

	type Mode = 'backup' | 'parts';

	// Demo profiles ship with the app, only the open one is offered
	const profiles = $derived([...lists.own, ...(current.profile?.demo ? [current.profile] : [])]);

	let mode: Mode = $state('backup');

	// A backup takes every own profile, the open demo only when there is none
	let ticked: Record<string, boolean> = $state(untrack(() => Object.fromEntries(profiles.map((p) => [p.id, !p.demo || !lists.own.length]))));

	const onlyDraws = (p: Profile | undefined): Picked => ({ details: false, phases: false, draws: p?.draws.map((d) => d.id) ?? [] });

	let sourceId = $state(untrack(() => current.profile?.id ?? profiles[0]?.id));
	const source = $derived(profiles.find((p) => p.id === sourceId));
	let parts: Picked = $state(untrack(() => onlyDraws(source)));

	function pickSource(id: string) {
		sourceId = id;
		parts = onlyDraws(source);
	}

	let withPdfs = $state(false);
	let exporting = $state(false);

	const list = $derived.by((): [Profile, Picked][] => {
		if (mode === 'backup') return profiles.filter((p) => ticked[p.id]).map((p) => [p, pickAll(p)]);
		return source && !pickedNothing(parts) ? [[source, parts]] : [];
	});

	const pdfsOf = (p: Profile) => new Set(p.reports.filter((r) => r.file).map((r) => r.id));
	const hasPdfs = $derived(list.some(([p, s]) => p.draws.some((d) => d.report && s.draws.includes(d.id) && pdfsOf(p).has(d.report))));

	async function run() {
		if (exporting || !list.length) return;
		exporting = true;
		try {
			const picks = list.map(([p, s]) => [$state.snapshot(p) as Profile, $state.snapshot(s)] as const);
			const shared = picks.map(([p, s]) => slice(p, s));
			const file = await buildExport(shared, withPdfs);

			// Part files name what they hold, like "raven-draws"
			const stamp = new Date().toISOString().slice(0, 10);
			const name = picks.length === 1 ? picks[0][0].name : 'backup';
			const what = mode === 'parts' ? `-${shared[0].parts!.join('-')}` : '';
			const slug = name
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '');
			if (!(await download(`${SLUG}-${slug || 'profile'}${what}-${stamp}.json`, JSON.stringify(file, null, 1)))) return;

			const now = new Date().toISOString();
			for (const [p, s] of picks) if (pickedWhole(p, s)) db.exported[p.id] = now;
		} finally {
			exporting = false;
		}
	}
</script>

<svelte:head><title>{t.io.exportTitle} · {t.app.name}</title></svelte:head>

<div class="mx-auto max-w-3xl space-y-4 p-6">
	<header>
		<a href={resolve('/data')} class="text-xs text-ink-3 hover:text-ink">← {t.data.title}</a>
		<h1 class="text-2xl font-semibold tracking-tight">{t.io.exportTitle}</h1>
	</header>

	<Segmented bind:value={mode} options={(['backup', 'parts'] as const).map((value) => ({ value, label: t.io.exportModes[value] }))} />

	{#if mode === 'backup'}
		<ul class="divide-y divide-line rounded-lg border border-line bg-surface">
			{#each profiles as p, i (p.id)}
				<li class="rise" style:--i={i}>
					<label class="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-hover">
						<input type="checkbox" bind:checked={ticked[p.id]} class="rounded" />
						<span class="font-medium">{p.name}</span>
						<span class="text-xs text-ink-3">{#if p.therapy !== 'none'}<span class={TINT[p.therapy]}>{t.profile.therapyShort[p.therapy]}</span> ·&nbsp;{/if}{t.profile.draws(p.draws.length)} · {t.io.phases(p.phases.length)}</span>
					</label>
				</li>
			{/each}
		</ul>
	{:else if source}
		<section class="rise rounded-lg border border-line bg-surface">
			<label class="flex items-center gap-2 px-4 py-2.5 text-xs text-ink-3">
				{t.io.source}
				<select value={sourceId} onchange={(e) => pickSource(e.currentTarget.value)} class="h-8 rounded-md border-line bg-surface py-0 pr-7 pl-2 text-sm font-medium text-ink">
					{#each profiles as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</select>
			</label>
			<div class="border-t border-line px-4 py-3">
				{#key sourceId}
					<PartPicker profile={source} bind:picked={parts} pdfs={pdfsOf(source)} />
				{/key}
			</div>
		</section>
	{/if}

	{#if hasPdfs}
		<label class="flex items-start gap-2 text-xs text-ink-2">
			<input type="checkbox" bind:checked={withPdfs} class="mt-0.5 rounded" />
			<span>{t.io.includePdfs} <span class="text-ink-3">· {t.io.includePdfsHint}</span></span>
		</label>
	{/if}

	<div class="flex items-center gap-3">
		<button type="button" onclick={run} disabled={exporting || !list.length} class="btn-primary">{t.io.exportNow}</button>
		{#if !list.length}<span class="text-xs text-ink-3">{t.io.nothing}</span>{/if}
	</div>
</div>

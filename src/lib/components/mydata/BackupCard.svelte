<script lang="ts">
	import { resolve } from '$app/paths';
	import { fmtDate } from '../../analysis';
	import type { Profile } from '../../data/types';
	import { t } from '../../i18n';
	import { db } from '../../profiles.svelte';

	let { profile }: { profile: Profile } = $props();

	const lastExport = $derived(db.exported[profile.id]);

	const secondary = 'rounded-md border border-line-strong px-3 py-1.5 text-xs font-medium hover:bg-hover disabled:opacity-50';
</script>

<section class="rounded-xl border border-line bg-surface p-4" aria-labelledby="backup-title">
	<h2 id="backup-title" class="text-sm font-semibold">{t.io.title}</h2>
	<p class="mt-1 text-xs text-ink-3">{t.io.exportBody}</p>

	<p class="mt-3 flex items-center gap-2 text-xs font-medium">
		{#if lastExport}
			<span class="text-ink-2">{t.io.lastExport(fmtDate(Date.parse(lastExport)))}</span>
		{:else}
			<span style:color="var(--serious)" aria-hidden="true">⚠</span><span class="text-ink">{t.io.neverExported}</span>
		{/if}
	</p>

	<a href={resolve('/data/export')} class="btn-primary mt-3 inline-block px-3 py-1.5 text-xs">{t.io.exportNow}</a>

	<div class="mt-4 border-t border-line pt-4">
		<h3 class="text-xs font-semibold">{t.io.importTitle}</h3>
		<p class="mt-1 text-xs text-ink-3">{t.io.importShort}</p>
		<a href={resolve('/data/import')} class="{secondary} mt-2 inline-block">{t.io.chooseFile}</a>
	</div>
</section>

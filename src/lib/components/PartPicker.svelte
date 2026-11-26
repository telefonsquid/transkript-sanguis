<script lang="ts">
	import { fmtIso, sexName } from '../analysis';
	import { byDate, drawState, partsOf, type Picked, type SharedProfile } from '../data';
	import type { Profile } from '../data/types';
	import { t } from '../i18n';
	import { slide } from '../motion.svelte';

	interface Props {
		profile: SharedProfile;
		picked: Picked;
		/** Profile the parts go into, marks draws it already holds */
		target?: Profile;
		/** Report ids with a PDF at hand */
		pdfs?: Set<string>;
	}

	let { profile, picked = $bindable(), target, pdfs = new Set() }: Props = $props();

	const parts = $derived(partsOf(profile));
	const draws = $derived(profile.draws ?? []);
	const phases = $derived(profile.phases ?? []);

	const details = $derived(
		[
			profile.therapy && t.profile.therapyShort[profile.therapy],
			profile.sex && sexName(profile.sex, profile.therapy),
			profile.birth && `${t.profile.born} ${profile.birth}`,
			profile.height && `${profile.height} cm`
		]
			.filter(Boolean)
			.join(' · ')
	);

	const every = $derived(draws.length > 0 && draws.every((d) => picked.draws.includes(d.id)));
	const some = $derived(picked.draws.length > 0 && !every);

	let open = $state(false);

	const tag = (s: ReturnType<typeof drawState>) => (s === 'new' ? '' : t.io.drawState[s]);
</script>

<ul class="space-y-2 text-xs">
	{#if parts.includes('details')}
		<li>
			<label class="flex items-start gap-2">
				<input type="checkbox" bind:checked={picked.details} class="mt-0.5 rounded" />
				<span>
					<span class="font-medium text-ink">{t.io.details}</span>
					<span class="text-ink-3">· {profile.name}{details ? ` · ${details}` : ''}</span>
				</span>
			</label>
		</li>
	{/if}

	{#if parts.includes('phases')}
		<li>
			<label class="flex items-start gap-2">
				<input type="checkbox" bind:checked={picked.phases} class="mt-0.5 rounded" />
				<span>
					<span class="font-medium text-ink">{t.data.phases}</span>
					<span class="text-ink-3">· {t.io.phases(phases.length)}</span>
				</span>
			</label>
		</li>
	{/if}

	{#if parts.includes('draws')}
		<li>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<label class={['flex items-start gap-2', !draws.length && 'opacity-50']}>
					<input
						type="checkbox"
						checked={every}
						indeterminate={some}
						disabled={!draws.length}
						onchange={(e) => (picked.draws = e.currentTarget.checked ? draws.map((d) => d.id) : [])}
						class="mt-0.5 rounded"
					/>
					<span>
						<span class="font-medium text-ink">{t.data.draws}</span>
						<span class="num text-ink-3">· {t.io.picked(picked.draws.length, draws.length)}</span>
					</span>
				</label>
	
				{#if draws.length}
					<button
						type="button"
						aria-expanded={open}
						onclick={() => (open = !open)}
						class={[
							'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition-colors',
							open ? 'border-line-strong bg-surface-2 text-ink' : 'border-line text-ink-2 hover:bg-hover hover:text-ink'
						]}
					>
						<svg viewBox="0 0 16 16" class={['size-3 transition-transform', open && 'rotate-90']} aria-hidden="true">
							<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
						</svg>
						{t.io.pickDraws}
					</button>
				{/if}
			</div>
	
			{#if open && draws.length}
				<ul transition:slide={{ duration: 160 }} class="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
					{#each [...draws].sort(byDate) as d (d.id)}
						{const state = $derived(drawState(target, d))}
						<li>
							<label class="flex items-center gap-2 px-2 py-1.5 hover:bg-hover">
								<input type="checkbox" bind:group={picked.draws} value={d.id} class="rounded" />
								<span class="num w-24 shrink-0 font-medium text-ink">{fmtIso(d.date)}</span>
								<span class="min-w-0 flex-1 truncate text-ink-2">{d.lab || t.common.noLab}</span>
								<span class="num shrink-0 text-ink-3">{t.data.values(d.results.length)}</span>
								{#if d.report && pdfs.has(d.report)}<span class="shrink-0 rounded border border-line px-1 text-[10px] text-ink-2">PDF</span>{/if}
								{#if tag(state)}<span class={['shrink-0 text-[11px]', state === 'stored' ? 'text-ink-3' : 'text-[var(--serious)]']}>{tag(state)}</span>{/if}
							</label>
						</li>
					{/each}
				</ul>
			{/if}
		</li>
	{/if}
</ul>

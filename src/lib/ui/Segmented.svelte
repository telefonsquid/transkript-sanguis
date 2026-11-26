<script lang="ts" generics="T extends string">
	import { glide } from '../motion.svelte';

	interface Option {
		value: T;
		label: string;
		title?: string;
	}

	interface Props {
		options: Option[];
		value: T;
		label?: string;
		size?: 'sm' | 'md';
		/** Called on a pick, for values that need more than a plain assignment */
		onchange?: (value: T) => void;
	}

	let { options, value = $bindable(), label, size = 'md', onchange }: Props = $props();

	function pick(v: T) {
		value = v;
		onchange?.(v);
	}
</script>

<div class="inline-flex items-center gap-1.5">
	{#if label}<span class="label">{label}</span>{/if}
	<div role="radiogroup" aria-label={label} class={['relative inline-flex rounded-md border border-line bg-surface p-0.5', size === 'sm' ? 'h-6' : 'h-7']} {@attach glide('[aria-checked="true"]')}>
		<span data-pill class="inset-y-0.5 rounded-[5px] bg-ink"></span>
		{#each options as o (o.value)}
			<button
				type="button"
				role="radio"
				aria-checked={value === o.value}
				title={o.title}
				onclick={() => pick(o.value)}
				class={[
					'relative rounded-[5px] font-medium whitespace-nowrap transition-colors',
					size === 'sm' ? 'px-1.5 text-[11px]' : 'px-2 text-xs',
					value === o.value ? 'text-surface' : 'text-ink-2 hover:bg-hover hover:text-ink'
				]}
			>
				{o.label}
			</button>
		{/each}
	</div>
</div>

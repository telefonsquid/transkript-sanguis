<script lang="ts" module>
	import type { Status } from '../data';

	/** Arrow for a value outside its range, empty inside */
	export const statusGlyph = (s: Status | string) => (s === 'high' ? '▲' : s === 'low' ? '▼' : '');
</script>

<script lang="ts">
	import { t } from '../i18n';

	interface Props {
		status: Status;
		/** Names the status after the arrow, a value inside its range gets the name alone */
		label?: boolean;
		class?: string;
		title?: string;
	}

	let { status, label = false, class: cls, title }: Props = $props();
</script>

{#if status === 'high' || status === 'low'}
	<span class={cls} style:color="var(--{status})" {title}>{statusGlyph(status)}{label ? ` ${t.status[status]}` : ''}</span>
{:else if label && status === 'in'}
	<span class={['text-ink-3', cls]} {title}>{t.status.in}</span>
{/if}

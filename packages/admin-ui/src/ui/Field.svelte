<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		id: string;
		label: string;
		errors?: string[];
		/** Gets the attributes that tie the field to its label and error. */
		children: Snippet<
			[{ id: string; 'aria-invalid'?: 'true'; 'aria-describedby'?: string | undefined }]
		>;
	}

	let { id, label, errors, children }: Props = $props();
</script>

<div class="flex flex-col gap-2">
	<label for={id} class="text-sm leading-none font-medium">{label}</label>
	{@render children({
		id,
		'aria-invalid': errors ? 'true' : undefined,
		'aria-describedby': errors ? `${id}-error` : undefined
	})}
	{#if errors}
		<p id={`${id}-error`} class="text-destructive text-xs">{errors.join(' ')}</p>
	{/if}
</div>

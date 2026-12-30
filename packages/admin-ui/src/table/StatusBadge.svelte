<script lang="ts">
	interface Props {
		label: string;
		tone?: 'muted' | 'neutral' | 'negative';
		title?: string;
	}

	let { label, tone = 'muted', title }: Props = $props();

	const TONES = {
		muted: 'text-muted-foreground border-border border',
		neutral: 'bg-muted text-foreground',
		negative: 'bg-destructive/12 text-destructive'
	};
</script>

<span
	{title}
	class={[
		'inline-flex h-5 items-center rounded-md px-1.5 text-xs font-medium whitespace-nowrap tabular-nums',
		TONES[tone]
	]}
>
	{label}
</span>

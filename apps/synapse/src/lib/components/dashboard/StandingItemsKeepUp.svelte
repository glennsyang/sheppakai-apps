<script lang="ts">
	import type { KeepUpItem, KeepUpVerdict } from '#lib/server/dashboard/agenda-stats.js';

	let { items }: { items: KeepUpItem[] } = $props();

	const VERDICT: Record<KeepUpVerdict, { label: string; textClass: string }> = {
		'off-track': { label: 'Off track', textClass: 'text-destructive' },
		slipping: { label: 'Slipping', textClass: 'text-pen-warn' },
		'on-track': { label: 'On track', textClass: 'text-pen-fitness' },
		'too-new': { label: 'Too new to tell', textClass: 'text-muted-foreground' }
	};

	const judged = $derived(items.filter((item) => item.verdict !== 'too-new'));
	const onTrack = $derived(judged.filter((item) => item.verdict === 'on-track').length);
	const headline = $derived.by(() => {
		if (judged.length === 0) return 'Not enough days yet to judge.';
		if (onTrack === judged.length) return `All ${onTrack} on track.`;
		return `${onTrack} of ${judged.length} on track.`;
	});
</script>

{#if items.length === 0}
	<div class="border-rule border-b border-dashed py-8">
		<p class="text-sm font-medium">No standing items yet.</p>
		<a
			href="/tasks?tab=agenda"
			class="text-pen-tasks mt-1 inline-block text-sm font-bold hover:underline"
			>Set up your daily agenda</a
		>
	</div>
{:else}
	<p class="mb-3 text-2xl leading-tight font-black tracking-tight">{headline}</p>
	<ul>
		{#each items as item (item.key)}
			<li class="border-rule flex min-h-11 items-baseline gap-3 border-b py-2">
				<span class="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span>
				<span class="shrink-0 text-sm font-bold {VERDICT[item.verdict].textClass}">
					{VERDICT[item.verdict].label}
				</span>
				<span class="text-muted-foreground w-24 shrink-0 text-right text-xs tabular-nums">
					{item.done} of {item.scheduled}
					{item.scheduled === 1 ? 'day' : 'days'}
				</span>
			</li>
		{/each}
	</ul>
{/if}

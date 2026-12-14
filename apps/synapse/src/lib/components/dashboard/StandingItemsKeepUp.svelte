<script lang="ts">
	import type { KeepUpItem, KeepUpVerdict } from '#lib/server/dashboard/agenda-stats.js';

	let { items }: { items: KeepUpItem[] } = $props();

	const VERDICT: Record<KeepUpVerdict, { label: string; textClass: string }> = {
		'off-track': { label: 'Off track', textClass: 'text-destructive' },
		slipping: { label: 'Slipping', textClass: 'text-pen-warn' },
		'on-track': { label: 'On track', textClass: 'text-pen-fitness' },
		'too-new': { label: 'Too new to tell', textClass: 'text-muted-foreground' }
	};

	const hasTooNew = $derived(items.some((item) => item.verdict === 'too-new'));
	const LEGEND = $derived<{ verdict: KeepUpVerdict; rule: string }[]>([
		{ verdict: 'on-track', rule: '70%+' },
		{ verdict: 'slipping', rule: '40–69%' },
		{ verdict: 'off-track', rule: 'under 40%' },
		...(hasTooNew ? [{ verdict: 'too-new' as const, rule: 'under 4 days' }] : [])
	]);
</script>

{#if items.length === 0}
	<div class="border-rule border-b border-dashed py-8">
		<p class="text-sm font-medium">No standing items yet.</p>
		<a
			href="/tasks?tab=agenda"
			class="text-pen-tasks mt-1 inline-block text-sm font-bold hover:underline"
		>
			Set up your daily agenda
		</a>
	</div>
{:else}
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
	<!-- Thresholds mirror toVerdict() in #lib/server/dashboard/agenda-stats.ts -->
	<dl
		class="text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs"
		aria-label="Share of scheduled days done"
	>
		{#each LEGEND as entry (entry.verdict)}
			<div class="flex gap-1">
				<dt class="font-bold {VERDICT[entry.verdict].textClass}">{VERDICT[entry.verdict].label}</dt>
				<dd class="tabular-nums">{entry.rule}</dd>
			</div>
		{/each}
	</dl>
{/if}

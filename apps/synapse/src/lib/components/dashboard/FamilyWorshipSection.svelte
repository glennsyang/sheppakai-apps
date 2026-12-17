<script lang="ts">
	import { ArrowRight, Check, CircleAlert, CircleSlash, Lightbulb } from '@lucide/svelte/icons';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';

	import LogSessionDialog from '#lib/components/family-worship/LogSessionDialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import type {
		FamilyWorshipCard,
		LogDefaults,
		sessionSchema,
		TopicRef
	} from '#lib/schemas/family-worship.js';
	import { formatDateMedium } from '#lib/utils/date.js';

	interface Props {
		card: FamilyWorshipCard;
		sessionForm: SuperValidated<Infer<typeof sessionSchema>>;
		topics: TopicRef[];
		today: string;
	}

	let { card, sessionForm, topics, today }: Props = $props();

	let dialogOpen = $state(false);
	// "We did it" logs today in this week; "Log it" logs the overdue week's missed day.
	let logDefaults = $state<LogDefaults>();

	function openLog(defaults: LogDefaults) {
		logDefaults = defaults;
		dialogOpen = true;
	}
</script>

<section aria-labelledby="family-worship-h" class="min-w-0">
	<div class="ruled mb-1 flex items-baseline gap-3 pb-2">
		<h2 id="family-worship-h" class="text-2xl font-black tracking-tight">Family Worship</h2>
		<span class="text-muted-foreground text-sm">{card.dayLabel}</span>
		{#if card.rescheduled}
			<span class="text-pen-worship text-xs font-semibold">Rescheduled</span>
		{/if}
		<a
			href="/family-worship"
			class="text-pen-worship ml-auto flex items-center gap-1 text-xs font-bold hover:underline"
		>
			Plan<ArrowRight class="size-3" aria-hidden="true" />
		</a>
	</div>

	{#if card.overdue}
		<div class="border-rule flex min-h-14 items-center gap-3 border-b py-2">
			<CircleAlert
				class="text-destructive size-5 shrink-0 motion-safe:animate-pulse"
				aria-hidden="true"
			/>
			<span class="text-destructive min-w-0 flex-1 font-semibold">
				Not logged yet
				<span class="block text-xs font-normal">
					Missed {formatDateMedium(card.overdue.missedDate)}
				</span>
			</span>
			<Button
				size="sm"
				variant="destructive"
				class="shrink-0"
				disabled={topics.length === 0}
				onclick={() => card.overdue && openLog(card.overdue.logDefaults)}
			>
				Log it
			</Button>
		</div>
	{/if}

	<div class="border-rule flex min-h-14 items-center gap-3 border-b py-2">
		{#if card.state === 'done'}
			<Check class="text-pen-worship size-5 shrink-0" aria-hidden="true" />
			<span class="min-w-0 flex-1 truncate font-semibold">{card.topic?.title}</span>
			<span class="text-pen-worship shrink-0 text-sm font-bold">Done</span>
		{:else if card.state === 'skipped'}
			<CircleSlash class="text-muted-foreground size-5 shrink-0" aria-hidden="true" />
			<span class="text-muted-foreground min-w-0 flex-1 truncate">
				Skipped{card.skipReason ? `: ${card.skipReason}` : ''}
			</span>
		{:else}
			{#if card.state === 'suggested'}
				<Lightbulb class="text-pen-worship size-5 shrink-0" aria-hidden="true" />
			{/if}
			<span class="min-w-0 flex-1">
				{#if card.topic}
					<span class="block truncate font-semibold">{card.topic.title}</span>
					{#if card.state === 'suggested'}
						<span class="text-muted-foreground text-xs">Suggested from the Topic Queue</span>
					{/if}
				{:else}
					<span class="text-muted-foreground italic">Nothing planned</span>
				{/if}
			</span>
			{#if !card.overdue?.isThisWeek}
				<Button
					size="sm"
					class="bg-pen-worship hover:bg-pen-worship shrink-0 text-white"
					disabled={topics.length === 0}
					onclick={() => openLog(card.logDefaults)}
				>
					We did it
				</Button>
			{/if}
		{/if}
	</div>

	<LogSessionDialog
		formData={sessionForm}
		bind:open={dialogOpen}
		instanceId="dashboard"
		actionPath="/family-worship"
		{topics}
		{today}
		defaults={logDefaults ?? card.logDefaults}
		onClose={() => (dialogOpen = false)}
	/>
</section>

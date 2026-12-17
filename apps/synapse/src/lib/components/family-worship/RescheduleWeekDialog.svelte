<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';
	import { superForm } from 'sveltekit-superforms';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import type { rescheduleWeekSchema, ScheduledDay } from '#lib/schemas/family-worship.js';
	import { addDaysToDateString, formatDateMedium } from '#lib/utils/date.js';

	import WeekActionForm from './WeekActionForm.svelte';

	/**
	 * Moves one week to another day of that week (Monday to Sunday) without changing the Usual
	 * Weekday. A Rescheduled Week can also be put back on its usual day.
	 */
	interface Props {
		formData: SuperValidated<Infer<typeof rescheduleWeekSchema>>;
		open: boolean;
		/** The week to move, or null while closed. `date` is its current Scheduled Day. */
		week: ScheduledDay | null;
		onClose: () => void;
	}

	let { formData, open = $bindable(), week, onClose }: Props = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(formData, {
		id: 'reschedule-week',
		resetForm: false,
		onUpdate: ({ form }) => {
			if (form.message?.type === 'success') {
				toast.success(form.message.text);
				onClose();
			} else if (form.message?.type === 'error') {
				toast.error(form.message.text);
			}
		},
		onError: ({ result }) => {
			toast.error(`Failed to reschedule the week: ${result.error.message}`);
		}
	});

	// Start each opening from the week's current Scheduled Day. Only `week` is tracked.
	$effect(() => {
		const current = week;
		untrack(() => {
			if (!current) return;
			$form.weekStart = current.weekStart;
			$form.date = current.date;
		});
	});

	const lastDay = $derived(week ? addDaysToDateString(week.weekStart, 6) : undefined);
</script>

<Dialog.Root
	{open}
	onOpenChange={(isOpen) => {
		if (!isOpen) onClose();
	}}
>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Reschedule this week</Dialog.Title>
			<Dialog.Description>
				{week ? `Move the week of ${formatDateMedium(week.weekStart)} to another day.` : ''} Your usual
				day stays the same for other weeks.
			</Dialog.Description>
		</Dialog.Header>
		{#if week}
			<form method="POST" action="/family-worship?/rescheduleWeek" use:enhance>
				<input type="hidden" name="weekStart" value={$form.weekStart} />
				<div class="grid gap-2 py-4">
					<Label for="reschedule-date">Day</Label>
					<Input
						id="reschedule-date"
						name="date"
						type="date"
						min={week.weekStart}
						max={lastDay}
						bind:value={$form.date}
						aria-invalid={$errors.date ? 'true' : undefined}
						aria-describedby={$errors.date ? 'reschedule-date-error' : undefined}
						class={$errors.date ? 'border-destructive' : ''}
						required
					/>
					{#if $errors.date}
						<p id="reschedule-date-error" class="text-destructive text-sm">{$errors.date}</p>
					{/if}
				</div>
				<Dialog.Footer>
					<Button type="button" variant="outline" onclick={onClose}>Cancel</Button>
					<Button
						type="submit"
						disabled={$submitting}
						class="bg-pen-worship hover:bg-pen-worship text-white"
					>
						{$submitting ? 'Saving...' : 'Reschedule'}
					</Button>
				</Dialog.Footer>
			</form>
			{#if week.rescheduled}
				<WeekActionForm action="clearReschedule" weekStart={week.weekStart} onDone={onClose}>
					{#snippet children({ submitting: resetting })}
						<Button
							type="submit"
							variant="ghost"
							size="sm"
							disabled={resetting}
							class="justify-self-start"
						>
							Reset to usual day
						</Button>
					{/snippet}
				</WeekActionForm>
			{/if}
		{/if}
	</Dialog.Content>
</Dialog.Root>

<script lang="ts">
	import { enhance as enhanceAction, type SubmitFunction } from '$app/forms';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import { ALERT_DIRECTION_LABELS, ALERT_DIRECTIONS } from '#lib/alerts.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import SectionHeader from '#lib/components/SectionHeader.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney } from '#lib/decimal.js';
	import { createAlertSchema } from '#lib/formSchemas/index.js';
	import type { Security } from '#lib/securities.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type AlertRow = (typeof data.alerts)[number];

	// svelte-ignore state_referenced_locally
	const { form, errors, message, enhance, submitting } = superForm(data.form, {
		validators: zod4Client(createAlertSchema),
		// Picking a Security reloads the page's data, which must not wipe what has been typed.
		resetForm: false,
		onUpdate: ({ form }) => {
			if (form.message?.type === 'error') return;
			form.data.price = '';
		}
	});

	// Picked Securities not yet in `data.securities` (the page's data reloads just after a pick).
	let picked = $state<Security[]>([]);
	let choices = $derived([
		...data.securities,
		...picked.filter((p) => !data.securities.some((s) => s.id === p.id))
	]);
	let chosen = $derived(choices.find((s) => s.id === $form.securityId));

	function onPick(security: Security) {
		picked = [...picked, security];
		$form.securityId = security.id;
	}

	const securityLabel = (s: Security) => `${s.ticker} (${s.market}) · ${s.name}`;

	let armed = $derived(data.alerts.filter((a) => a.state === 'armed'));
	let fired = $derived(data.alerts.filter((a) => a.state === 'fired'));

	let busy = $state<string | null>(null);
	let deleting = $state<AlertRow | null>(null);
	let deleteOpen = $state(false);

	function startDelete(row: AlertRow) {
		deleting = row;
		deleteOpen = true;
	}

	/** Toasts the re-arm's answer (a warning when it is already met) and reloads the lists. */
	function rearm(id: string): ReturnType<SubmitFunction> {
		busy = id;
		return async ({ result, update }) => {
			const { type, text } = actionMessage(result, {
				success: 'Alert re-armed.',
				error: 'Could not re-arm that alert.'
			});
			toast[type](text);
			await update({ navigate: false });
			busy = null;
		};
	}

	const describe = (row: AlertRow) =>
		`${row.ticker}: ${ALERT_DIRECTION_LABELS[row.direction].toLowerCase()} $${formatMoney(row.shownPrice)}`;
</script>

<svelte:head>
	<title>Alerts</title>
</svelte:head>

{#snippet alertPrice(row: AlertRow)}
	<span class="tabular-nums">${formatMoney(row.shownPrice)}</span>
	<span class="text-muted-foreground text-xs">{row.currency}</span>
	{#if row.splitAdjusted}
		<span
			class="text-muted-foreground block text-xs"
			title="Set at ${formatMoney(row.price)} before a split"
		>
			split-adjusted
		</span>
	{/if}
{/snippet}

{#snippet security(row: AlertRow)}
	<a class="font-medium hover:underline" href="/securities/{row.securityId}">{row.ticker}</a>
	<span class="text-muted-foreground text-xs">{row.market}</span>
{/snippet}

<PageShell
	title="Alerts"
	subtitle="Get an email and a push when a security closes at or above, or at or below, a price. Checked at each daily update."
>
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">New alert</Card.Title>
			<Card.Description>
				An armed alert counts toward the securities the daily update can track.
			</Card.Description>
		</Card.Header>
		<Card.Content class="space-y-4">
			<div class="space-y-2">
				<p class="text-sm font-medium">Find a security not listed below</p>
				<SecurityPicker searchForm={data.searchForm} callsLeft={data.callsLeft} {onPick} />
			</div>

			<form method="POST" action="?/createAlert" use:enhance class="space-y-4">
				{#if $message}
					<FormMessage type={$message.type} text={$message.text} />
				{/if}

				<div class="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
					<div class="space-y-2">
						<Label for="alert-security">Security</Label>
						<Select.Root type="single" bind:value={$form.securityId}>
							<Select.Trigger id="alert-security" class="w-full">
								<span class="truncate">
									{chosen ? securityLabel(chosen) : 'Pick a security, or search above'}
								</span>
							</Select.Trigger>
							<Select.Content>
								{#each choices as option (option.id)}
									<Select.Item value={option.id} label={securityLabel(option)} />
								{/each}
							</Select.Content>
						</Select.Root>
						<input type="hidden" name="securityId" value={$form.securityId} />
						{#if $errors.securityId}
							<p class="text-destructive text-sm">{$errors.securityId}</p>
						{/if}
					</div>

					<div class="space-y-2">
						<Label for="alert-direction">When</Label>
						<Select.Root type="single" bind:value={$form.direction}>
							<Select.Trigger id="alert-direction" class="w-full">
								{ALERT_DIRECTION_LABELS[$form.direction]}
							</Select.Trigger>
							<Select.Content>
								{#each ALERT_DIRECTIONS as option (option)}
									<Select.Item value={option} label={ALERT_DIRECTION_LABELS[option]} />
								{/each}
							</Select.Content>
						</Select.Root>
						<input type="hidden" name="direction" value={$form.direction} />
					</div>

					<div class="space-y-2">
						<Label for="alert-price">Price{chosen ? ` (${chosen.currency})` : ''}</Label>
						<Input
							id="alert-price"
							name="price"
							inputmode="decimal"
							autocomplete="off"
							placeholder="e.g. 140"
							bind:value={$form.price}
							aria-invalid={$errors.price ? 'true' : undefined}
							required
						/>
						{#if $errors.price}<p class="text-destructive text-sm">{$errors.price}</p>{/if}
					</div>
				</div>

				<Button type="submit" disabled={$submitting}>Arm alert</Button>
			</form>
		</Card.Content>
	</Card.Root>

	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{:else}
		<SectionHeader title="Armed ({armed.length})" />
		{#if armed.length === 0}
			<p class="text-muted-foreground py-6 text-center text-sm">No armed alerts.</p>
		{:else}
			<div class="border-border border-b">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>Security</Table.Head>
							<Table.Head>When</Table.Head>
							<Table.Head>Price</Table.Head>
							<Table.Head>Set on</Table.Head>
							<Table.Head class="w-24"><span class="sr-only">Actions</span></Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each armed as row (row.id)}
							<Table.Row>
								<Table.Cell>{@render security(row)}</Table.Cell>
								<Table.Cell>{ALERT_DIRECTION_LABELS[row.direction]}</Table.Cell>
								<Table.Cell>{@render alertPrice(row)}</Table.Cell>
								<Table.Cell class="whitespace-nowrap">
									{formatLocalTimestamp(row.priceDate)}
								</Table.Cell>
								<Table.Cell class="text-right">
									<Button size="sm" variant="ghost" onclick={() => startDelete(row)}>Delete</Button>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{/if}

		<SectionHeader title="Fired ({fired.length})" />
		{#if fired.length === 0}
			<p class="text-muted-foreground py-6 text-center text-sm">No alert has fired yet.</p>
		{:else}
			<div class="border-border border-b">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>Security</Table.Head>
							<Table.Head>When</Table.Head>
							<Table.Head>Price</Table.Head>
							<Table.Head>Fired</Table.Head>
							<Table.Head>Close</Table.Head>
							<Table.Head class="w-40"><span class="sr-only">Actions</span></Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each fired as row (row.id)}
							<Table.Row>
								<Table.Cell>{@render security(row)}</Table.Cell>
								<Table.Cell>{ALERT_DIRECTION_LABELS[row.direction]}</Table.Cell>
								<Table.Cell>{@render alertPrice(row)}</Table.Cell>
								<Table.Cell class="whitespace-nowrap">
									{row.firedDate ? formatLocalTimestamp(row.firedDate) : '—'}
								</Table.Cell>
								<Table.Cell class="tabular-nums">
									{row.firedClose ? `$${formatMoney(row.firedClose)}` : '—'}
								</Table.Cell>
								<Table.Cell>
									<div class="flex justify-end gap-1">
										<form
											method="POST"
											action="?/rearmAlert"
											use:enhanceAction={() => rearm(row.id)}
										>
											<input type="hidden" name="id" value={row.id} />
											<Button type="submit" size="sm" variant="outline" disabled={busy === row.id}>
												Re-arm
											</Button>
										</form>
										<Button size="sm" variant="ghost" onclick={() => startDelete(row)}>
											Delete
										</Button>
									</div>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{/if}
	{/if}
</PageShell>

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete alert"
	message={deleting ? `Delete the alert on ${describe(deleting)}?` : 'Delete this alert?'}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteAlert"
/>

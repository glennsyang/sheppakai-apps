<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { toast } from 'svelte-sonner';
	import { defaults, fileProxy, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney } from '#lib/decimal.js';
	import { importConfirmSchema, importUploadSchema } from '#lib/formSchemas/index.js';
	import type { ImportPlan, PlanRow } from '#lib/server/brokerage-import/plan.js';
	import { TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let preview = $state<ImportPlan | null>(null);

	const uploadValidators = zod4Client(importUploadSchema);
	// No file until one is chosen; the schema refuses it then.
	const upload = superForm(defaults({ file: undefined as unknown as File }, uploadValidators), {
		id: 'importUpload',
		validators: uploadValidators,
		onUpdate: ({ form, result }) => {
			if (!form.valid || result.type !== 'success') return;
			const next = result.data as { preview?: ImportPlan; csv?: string };
			if (!next.preview || next.csv === undefined) return;
			preview = next.preview;
			$confirmForm = {
				csv: next.csv,
				links: next.preview.accounts.map((a) => ({
					externalAccountId: a.externalAccountId,
					accountId: a.accountId ?? ''
				}))
			};
			$confirmMessage = undefined;
		}
	});
	const {
		form: uploadForm,
		errors: uploadErrors,
		message: uploadMessage,
		submitting: uploading
	} = upload;
	const file = fileProxy(uploadForm, 'file');

	const confirmValidators = zod4Client(importConfirmSchema);
	const confirm = superForm(defaults({ csv: '', links: [] }, confirmValidators), {
		id: 'importConfirm',
		validators: confirmValidators,
		dataType: 'json',
		resetForm: false,
		onUpdate: ({ form, result }) => {
			if (result.type === 'success') {
				const next = result.data as { preview?: ImportPlan };
				if (next.preview) preview = next.preview;
			}
			if (form.message?.type === 'success') {
				toast.success(form.message.text);
				preview = null;
			}
		},
		onError: ({ result }) => {
			toast.error(`Failed to import: ${result.error.message}`);
		}
	});
	const {
		form: confirmForm,
		message: confirmMessage,
		submitting: confirming,
		enhance: confirmEnhance
	} = confirm;

	let counts = $derived({
		new: preview?.rows.filter((r) => r.status === 'new').length ?? 0,
		recorded: preview?.rows.filter((r) => r.status === 'recorded').length ?? 0,
		skipped: preview?.rows.filter((r) => r.status === 'skipped').length ?? 0
	});
	// A link chosen here but not yet in the preview: its rows can't be checked for duplicates yet.
	let linksChanged = $derived(
		preview !== null &&
			$confirmForm.links.some(
				(l) =>
					l.accountId !==
					(preview?.accounts.find((a) => a.externalAccountId === l.externalAccountId)?.accountId ??
						'')
			)
	);
	let unlinked = $derived($confirmForm.links.some((l) => l.accountId === ''));

	const accountName = (id: string) => data.accounts.find((a) => a.id === id)?.name;

	function what(row: PlanRow) {
		if (row.status !== 'new') return row.description;
		const { values } = row;
		const label = TRANSACTION_TYPE_LABELS[values.type];
		return values.type === 'dividend'
			? `${label} of ${formatMoney(values.amount)}`
			: `${label} ${values.quantity} at ${values.price}`;
	}

	const STATUS: Record<
		PlanRow['status'],
		{ text: string; variant: 'default' | 'secondary' | 'outline' }
	> = {
		new: { text: 'New', variant: 'default' },
		recorded: { text: 'Already recorded', variant: 'secondary' },
		skipped: { text: 'Skipped', variant: 'outline' }
	};
</script>

<svelte:head>
	<title>Import from Wealthsimple</title>
</svelte:head>

<PageShell
	title="Import from Wealthsimple"
	subtitle="Upload an activity export to bring in its buys and dividends. Nothing is saved until you confirm, and the file itself is never kept."
>
	{#snippet actions()}
		<Button variant="outline" href="/transactions">
			<ArrowLeftIcon class="size-4" />
			Transactions
		</Button>
	{/snippet}

	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{:else}
		<Card.Root>
			<Card.Content class="space-y-4 pt-6">
				<form
					method="POST"
					action="?/preview"
					enctype="multipart/form-data"
					class="flex flex-col gap-3 sm:flex-row sm:items-end"
					use:upload.enhance
				>
					<div class="flex-1 space-y-2">
						<Label for="import-file">Activity export (.csv)</Label>
						<input
							id="import-file"
							type="file"
							name="file"
							accept=".csv,text/csv"
							bind:files={$file}
							class="file:bg-muted block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5"
						/>
						{#if $uploadErrors.file}
							<p class="text-destructive text-sm">{$uploadErrors.file}</p>
						{/if}
					</div>
					<Button type="submit" disabled={$uploading}>
						<UploadIcon class="size-4" />
						Preview
					</Button>
				</form>
				{#if $uploadMessage}
					<FormMessage type={$uploadMessage.type} text={$uploadMessage.text} />
				{/if}
			</Card.Content>
		</Card.Root>

		{#if $confirmMessage?.type === 'success'}
			<FormMessage type="success" text={$confirmMessage.text} />
		{/if}

		{#if preview}
			<form method="POST" action="?/confirm" class="space-y-4" use:confirmEnhance>
				{#if preview.accounts.length > 0}
					<Card.Root>
						<Card.Header>
							<Card.Title>Accounts</Card.Title>
							<Card.Description>
								Which of your accounts each Wealthsimple account goes into. A new link is remembered
								after you confirm.
							</Card.Description>
						</Card.Header>
						<Card.Content class="space-y-3">
							{#each $confirmForm.links as link, i (link.externalAccountId)}
								{@const exported = preview.accounts.find(
									(a) => a.externalAccountId === link.externalAccountId
								)}
								<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
									<Label for="import-link-{i}" class="sm:w-60">
										Wealthsimple {exported?.name ?? ''}
									</Label>
									{#if exported?.linked && exported.accountId}
										<!-- Linked by an earlier import: the link is kept as it is. -->
										<p id="import-link-{i}" class="text-sm">
											{accountName(exported.accountId) ?? 'Linked'}
										</p>
									{:else}
										<Select.Root type="single" bind:value={$confirmForm.links[i].accountId}>
											<Select.Trigger id="import-link-{i}" class="w-full sm:w-64">
												{accountName(link.accountId) ?? 'Choose an account'}
											</Select.Trigger>
											<Select.Content>
												{#each data.accounts as account (account.id)}
													<Select.Item value={account.id} label={account.name} />
												{/each}
											</Select.Content>
										</Select.Root>
									{/if}
								</div>
							{/each}
						</Card.Content>
					</Card.Root>
				{/if}

				<Card.Root>
					<Card.Header>
						<Card.Title>Preview</Card.Title>
						<Card.Description>
							{counts.new} new · {counts.recorded} already recorded · {counts.skipped} skipped
						</Card.Description>
					</Card.Header>
					<Card.Content>
						<Table.Root>
							<Table.Header>
								<Table.Row>
									<Table.Head>Date</Table.Head>
									<Table.Head>Symbol</Table.Head>
									<Table.Head>What</Table.Head>
									<Table.Head>Status</Table.Head>
								</Table.Row>
							</Table.Header>
							<Table.Body>
								{#each preview.rows as row (row.line)}
									<Table.Row>
										<Table.Cell class="whitespace-nowrap">
											{row.date ? formatLocalTimestamp(row.date) : '—'}
										</Table.Cell>
										<Table.Cell>{row.symbol || '—'}</Table.Cell>
										<Table.Cell class="max-w-md">
											<span class="block truncate" title={row.description}>{what(row)}</span>
											{#if row.status === 'skipped'}
												<span class="text-muted-foreground block text-xs">{row.reason}</span>
											{/if}
										</Table.Cell>
										<Table.Cell>
											<Badge variant={STATUS[row.status].variant}>{STATUS[row.status].text}</Badge>
										</Table.Cell>
									</Table.Row>
								{/each}
							</Table.Body>
						</Table.Root>
					</Card.Content>
				</Card.Root>

				{#if $confirmMessage?.type === 'error'}
					<FormMessage type="error" text={$confirmMessage.text} />
				{/if}

				<div class="flex flex-wrap justify-end gap-2">
					{#if linksChanged}
						<Button
							type="submit"
							variant="outline"
							formaction="?/refreshPreview"
							disabled={$confirming}
						>
							Update preview
						</Button>
					{/if}
					<Button
						type="submit"
						disabled={$confirming || unlinked || linksChanged || counts.new === 0}
					>
						Import {counts.new}
						{counts.new === 1 ? 'row' : 'rows'}
					</Button>
				</div>
			</form>
		{/if}
	{/if}
</PageShell>

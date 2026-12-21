<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { toast } from 'svelte-sonner';
	import { defaults, fileProxy, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney } from '#lib/decimal.js';
	import { importConfirmSchema, importUploadSchema } from '#lib/formSchemas/index.js';
	import type { Security } from '#lib/securities.js';
	import type { ImportPlan, PlanRow } from '#lib/server/brokerage-import/plan.js';
	import { TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let preview = $state<ImportPlan | null>(null);

	/** The choices a preview was planned with: what the form starts from after each preview. */
	function choicesFrom(plan: ImportPlan) {
		return {
			links: plan.accounts.map((a) => ({
				externalAccountId: a.externalAccountId,
				accountId: a.accountId ?? ''
			})),
			securities: plan.picks.map((p) => ({ ...p })),
			decisions: plan.rows.flatMap((r) =>
				isAddedRow(r) ? [{ line: r.line, keep: r.keep, status: r.status }] : []
			)
		};
	}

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
			pickedLabels = {};
			$confirmForm = { csv: next.csv, ...choicesFrom(next.preview) };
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
	const confirm = superForm(
		defaults({ csv: '', links: [], securities: [], decisions: [] }, confirmValidators),
		{
			id: 'importConfirm',
			validators: confirmValidators,
			dataType: 'json',
			resetForm: false,
			onUpdate: ({ form, result }) => {
				if (result.type === 'success') {
					const next = result.data as { preview?: ImportPlan };
					if (next.preview) {
						preview = next.preview;
						// A refused pick or a stale choice drops out, so the form matches the preview.
						Object.assign(form.data, choicesFrom(next.preview));
					}
				}
				if (form.message?.type === 'success') {
					toast.success(form.message.text);
					preview = null;
				}
			},
			onError: ({ result }) => {
				toast.error(`Failed to import: ${result.error.message}`);
			}
		}
	);
	const {
		form: confirmForm,
		message: confirmMessage,
		submitting: confirming,
		enhance: confirmEnhance
	} = confirm;

	const count = (status: PlanRow['status']) =>
		preview?.rows.filter((r) => r.status === status).length ?? 0;
	let counts = $derived({
		kept: preview?.rows.filter((r) => isAddedRow(r) && r.keep).length ?? 0,
		near: count('near'),
		recorded: count('recorded'),
		needsSecurity: count('needsSecurity'),
		skipped: count('skipped')
	});

	/** The choices as a comparable key: order doesn't matter. */
	const choicesKey = ({ links, securities, decisions }: ReturnType<typeof choicesFrom>) =>
		JSON.stringify([
			links.map((l) => `${l.externalAccountId}=${l.accountId}`).toSorted(),
			securities.map((p) => `${p.symbol}=${p.securityId}`).toSorted(),
			decisions.map((d) => `${d.line}=${d.status}:${d.keep}`).toSorted()
		]);
	// A choice made here but not yet in the preview: duplicates and rule flags aren't checked yet.
	let choicesChanged = $derived(
		preview !== null && choicesKey($confirmForm) !== choicesKey(choicesFrom(preview))
	);
	let unlinked = $derived($confirmForm.links.some((l) => l.accountId === ''));
	// A kept row that breaks a rule: skip it (or what it depends on) before importing.
	let flagged = $derived(
		preview?.rows.filter((r) => isAddedRow(r) && r.keep && r.flag).length ?? 0
	);

	const keeps = (line: number) =>
		$confirmForm.decisions.find((d) => d.line === line)?.keep ?? false;

	function setKeep(line: number, keep: boolean) {
		$confirmForm.decisions = $confirmForm.decisions.map((d) =>
			d.line === line ? { ...d, keep } : d
		);
	}

	// The picker dialog, for the export symbol being picked; picked labels by symbol.
	let pickingSymbol = $state<string | null>(null);
	let pickedLabels = $state<Record<string, string>>({});

	const pickedFor = (symbol: string) =>
		$confirmForm.securities.find((p) => p.symbol === symbol)?.securityId;

	function onPick(security: Security) {
		const symbol = pickingSymbol;
		if (symbol === null) return;
		pickedLabels[symbol] = `${security.ticker} (${security.market})`;
		$confirmForm.securities = [
			...$confirmForm.securities.filter((p) => p.symbol !== symbol),
			{ symbol, securityId: security.id }
		];
		pickingSymbol = null;
	}

	// `plan.ts` is server-only, so its `isAddedRow` can't be imported here: the same test.
	function isAddedRow(row: PlanRow): row is Extract<PlanRow, { status: 'new' | 'near' }> {
		return row.status === 'new' || row.status === 'near';
	}

	const accountName = (id: string) => data.accounts.find((a) => a.id === id)?.name;

	function what(row: PlanRow) {
		if (!isAddedRow(row)) return row.description;
		const { values } = row;
		const label = TRANSACTION_TYPE_LABELS[values.type];
		return values.type === 'buy' || values.type === 'sell'
			? `${label} ${values.quantity} at ${values.price}`
			: `${label} of ${formatMoney(values.amount)}`;
	}

	const STATUS: Record<
		PlanRow['status'],
		{ text: string; variant: 'default' | 'secondary' | 'outline' }
	> = {
		new: { text: 'New', variant: 'default' },
		near: { text: 'Possibly recorded', variant: 'outline' },
		recorded: { text: 'Already recorded', variant: 'secondary' },
		needsSecurity: { text: 'Needs a security', variant: 'outline' },
		skipped: { text: 'Skipped', variant: 'outline' }
	};
</script>

<svelte:head>
	<title>Import from Wealthsimple</title>
</svelte:head>

<PageShell
	title="Import from Wealthsimple"
	subtitle="Upload an activity export to bring in its buys, sells, dividends, deposits and withdrawals. Nothing is saved until you confirm, and the file itself is never kept."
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
								{const exported = $derived(
									preview.accounts.find((a) => a.externalAccountId === link.externalAccountId)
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
							{counts.kept} to import · {counts.near} possibly recorded · {counts.recorded} already recorded
							· {counts.needsSecurity} needing a security · {counts.skipped} skipped. Rows possibly recorded
							are skipped unless you tick them.
						</Card.Description>
					</Card.Header>
					<Card.Content>
						<Table.Root>
							<Table.Header>
								<Table.Row>
									<Table.Head class="w-10"><span class="sr-only">Import</span></Table.Head>
									<Table.Head>Date</Table.Head>
									<Table.Head>Symbol</Table.Head>
									<Table.Head>What</Table.Head>
									<Table.Head>Status</Table.Head>
								</Table.Row>
							</Table.Header>
							<Table.Body>
								{#each preview.rows as row (row.line)}
									<Table.Row>
										<Table.Cell>
											{#if isAddedRow(row)}
												<Checkbox
													checked={keeps(row.line)}
													onCheckedChange={(checked) => setKeep(row.line, checked === true)}
													aria-label="Import the row of {row.date}: {what(row)}"
												/>
											{/if}
										</Table.Cell>
										<Table.Cell class="whitespace-nowrap">
											{row.date ? formatLocalTimestamp(row.date) : '—'}
										</Table.Cell>
										<Table.Cell>
											{row.symbol || '—'}
											{#if pickedLabels[row.symbol] && preview.picks.some((p) => p.symbol === row.symbol)}
												<span class="text-muted-foreground block text-xs">
													as {pickedLabels[row.symbol]}
												</span>
											{/if}
										</Table.Cell>
										<Table.Cell class="max-w-md">
											<span class="block truncate" title={row.description}>{what(row)}</span>
											{#if row.status === 'skipped'}
												<span class="text-muted-foreground block text-xs">{row.reason}</span>
											{:else if row.status === 'near'}
												<span class="text-muted-foreground block text-xs">
													A recorded transaction on {formatLocalTimestamp(row.nearDate)} has the same
													amount.
												</span>
											{:else if row.status === 'needsSecurity'}
												{const picked = $derived(pickedFor(row.symbol))}
												<span class="text-muted-foreground block text-xs">
													{picked
														? `Picked ${pickedLabels[row.symbol] ?? 'a security'}: update the preview.`
														: row.reason}
												</span>
												<Button
													type="button"
													variant="outline"
													size="sm"
													class="mt-1"
													onclick={() => (pickingSymbol = row.symbol)}
												>
													{picked ? 'Pick another' : 'Pick a security'}
												</Button>
											{/if}
											{#if isAddedRow(row) && row.flag && row.keep}
												<span class="text-destructive block text-xs">{row.flag}</span>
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

				{#if flagged > 0 && !choicesChanged}
					<FormMessage
						type="error"
						text={flagged === 1
							? 'A row breaks a rule (shown in red). Skip it, then update the preview.'
							: `${flagged} rows break a rule (shown in red). Skip them, then update the preview.`}
					/>
				{/if}

				<div class="flex flex-wrap justify-end gap-2">
					{#if choicesChanged}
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
						disabled={$confirming || unlinked || choicesChanged || flagged > 0 || counts.kept === 0}
					>
						Import {counts.kept}
						{counts.kept === 1 ? 'row' : 'rows'}
					</Button>
				</div>
			</form>
		{/if}

		<Dialog.Root
			open={pickingSymbol !== null}
			onOpenChange={(open) => {
				if (!open) pickingSymbol = null;
			}}
		>
			<Dialog.Content class="sm:max-w-lg">
				<Dialog.Header>
					<Dialog.Title>Pick the security for {pickingSymbol}</Dialog.Title>
					<Dialog.Description>
						Every row with this symbol goes into the security you pick. A new one is added and its
						prices fetched, as anywhere else. A CDR is priced in CAD; pick the listing these rows
						were traded in.
					</Dialog.Description>
				</Dialog.Header>
				<SecurityPicker searchForm={data.searchForm} callsLeft={data.callsLeft} {onPick} />
			</Dialog.Content>
		</Dialog.Root>
	{/if}
</PageShell>

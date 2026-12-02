<script lang="ts">
	import {
		ACCOUNT_NAME_MAX,
		ACCOUNT_TYPE_LABELS,
		ACCOUNT_TYPES,
		BASE_CURRENCIES,
		type AccountType,
		type BaseCurrency
	} from '#lib/accounts.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';

	// The name, type and base-currency fields shared by the add and edit dialogs. Type and
	// currency always hold a value: a new Account starts as TFSA / CAD.
	interface Props {
		/** Prefix for the inputs' ids, unique per dialog. */
		idPrefix: string;
		name: string;
		type: AccountType;
		baseCurrency: BaseCurrency;
		errors: { name?: string[]; type?: string[]; baseCurrency?: string[] };
	}

	let {
		idPrefix,
		name = $bindable(),
		type = $bindable(),
		baseCurrency = $bindable(),
		errors
	}: Props = $props();
</script>

<div class="space-y-2">
	<Label for="{idPrefix}-name">Name</Label>
	<Input
		id="{idPrefix}-name"
		name="name"
		placeholder="e.g. Questrade TFSA"
		bind:value={name}
		aria-invalid={errors.name ? 'true' : undefined}
		required
		maxlength={ACCOUNT_NAME_MAX}
	/>
	{#if errors.name}
		<p class="text-destructive text-sm">{errors.name}</p>
	{/if}
</div>

<div class="grid gap-4 sm:grid-cols-2">
	<div class="space-y-2">
		<Label for="{idPrefix}-type">Type</Label>
		<Select.Root type="single" bind:value={type}>
			<Select.Trigger id="{idPrefix}-type" class="w-full">
				{ACCOUNT_TYPE_LABELS[type]}
			</Select.Trigger>
			<Select.Content>
				{#each ACCOUNT_TYPES as option (option)}
					<Select.Item value={option} label={ACCOUNT_TYPE_LABELS[option]} />
				{/each}
			</Select.Content>
		</Select.Root>
		<input type="hidden" name="type" value={type} />
		{#if errors.type}
			<p class="text-destructive text-sm">{errors.type}</p>
		{/if}
	</div>

	<div class="space-y-2">
		<Label for="{idPrefix}-currency">Base currency</Label>
		<Select.Root type="single" bind:value={baseCurrency}>
			<Select.Trigger id="{idPrefix}-currency" class="w-full">
				{baseCurrency}
			</Select.Trigger>
			<Select.Content>
				{#each BASE_CURRENCIES as option (option)}
					<Select.Item value={option} label={option} />
				{/each}
			</Select.Content>
		</Select.Root>
		<input type="hidden" name="baseCurrency" value={baseCurrency} />
		{#if errors.baseCurrency}
			<p class="text-destructive text-sm">{errors.baseCurrency}</p>
		{/if}
	</div>
</div>

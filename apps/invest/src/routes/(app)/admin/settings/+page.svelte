<script lang="ts">
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import { superForm } from 'sveltekit-superforms';

	import {
		AI_ANALYSIS_PROVIDER_LABELS,
		AI_ANALYSIS_PROVIDERS,
		type AiAnalysisProvider
	} from '#lib/ai-analysis.js';
	import {
		NUMBER_SETTING_KEYS,
		type UseDefaultField,
		useDefaultField
	} from '#lib/app-setting-keys.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import SettingsSection from '#lib/components/SettingsSection.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { DAILY_UPDATE_HOURS, formatHour } from '#lib/daily-update-time.js';
	import {
		MARKET_DATA_PROVIDER_NAMES,
		PROVIDER_LABELS,
		type ProviderName
	} from '#lib/market-data-providers.js';
	import { overCapWarning } from '#lib/tracked-cap-warning.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form, {
		resetForm: false
	});

	const providerList = (names: readonly ProviderName[]) =>
		names.map((name) => PROVIDER_LABELS[name]).join(', ');

	let disabledProviders = $derived(
		MARKET_DATA_PROVIDER_NAMES.filter((name) => !$form.marketDataProviders.includes(name))
	);

	function moveProvider(index: number, by: -1 | 1) {
		const next = [...$form.marketDataProviders];
		[next[index], next[index + by]] = [next[index + by], next[index]];
		$form.marketDataProviders = next;
	}

	function disableProvider(name: ProviderName) {
		$form.marketDataProviders = $form.marketDataProviders.filter((n) => n !== name);
	}

	function enableProvider(name: ProviderName) {
		$form.marketDataProviders = [...$form.marketDataProviders, name];
	}

	// The cap the save would put in effect, to warn before lowering it below the tracked count.
	let capAfterSave = $derived(
		$form.maxTrackedSecuritiesUseDefault
			? data.defaults.maxTrackedSecurities
			: ($form.maxTrackedSecurities ?? data.defaults.maxTrackedSecurities)
	);

	// The hour shown: the default while "Use default" is on, else the one picked.
	let hourShown = $derived(
		$form.dailyUpdateHourUseDefault
			? data.defaults.dailyUpdateHour
			: ($form.dailyUpdateHour ?? data.defaults.dailyUpdateHour)
	);

	let aiProviderShown = $derived(
		$form.aiAnalysisProviderUseDefault
			? data.defaults.aiAnalysisProvider
			: ($form.aiAnalysisProvider ?? data.defaults.aiAnalysisProvider)
	);

	const savedAt = $derived(
		data.updatedAt
			? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
					data.updatedAt
				)
			: null
	);
</script>

<div class="mt-6 flex max-w-2xl flex-col gap-6">
	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{/if}
	<p class="text-muted-foreground text-sm">
		App settings apply to every user and take effect without a restart. A setting on "Use default"
		follows its environment variable (the Daily update time's default is 8 pm).
		{#if savedAt}
			Last saved {savedAt}{data.updatedBy ? ` by ${data.updatedBy}` : ''}.
		{/if}
	</p>

	<form method="POST" action="?/save" use:enhance class="flex flex-col gap-6">
		<SettingsSection
			id="providers-heading"
			title="Market data providers"
			description="Tried in this order. Splits and Backfills ask only the first."
		>
			{@render useDefaultBox(
				'marketDataProvidersUseDefault',
				`default: ${providerList(data.defaults.marketDataProviders)} from env`
			)}

			{#if !$form.marketDataProvidersUseDefault}
				{#each $form.marketDataProviders as name (name)}
					<input type="hidden" name="marketDataProviders" value={name} />
				{/each}
				<ol class="flex flex-col gap-2" aria-label="Enabled providers, in order">
					{#each $form.marketDataProviders as name, i (name)}
						<li class="bg-muted/40 flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm">
							<span class="text-muted-foreground w-5 tabular-nums">{i + 1}.</span>
							<span class="flex-1">{PROVIDER_LABELS[name]}</span>
							<Button
								variant="ghost"
								size="icon"
								disabled={i === 0}
								onclick={() => moveProvider(i, -1)}
								aria-label="Move {PROVIDER_LABELS[name]} up"
							>
								<ArrowUpIcon aria-hidden="true" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								disabled={i === $form.marketDataProviders.length - 1}
								onclick={() => moveProvider(i, 1)}
								aria-label="Move {PROVIDER_LABELS[name]} down"
							>
								<ArrowDownIcon aria-hidden="true" />
							</Button>
							<Button variant="outline" size="sm" onclick={() => disableProvider(name)}>
								Disable
							</Button>
						</li>
					{:else}
						<li class="text-muted-foreground text-sm">No provider enabled.</li>
					{/each}
				</ol>
				{#if disabledProviders.length > 0}
					<ul class="flex flex-col gap-2" aria-label="Disabled providers">
						{#each disabledProviders as name (name)}
							{const hasKey = $derived(data.apiKeys[name])}
							<li
								class={[
									'flex items-center gap-2 rounded-[10px] border border-dashed px-3 py-2 text-sm',
									!hasKey && 'text-muted-foreground'
								]}
							>
								<span class="flex-1">
									{PROVIDER_LABELS[name]}
									{#if !hasKey}<span class="text-xs">· no API key</span>{/if}
								</span>
								<Button
									variant="outline"
									size="sm"
									disabled={!hasKey}
									onclick={() => enableProvider(name)}
								>
									Enable
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
			{#if $errors.marketDataProviders?._errors}
				<p class="text-destructive text-sm">{$errors.marketDataProviders._errors.join(' ')}</p>
			{/if}
		</SettingsSection>

		<SettingsSection
			id="limits-heading"
			title="Daily call limits"
			description="Calls the app allows itself per provider each UTC day, search and Daily update together."
		>
			{@render numberField('eodhdDailyCallLimit', 'EODHD', data.defaults.eodhdDailyCallLimit)}
			{@render numberField(
				'alphaVantageDailyCallLimit',
				'Alpha Vantage',
				data.defaults.alphaVantageDailyCallLimit
			)}
		</SettingsSection>

		<SettingsSection
			id="cap-heading"
			title="Tracked securities cap"
			description="Most securities held, watched or alerted on at once, so the Daily update fits in the daily call limits."
		>
			{@render numberField('maxTrackedSecurities', 'Cap', data.defaults.maxTrackedSecurities)}
			{#if data.trackedCount !== null && data.trackedCount > capAfterSave}
				<FormMessage type="warning" text={overCapWarning(data.trackedCount, capAfterSave)} />
			{/if}
		</SettingsSection>

		<SettingsSection
			id="daily-update-heading"
			title="Daily update time"
			description="When the Daily update runs each evening, in the app's time zone. 6 pm at the earliest, so the day's closes are posted."
		>
			<div class="flex flex-col gap-2">
				<Label for="dailyUpdateHour-input">Time</Label>
				<Select.Root
					type="single"
					disabled={$form.dailyUpdateHourUseDefault}
					value={String(hourShown)}
					onValueChange={(value) => ($form.dailyUpdateHour = Number(value))}
				>
					<Select.Trigger
						id="dailyUpdateHour-input"
						class="max-w-40"
						aria-invalid={$errors.dailyUpdateHour ? 'true' : undefined}
					>
						{formatHour(hourShown)}
					</Select.Trigger>
					<Select.Content>
						{#each DAILY_UPDATE_HOURS as hour (hour)}
							<Select.Item value={String(hour)} label={formatHour(hour)} />
						{/each}
					</Select.Content>
				</Select.Root>
				{#if !$form.dailyUpdateHourUseDefault}
					<input type="hidden" name="dailyUpdateHour" value={hourShown} />
				{/if}
				{@render useDefaultBox(
					'dailyUpdateHourUseDefault',
					`default: ${formatHour(data.defaults.dailyUpdateHour)}`
				)}
				{#if data.dailyUpdateRanToday}
					<p class="text-muted-foreground text-sm">
						Today's Daily update has already run, so a new time takes effect tomorrow.
					</p>
				{/if}
				{#if $errors.dailyUpdateHour}
					<p class="text-destructive text-sm">{$errors.dailyUpdateHour}</p>
				{/if}
			</div>
		</SettingsSection>

		<SettingsSection
			id="ai-analysis-heading"
			title="AI analysis"
			description="Who answers when you press Analyze on the Watchlist tab. Claude is paid and needs an API key; each run sends Anthropic the Watchlist entry and its note, the CAD value of every Holding, the quantity and average cost of that Security's own, and total Cash. Off hides AI analysis and keeps the saved ones."
		>
			<div class="flex flex-col gap-2">
				<Label for="aiAnalysisProvider-input">AI analysis provider</Label>
				<Select.Root
					type="single"
					disabled={$form.aiAnalysisProviderUseDefault}
					value={aiProviderShown}
					onValueChange={(value) => ($form.aiAnalysisProvider = value as AiAnalysisProvider)}
				>
					<Select.Trigger
						id="aiAnalysisProvider-input"
						class="max-w-60"
						aria-invalid={$errors.aiAnalysisProvider ? 'true' : undefined}
					>
						{AI_ANALYSIS_PROVIDER_LABELS[aiProviderShown]}
					</Select.Trigger>
					<Select.Content>
						{#each AI_ANALYSIS_PROVIDERS as provider (provider)}
							<Select.Item value={provider} label={AI_ANALYSIS_PROVIDER_LABELS[provider]} />
						{/each}
					</Select.Content>
				</Select.Root>
				{#if !$form.aiAnalysisProviderUseDefault}
					<input type="hidden" name="aiAnalysisProvider" value={aiProviderShown} />
				{/if}
				{@render useDefaultBox(
					'aiAnalysisProviderUseDefault',
					`default: ${AI_ANALYSIS_PROVIDER_LABELS[data.defaults.aiAnalysisProvider]} from env`
				)}
				{#if $errors.aiAnalysisProvider}
					<p class="text-destructive text-sm">{$errors.aiAnalysisProvider}</p>
				{/if}
			</div>
		</SettingsSection>

		{#if $message}
			<FormMessage type={$message.type} text={$message.text} />
		{/if}

		<div>
			<!-- After a failed load every box shows "Use default": saving would erase what is saved. -->
			<Button type="submit" disabled={$submitting || Boolean(data.loadError)}>
				{$submitting ? 'Saving...' : 'Save settings'}
			</Button>
		</div>
	</form>
</div>

{#snippet useDefaultBox(field: UseDefaultField | 'marketDataProvidersUseDefault', hint: string)}
	<div class="flex items-center gap-2">
		<Checkbox id={field} bind:checked={$form[field]} />
		<Label for={field} class="font-normal">
			Use default <span class="text-muted-foreground">({hint})</span>
		</Label>
		<input type="hidden" name={field} value={$form[field] ? 'true' : 'false'} />
	</div>
{/snippet}

{#snippet numberField(field: (typeof NUMBER_SETTING_KEYS)[number], label: string, fallback: number)}
	{const useDefault = $derived(useDefaultField(field))}
	<div class="flex flex-col gap-2">
		<Label for="{field}-input">{label}</Label>
		<Input
			id="{field}-input"
			name={field}
			type="number"
			min="1"
			step="1"
			class="max-w-40"
			disabled={$form[useDefault]}
			value={$form[useDefault] ? fallback : $form[field]}
			oninput={(e) => {
				const raw = e.currentTarget.value;
				$form[field] = raw === '' ? undefined : Number(raw);
			}}
			aria-invalid={$errors[field] ? 'true' : undefined}
		/>
		{@render useDefaultBox(useDefault, `default: ${fallback} from env`)}
		{#if $errors[field]}
			<p class="text-destructive text-sm">{$errors[field]}</p>
		{/if}
	</div>
{/snippet}

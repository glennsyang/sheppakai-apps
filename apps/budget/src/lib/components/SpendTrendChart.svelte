<script lang="ts">
	import BudgetVsSpentChart from '#lib/components/BudgetVsSpentChart.svelte';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import type { ChartData } from '#lib/types.js';
	import { getCurrentAppMonthKey } from '#lib/utils/budgetVsSpent.js';

	interface Props {
		categoryName: string;
		chartData: ChartData[];
	}

	type TimeRange = '3m' | '6m' | '12m';

	let { categoryName, chartData }: Props = $props();
	let timeRange = $state<TimeRange>('6m');

	function getMonthsToShow(range: TimeRange) {
		if (range === '3m') return 3;
		if (range === '12m') return 12;
		return 6;
	}

	function getRangeLabel(range: TimeRange) {
		if (range === '3m') return 'Last 3 months';
		if (range === '12m') return 'Last 12 months';
		return 'Last 6 months';
	}

	const selectedRangeLabel = $derived(getRangeLabel(timeRange));
	const filteredChartData = $derived(chartData.slice(-getMonthsToShow(timeRange)));
</script>

<BudgetVsSpentChart
	title="{categoryName} over time"
	description="Spent against budgeted, {selectedRangeLabel.toLowerCase()}"
	chartData={filteredChartData}
	currentMonthKey={getCurrentAppMonthKey()}
	compareTo="latestBudget"
	averageLabel={selectedRangeLabel}
>
	{#snippet actions()}
		<Tabs.Root bind:value={() => timeRange, (v) => (timeRange = v as TimeRange)}>
			<Tabs.List class="h-9" aria-label="Chart range">
				<Tabs.Trigger value="3m" class="px-3">3 mo</Tabs.Trigger>
				<Tabs.Trigger value="6m" class="px-3">6 mo</Tabs.Trigger>
				<Tabs.Trigger value="12m" class="px-3">12 mo</Tabs.Trigger>
			</Tabs.List>
		</Tabs.Root>
	{/snippet}
</BudgetVsSpentChart>

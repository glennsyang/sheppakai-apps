<script lang="ts" generics="TData extends RowData & { id: string }">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import {
		createTable,
		FlexRender,
		type ColumnDef,
		type ColumnVisibilityState,
		type Row,
		type RowData,
		type SortingState
	} from '@tanstack/svelte-table';

	import Button from '../ui/Button.svelte';
	import ColumnsMenu from '../ui/ColumnsMenu.svelte';
	import SearchInput from '../ui/SearchInput.svelte';
	import Select from '../ui/Select.svelte';
	import { features, type Features } from './features';

	interface Props {
		columns: ColumnDef<Features, TData>[];
		data: TData[];
		defaultPageSize: number;
		defaultSorting?: SortingState;
		/** Shows the search field and the Columns menu. */
		searchable?: boolean;
		searchPlaceholder: string;
		emptyMessage: string;
	}

	let {
		columns,
		data,
		defaultPageSize,
		defaultSorting = [],
		searchable = true,
		searchPlaceholder,
		emptyMessage
	}: Props = $props();

	// svelte-ignore state_referenced_locally
	let pageSize = $state(defaultPageSize);
	let requestedPage = $state(0);
	// svelte-ignore state_referenced_locally
	let sorting = $state<SortingState>(defaultSorting);
	let globalFilter = $state('');
	let columnVisibility = $state<ColumnVisibilityState>({});

	const table = createTable({
		features,
		get data() {
			return data;
		},
		get columns() {
			return columns;
		},
		// Rows are keyed by this, so removing one can't hand its open dialog to the next.
		getRowId: (row) => row.id,
		onSortingChange: (updater) => {
			sorting = typeof updater === 'function' ? updater(sorting) : updater;
		},
		onGlobalFilterChange: (updater) => {
			globalFilter = typeof updater === 'function' ? updater(globalFilter) : updater;
			requestedPage = 0;
		},
		onColumnVisibilityChange: (updater) => {
			columnVisibility = typeof updater === 'function' ? updater(columnVisibility) : updater;
		},
		state: {
			get sorting() {
				return sorting;
			},
			get globalFilter() {
				return globalFilter;
			},
			get columnVisibility() {
				return columnVisibility;
			}
		},
		globalFilterFn: 'includesString'
	});

	const PAGE_SIZES = [10, 20, 50, 100];

	// Paged here, not by the table: its page index either resets whenever `data` is read again or stays
	// past the end after the last page's only row is removed.
	const matchingRows = $derived(table.getRowModel().rows);
	const totalRows = $derived(matchingRows.length);
	const lastPage = $derived(Math.max(0, Math.ceil(totalRows / pageSize) - 1));
	const pageIndex = $derived(Math.min(requestedPage, lastPage));
	const firstRow = $derived(pageIndex * pageSize);
	const rows = $derived(matchingRows.slice(firstRow, firstRow + pageSize));

	const menuColumns = $derived(
		table
			.getAllColumns()
			.filter((column) => column.columnDef.meta?.mobile !== 'actions')
			.map((column) => ({
				id: column.id,
				label: column.columnDef.meta?.label ?? column.id,
				visible: column.getIsVisible()
			}))
	);

	function cellsFor(
		row: Row<Features, TData>,
		role: 'title' | 'detail' | 'value' | 'subvalue' | 'actions'
	) {
		return row.getAllCells().filter((cell) => cell.column.columnDef.meta?.mobile === role);
	}
</script>

{#snippet emptyState()}
	<div class="text-muted-foreground px-4 py-12 text-center text-sm">
		{#if globalFilter}
			No matches for “<span class="text-foreground font-medium">{globalFilter}</span>”.
		{:else}
			{emptyMessage}
		{/if}
	</div>
{/snippet}

<div class="bg-card text-card-foreground border-border overflow-hidden rounded-xl border">
	<!-- Kept while a filter is set, or removing a row could hide the field that clears it. -->
	{#if searchable || globalFilter}
		<div class="border-border flex items-center gap-2 border-b px-3 py-2.5 sm:px-4">
			<div class="min-w-0 flex-1">
				<SearchInput
					placeholder={searchPlaceholder}
					value={globalFilter}
					onsearch={(value) => table.setGlobalFilter(value)}
				/>
			</div>
			<ColumnsMenu
				columns={menuColumns}
				ontoggle={(id, visible) => table.getColumn(id)?.toggleVisibility(visible)}
			/>
		</div>
	{/if}

	<div class="md:hidden">
		{#if rows.length === 0}
			{@render emptyState()}
		{:else}
			<ul class="divide-border divide-y">
				{#each rows as row (row.id)}
					<li class="flex min-h-14 items-center gap-3 px-4 py-2.5">
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-medium">
								{#each cellsFor(row, 'title') as cell (cell.id)}<FlexRender {cell} />{/each}
							</div>
							<div
								class="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-1.5 text-xs [&>span:not(:first-child)]:before:me-1.5 [&>span:not(:first-child)]:before:content-['·']"
							>
								{#each cellsFor(row, 'detail') as cell (cell.id)}
									<span class="flex min-w-0 items-center first:shrink-0 last:flex-1">
										<FlexRender {cell} />
									</span>
								{/each}
							</div>
						</div>
						<div class="shrink-0 text-right text-sm">
							{#each cellsFor(row, 'value') as cell (cell.id)}<FlexRender {cell} />{/each}
							{#each cellsFor(row, 'subvalue') as cell (cell.id)}
								<div class="text-muted-foreground mt-0.5 text-xs"><FlexRender {cell} /></div>
							{/each}
						</div>
						{#each cellsFor(row, 'actions') as cell (cell.id)}
							<div class="-me-2 shrink-0"><FlexRender {cell} /></div>
						{/each}
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="hidden overflow-x-auto md:block">
		<table class="w-full caption-bottom text-sm">
			<thead class="border-border border-b">
				{#each table.getHeaderGroups() as headerGroup (headerGroup.id)}
					<tr>
						{#each headerGroup.headers as header (header.id)}
							{const meta = $derived(header.column.columnDef.meta)}
							<th
								class={[
									'text-muted-foreground h-10 px-3 text-xs font-medium whitespace-nowrap first:ps-4 last:pe-4 lg:first:ps-5 lg:last:pe-5',
									meta?.align === 'end' ? 'text-right' : 'text-left',
									meta?.width
								]}
							>
								<FlexRender {header} />
							</th>
						{/each}
					</tr>
				{/each}
			</thead>
			<tbody class="divide-border divide-y">
				{#each rows as row (row.id)}
					<tr class="hover:bg-muted/60 transition-colors">
						{#each row.getVisibleCells() as cell (cell.id)}
							<td
								class={[
									'h-12 max-w-60 truncate px-3 py-2 align-middle first:ps-4 last:pe-4 lg:first:ps-5 lg:last:pe-5',
									cell.column.columnDef.meta?.align === 'end' && 'text-right'
								]}
							>
								<FlexRender {cell} />
							</td>
						{/each}
					</tr>
				{:else}
					<tr>
						<td colspan={columns.length}>{@render emptyState()}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	{#if totalRows > PAGE_SIZES[0]}
		<div
			class="text-muted-foreground border-border flex items-center justify-between gap-3 border-t px-3 py-2 text-xs sm:px-4"
		>
			<span class="tabular-nums">{firstRow + 1}–{firstRow + rows.length} of {totalRows}</span>
			<div class="flex items-center gap-1">
				<div class="me-2 hidden items-center gap-2 md:flex">
					<span>Rows</span>
					<Select
						options={PAGE_SIZES.map((size) => ({ value: `${size}`, label: `${size}` }))}
						value={`${pageSize}`}
						onchange={(value) => {
							const size = Number(value);
							requestedPage = Math.floor(firstRow / size);
							pageSize = size;
						}}
						aria-label="Rows per page"
						side="top"
						class="h-8 w-18 md:h-8"
					/>
				</div>
				<Button
					size="icon"
					aria-label="Previous page"
					onclick={() => (requestedPage = pageIndex - 1)}
					disabled={pageIndex === 0}
				>
					<ChevronLeftIcon />
				</Button>
				<Button
					size="icon"
					aria-label="Next page"
					onclick={() => (requestedPage = pageIndex + 1)}
					disabled={pageIndex === lastPage}
				>
					<ChevronRightIcon />
				</Button>
			</div>
		</div>
	{/if}
</div>

import {
	columnFilteringFeature,
	columnVisibilityFeature,
	createFilteredRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	filterFn_includesString,
	globalFilteringFeature,
	metaHelper,
	rowPaginationFeature,
	rowSortingFeature,
	sortFn_datetime,
	sortFn_text,
	tableFeatures
} from '@tanstack/svelte-table';

interface AdminColumnMeta {
	/** Name in the Columns menu, where a rendered header can't be shown. */
	label: string;
	/**
	 * Where the column lands in the phone list (below `md`): `title` is the row's name, `detail`
	 * cells join into the muted line under it, `value` and then `actions` sit on the right. Others
	 * stay off the phone. An `actions` column is also left out of the Columns menu.
	 */
	mobile?: 'title' | 'detail' | 'value' | 'actions';
	align?: 'end';
	/** Width class for the desktop column, e.g. `w-20`. */
	width?: string;
}

export const features = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	filteredRowModel: createFilteredRowModel(),
	filterFns: { includesString: filterFn_includesString },
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	sortFns: { datetime: sortFn_datetime, text: sortFn_text },
	rowPaginationFeature,
	paginatedRowModel: createPaginatedRowModel(),
	columnVisibilityFeature,
	// Typed here, not by augmenting the library's `ColumnMeta`: the apps already do that for their own
	// tables, and the two would merge.
	columnMeta: metaHelper<AdminColumnMeta>()
});

export type Features = typeof features;

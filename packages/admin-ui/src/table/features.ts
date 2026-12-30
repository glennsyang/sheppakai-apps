import {
	columnFilteringFeature,
	columnVisibilityFeature,
	createFilteredRowModel,
	createSortedRowModel,
	filterFn_includesString,
	globalFilteringFeature,
	metaHelper,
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
	 * cells join into the muted line under it, `value` sits on the right with `subvalue` under it, and
	 * `actions` come last. Others stay off the phone. An `actions` column is also left out of the
	 * Columns menu.
	 */
	mobile?: 'title' | 'detail' | 'value' | 'subvalue' | 'actions';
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
	columnVisibilityFeature,
	// Typed here, not by augmenting the library's `ColumnMeta`: the apps already do that for their own
	// tables, and the two would merge.
	columnMeta: metaHelper<AdminColumnMeta>()
});

export type Features = typeof features;

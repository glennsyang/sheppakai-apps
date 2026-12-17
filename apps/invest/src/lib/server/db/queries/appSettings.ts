import { eq, getTableColumns } from 'drizzle-orm';

import type { AppSettingKey } from '../../../app-setting-keys';
import { getDb } from '../index';
import { appSettings, user } from '../schema';

/** The App settings row's id: there is only ever one. */
const ROW_ID = 1;

/** The saved App settings, each null for "use the env value". */
export type SavedAppSettings = Pick<typeof appSettings.$inferSelect, AppSettingKey>;

// The App settings' own columns: every column but the row's id and its save stamp.
const {
	id: _id,
	updatedAt: _updatedAt,
	updatedBy: _updatedBy,
	...settingColumns
} = getTableColumns(appSettings);

export const appSettingsQueries = {
	/** The saved row, with the name of the admin who last saved it; `undefined` before any save. */
	get: () =>
		getDb()
			.select({
				settings: settingColumns,
				updatedAt: appSettings.updatedAt,
				updatedBy: user.name
			})
			.from(appSettings)
			.leftJoin(user, eq(user.id, appSettings.updatedBy))
			.where(eq(appSettings.id, ROW_ID))
			.get(),

	/** Saves every value (null included), stamped with who saved them and when. */
	save: (values: SavedAppSettings, userId: string, now: Date) => {
		const row = { ...values, updatedAt: now, updatedBy: userId };
		getDb()
			.insert(appSettings)
			.values({ id: ROW_ID, ...row })
			.onConflictDoUpdate({ target: appSettings.id, set: row })
			.run();
	}
};

import { eq, getTableColumns } from 'drizzle-orm';

import type { AppSettingKey } from '../../../app-setting-keys';
import { getDb } from '../index';
import { appSettings, user } from '../schema';

const ROW_ID = 1;

export type SavedAppSettings = Pick<typeof appSettings.$inferSelect, AppSettingKey>;

const {
	id: _id,
	updatedAt: _updatedAt,
	updatedBy: _updatedBy,
	...settingColumns
} = getTableColumns(appSettings);

export const appSettingsQueries = {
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

	save: (values: SavedAppSettings, userId: string, now: Date) => {
		const row = { ...values, updatedAt: now, updatedBy: userId };
		getDb()
			.insert(appSettings)
			.values({ id: ROW_ID, ...row })
			.onConflictDoUpdate({ target: appSettings.id, set: row })
			.run();
	}
};

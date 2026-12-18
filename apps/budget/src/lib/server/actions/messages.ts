/** The success and error texts the CRUD actions put in their superforms `message()`. */

export interface CrudMessages {
	createSuccess?: string;
	createError?: string;
	updateSuccess?: string;
	updateError?: string;
	deleteSuccess?: string;
	deleteError?: string;
}

/** Overridable per entity through `CrudConfig.messages`. */
const DEFAULT_CRUD_MESSAGES = {
	createSuccess: (entityName: string) => `${entityName} created successfully`,
	createError: (entityName: string) =>
		`Failed to create ${entityName.toLowerCase()}. A database error occurred.`,
	updateSuccess: (entityName: string) => `${entityName} updated successfully`,
	updateError: (entityName: string) =>
		`Failed to update ${entityName.toLowerCase()}. A database error occurred.`,
	deleteSuccess: (entityName: string) => `${entityName} deleted successfully`,
	deleteError: (entityName: string) =>
		`Failed to delete ${entityName.toLowerCase()}. A database error occurred.`
};

/** The text for `operation`: the entity's custom message if set, else the default. */
export function getCrudMessage(
	operation:
		| 'createSuccess'
		| 'createError'
		| 'updateSuccess'
		| 'updateError'
		| 'deleteSuccess'
		| 'deleteError',
	entityName: string,
	customMessages?: CrudMessages
): string {
	if (customMessages?.[operation]) {
		return customMessages[operation];
	}
	return DEFAULT_CRUD_MESSAGES[operation](entityName);
}

/**
 * The warning for a Tracked securities cap below the tracked count (glossary **App settings**):
 * new ones are refused, nothing tracked is removed. Shown by Admin → Settings before and after a save.
 */
export function overCapWarning(tracked: number, cap: number): string {
	return (
		`${tracked} tracked now; new ones will be refused until you’re under ${cap}. ` +
		'Nothing tracked is removed.'
	);
}

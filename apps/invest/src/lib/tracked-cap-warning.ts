export function overCapWarning(tracked: number, cap: number): string {
	return (
		`${tracked} tracked now; new ones will be refused until you’re under ${cap}. ` +
		'Nothing tracked is removed.'
	);
}

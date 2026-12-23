export function accountHue(index: number): string {
	return `var(--chart-${(index % 8) + 1})`;
}

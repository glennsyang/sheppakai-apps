/**
 * The Account wheel: each Account takes one hue, by its place in the portfolio's account list,
 * and keeps it on its filter chip, Holdings rows and chart series. Eight hues, then they repeat.
 */
export function accountHue(index: number): string {
	return `var(--chart-${(index % 8) + 1})`;
}

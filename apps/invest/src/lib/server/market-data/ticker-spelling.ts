// Providers spell a share class with a hyphen (`BRK-B`) where the app keeps the dot (`BRK.B`, ADR
// 0002), so a Security found through any provider keeps one `{ticker, market}` identity.

/** Our ticker as providers spell it: `BRK.B` → `BRK-B`. */
export function providerTicker(ticker: string): string {
	return ticker.replaceAll('.', '-');
}

/** A provider's ticker back to ours, the inverse of `providerTicker`: `BRK-B` → `BRK.B`. */
export function ourTicker(code: string): string {
	return code.replaceAll('-', '.');
}

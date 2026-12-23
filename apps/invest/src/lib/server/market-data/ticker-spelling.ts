// Providers spell a share class with a hyphen (`BRK-B`); we keep the dot (`BRK.B`, ADR 0002).

export function providerTicker(ticker: string): string {
	return ticker.replaceAll('.', '-');
}

export function ourTicker(code: string): string {
	return code.replaceAll('-', '.');
}

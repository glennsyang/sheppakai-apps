import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
	// sveltekit-rate-limiter only exports under the `svelte` condition, which the apps' sveltekit()
	// plugin adds.
	ssr: { resolve: { conditions: ['svelte'] } },
	resolve: {
		alias: {
			'$app/server': fileURLToPath(new URL('./test/app-server-stub.ts', import.meta.url)),
			'$app/forms': fileURLToPath(new URL('./test/app-forms-stub.ts', import.meta.url))
		}
	},
	test: {
		// Inlined so vite, not Node, resolves them and the alias and condition above apply.
		server: { deps: { inline: ['sveltekit-superforms', 'sveltekit-rate-limiter'] } }
	}
});

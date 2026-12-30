import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [svelte()],
	resolve: {
		alias: {
			'$app/forms': fileURLToPath(new URL('./test/app-forms-stub.ts', import.meta.url)),
			'$app/navigation': fileURLToPath(new URL('./test/app-navigation-stub.ts', import.meta.url)),
			'$app/server': fileURLToPath(new URL('./test/app-server-stub.ts', import.meta.url)),
			'$app/state': fileURLToPath(new URL('./test/app-state-stub.ts', import.meta.url))
		}
	},
	test: {
		// Inlined so vite, not Node, resolves it and the aliases above apply.
		server: { deps: { inline: ['sveltekit-superforms'] } }
	}
});

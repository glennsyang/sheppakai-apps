import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [svelte()],
	resolve: {
		alias: {
			'$app/state': fileURLToPath(new URL('./test/app-state-stub.ts', import.meta.url))
		}
	}
});

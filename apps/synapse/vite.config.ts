import { sentrySvelteKit } from '@sentry/sveltekit/vite';
import { applyTestEnv } from '@sheppakai/shared/env';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// SvelteKit validates env at config time, and CI has no .env.
applyTestEnv();

export default defineConfig({
	plugins: [
		sentrySvelteKit({
			org: 'sheppakai',
			project: 'synapse',
			authToken: process.env.SENTRY_AUTH_TOKEN
		}),
		tailwindcss(),
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter(),
			// SvelteKit sets the Content-Security-Policy header itself; hooks.server.ts must not. See
			// docs/CSP.md.
			csp: {
				mode: 'nonce',
				directives: {
					'default-src': ['self'],
					// Superforms → arktype probes `new Function` once on first import. The block is expected
					// (arktype catches it); do NOT add 'unsafe-eval'.
					'script-src': ['self'],
					// chart-style.svelte injects <style> at runtime, where no nonce is available.
					'style-src-elem': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
					// Dynamic custom properties (bits-ui, chart colours) can't be hashed.
					'style-src-attr': ['unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self', 'https://fonts.gstatic.com'],
					'connect-src': [
						'self',
						'https://*.ingest.us.sentry.io',
						'https://*.ingest.sentry.io',
						'https://nominatim.openstreetmap.org',
						'https://api.open-meteo.com'
					],
					'manifest-src': ['self'],
					'worker-src': ['self'],
					'frame-ancestors': ['none'],
					'frame-src': ['none'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	],
	server: {
		watch: {
			ignored: ['**/data/**', '**/node_modules/**']
		}
	},
	test: {
		isolate: false,
		setupFiles: ['@sheppakai/shared/vitest-setup'],
		include: ['src/**/*.{test,spec}.{js,ts}'],
		coverage: {
			provider: 'v8',
			include: ['src/**/*.{ts,svelte.ts}'],
			exclude: [
				'src/**/*.test.ts',
				'src/**/*.d.ts',
				'src/routes/**',
				'src/lib/components/ui/**',
				'src/app.ts',
				'src/service-worker/**'
			],
			reporter: ['text', 'lcov', 'html', 'json-summary', 'json'],
			thresholds: {
				statements: 80,
				branches: 76,
				functions: 74,
				lines: 80
			}
		},
		reporters: process.env.GITHUB_ACTIONS ? ['default', 'github-actions'] : ['default']
	}
});

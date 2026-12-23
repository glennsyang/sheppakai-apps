import { sentrySvelteKit } from '@sentry/sveltekit/vite';
import { applyTestEnv } from '@sheppakai/shared/env';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// SvelteKit validates env at config time, and CI has no .env.
applyTestEnv({ ANTHROPIC_API_KEY: 'test_anthropic_key', GEMINI_API_KEY: 'test_gemini_key' });

export default defineConfig({
	plugins: [
		sentrySvelteKit({
			org: 'sheppakai',
			project: 'sheppakai-mealplanner',
			authToken: process.env.SENTRY_AUTH_TOKEN
		}),
		tailwindcss(),
		sveltekit({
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
					// Svelte injects inline <style> during SSR for scoped CSS.
					'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
					'img-src': ['self', 'data:'],
					'font-src': ['self', 'https://fonts.gstatic.com'],
					'connect-src': ['self', 'https://*.ingest.us.sentry.io', 'https://*.ingest.sentry.io'],
					'frame-ancestors': ['none'],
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
				statements: 79,
				branches: 76,
				functions: 70,
				lines: 80
			}
		},
		reporters: process.env.GITHUB_ACTIONS ? ['default', 'github-actions'] : ['default']
	}
});

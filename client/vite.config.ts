import react from '@vitejs/plugin-react';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { manifest } from './manifest.json';

// https://vite.dev/config/
export default defineConfig({
	// Without `autoUpdate`, an installed app would stay on its old version, with a login that no longer works.
	plugins: [
		react(),
		VitePWA({ registerType: 'autoUpdate', manifest: manifest as object }),
	],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
			'@shared': path.resolve(__dirname, '../shared'),
		},
	},
	test: { environment: 'jsdom', testTimeout: 15_000 },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
	plugins: [react()],
	test: { environment: 'jsdom' },
	server: mode === 'full' ? {
		host: '127.0.0.1',
		proxy: {
			// React y Laravel comparten el origen visible para conservar la sesión y el token CSRF.
			'/api': 'http://127.0.0.1:8000',
			'/sanctum/csrf-cookie': 'http://127.0.0.1:8000',
		},
	} : undefined,
}));

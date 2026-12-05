import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Alamat backend untuk proxy /api. Ubah satu baris ini kalau backend pindah port.
const proxyTarget = 'http://localhost:8080';

export default defineConfig({
		plugins: [
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) => filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},

				// adapter-node: production build menghasilkan Node server (folder build/).
				// Dipakai untuk deploy di Coolify/Docker. Lihat DEPLOY_COOLIFY.md.
				adapter: adapter()
			})
		],
		server: {
			proxy: {
				// Browser -> dev server (same-origin, bebas CORS) ->
				// dev server -> backend (server-to-server, bebas CORS).
				'^/api': {
					target: proxyTarget,
					changeOrigin: true
				}
			}
		},
		preview: {
			proxy: {
				'^/api': {
					target: proxyTarget,
					changeOrigin: true
				}
			}
		}
	});

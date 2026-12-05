import type { RequestHandler } from './$types'

/**
 * Endpoint kesehatan untuk Coolify/Docker healthcheck.
 * Sengaja tidak menyentuh API backend supaya status frontend independen.
 */
export const GET: RequestHandler = () => {
	return new Response('OK', {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'no-store'
		}
	})
}

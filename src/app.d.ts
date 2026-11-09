// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface GoogleCredentialResponse {
		credential?: string;
	}

	interface GoogleAccounts {
		id: {
			initialize: (config: {
				client_id: string;
				callback: (response: GoogleCredentialResponse) => void;
			}) => void;
			renderButton: (
				el: HTMLElement,
				opts: { theme: string; size: string; text: string; shape: string; width: number }
			) => void;
		};
	}

	interface Window {
		google?: { accounts: GoogleAccounts };
	}
}

export {};

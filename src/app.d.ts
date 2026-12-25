// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

declare global {
	namespace App {
		interface Locals {
			user?: import('$lib/auth/types').AuthUser | null;
			kindeSessionManager?: import('@kinde-oss/kinde-typescript-sdk').SessionManager;
		}
		// eslint-disable-next-line @typescript-eslint/no-empty-object-type
		interface PageData {}
		// eslint-disable-next-line @typescript-eslint/no-empty-object-type
		interface Error {}
		// eslint-disable-next-line @typescript-eslint/no-empty-object-type
		interface Platform {}
	}
	interface ImportMetaEnv {
		readonly BUILD_MODE: 'static' | 'server';
		readonly BUILD_BASE_PATH: string;
	}
	interface ImportMeta {
		readonly env: ImportMetaEnv;
	}
}

declare module '$env/static/public' {
	export const BUILD_MODE: 'static' | 'server';
	export const PUBLIC_CORS_PROXY_URL: string;
}

declare module '@sveltejs/svelte-virtual-list' {
	const VirtualList: any;
	export default VirtualList;
}

export {};

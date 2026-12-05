// Pull SvelteKit's generated ambient types into the flat tsconfig.json.
// tsconfig.json can't use "include"/"files" on Windows (rolldown breaks in dev),
// so this file is discovered by TypeScript's default include instead.
/// <reference path="../.svelte-kit/ambient.d.ts" />
/// <reference path="../.svelte-kit/env.d.ts" />
/// <reference path="../.svelte-kit/non-ambient.d.ts" />

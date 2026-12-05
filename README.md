# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@0.17.0 create --template minimal --types ts --add prettier tailwindcss="plugins:typography,forms" ai-tools="ide:opencode" sveltekit-adapter="adapter:auto" --install npm split-kita
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

## Deployment

Project ini memakai `@sveltejs/adapter-node` dan menyertakan `Dockerfile` untuk
deploy ke Coolify/Docker (Node server di port `3000`, healthcheck `/health`).

Panduan lengkap, env yang dibutuhkan, dan checklist: lihat
[`DEPLOY_COOLIFY.md`](./DEPLOY_COOLIFY.md).

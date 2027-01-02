import { defineConfig } from 'astro/config'
import tailwind from '@astrojs/tailwind'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import icon from 'astro-icon'
import gamesOffline from './scripts/games/offline.mjs'

export default defineConfig({
  site: 'https://sami.codes',
  integrations: [tailwind(), mdx(), sitemap(), icon(), gamesOffline()],
})

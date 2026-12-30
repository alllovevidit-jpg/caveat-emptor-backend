import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function seoPlugin(siteUrlRaw: string): Plugin {
  const siteUrl = siteUrlRaw.trim().replace(/\/+$/, '')
  return {
    name: 'caveat-emptor-seo',
    transformIndexHtml(html) {
      // __SITE_URL__ is replaced with the real origin (from SITE_URL, VITE_SITE_URL,
      // or Vercel's production URL), so renaming the Vercel project or domain needs no code change.
      return html.split('__SITE_URL__').join(siteUrl)
    },
    closeBundle() {
      if (!siteUrl) return
      const distDir = path.resolve(import.meta.dirname, 'dist')
      if (!fs.existsSync(distDir)) return
      const today = new Date().toISOString().slice(0, 10)
      fs.writeFileSync(
        path.join(distDir, 'robots.txt'),
        `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`,
      )
      fs.writeFileSync(
        path.join(distDir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${siteUrl}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
      )
    },
  }
}

function fontPreloadPlugin(): Plugin {
  return {
    name: 'caveat-emptor-font-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const asset = Object.values(ctx.bundle).find(
          (item) =>
            item.type === 'asset' &&
            item.fileName.includes('inter-latin-wght-normal') &&
            item.fileName.endsWith('.woff2'),
        )
        if (!asset) return html
        const tag = `    <link rel="preload" as="font" type="font/woff2" href="/${asset.fileName}" crossorigin />\n`
        if (html.includes('<script type="module"')) {
          return html.replace('<script type="module"', `${tag}    <script type="module"`)
        }
        return html.replace('</head>', `${tag}  </head>`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const vercelProdUrl = env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || ''
  const vercelUrl = env.VERCEL_URL || process.env.VERCEL_URL || ''
  const siteUrl =
    env.SITE_URL ||
    process.env.SITE_URL ||
    env.VITE_SITE_URL ||
    process.env.VITE_SITE_URL ||
    (vercelProdUrl ? `https://${vercelProdUrl}` : vercelUrl ? `https://${vercelUrl}` : 'https://caveat-emptor-nse.vercel.app')
  return {
    plugins: [react(), fontPreloadPlugin(), seoPlugin(siteUrl)],
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/lightweight-charts')) return 'vendor-charts'
            if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'vendor-recharts'
            if (id.includes('node_modules/@supabase/')) return 'vendor-supabase'
            if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) return 'vendor-motion'
          },
        },
      },
    },
  }
})

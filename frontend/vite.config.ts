import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function seoPlugin(siteUrlRaw: string): Plugin {
  const siteUrl = siteUrlRaw.trim().replace(/\/+$/, '')
  return {
    name: 'signaldesk-seo',
    transformIndexHtml(html) {
      if (!siteUrl) return html
      const canonicalTag = `    <link rel="canonical" href="${siteUrl}/" />\n    <meta property="og:url" content="${siteUrl}/" />\n`
      return html.replace('</head>', `${canonicalTag}  </head>`)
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

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const vercelProdUrl = env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || ''
  const vercelUrl = env.VERCEL_URL || process.env.VERCEL_URL || ''
  const siteUrl =
    env.VITE_SITE_URL ||
    process.env.VITE_SITE_URL ||
    (vercelProdUrl ? `https://${vercelProdUrl}` : vercelUrl ? `https://${vercelUrl}` : '')
  return {
    plugins: [react(), seoPlugin(siteUrl)],
  }
})

// Checks the website in site/ before it is published (pages.yml): node scripts/check-site.mjs
// Broken links, anchors and images, missing search tags, pages left out of the sitemap, and a
// header or footer that differs between pages (they are repeated in every file).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'site')
const BASE = 'https://open-pdf-editor.modakoda.com'
const problems = []
const sitemap = readFileSync(join(SITE, 'sitemap.xml'), 'utf8')
const text = (html) => html.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'")

const pages = new Map(
  readdirSync(SITE, { recursive: true })
    .filter((f) => f.endsWith('.html'))
    .map((f) => ['/' + f.replaceAll('\\', '/').replace(/index\.html$/, ''), readFileSync(join(SITE, f), 'utf8')])
)
const ids = new Map([...pages].map(([path, html]) => [path, [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])]))
const shared = (html, tag) => html.match(new RegExp(`<${tag}[ >].*?</${tag}>`, 's'))?.[0].replace('class="brand" href="#top"', 'class="brand" href="/"')
const titles = new Map()

for (const [path, html] of pages) {
  const fail = (message) => problems.push(`${path}  ${message}`)
  const meta = (pattern) => text(html.match(pattern)?.[1] ?? '')

  if ((html.match(/<h1[ >]/g) ?? []).length !== 1) fail('needs exactly one <h1>')
  for (const tag of ['header', 'footer']) if (shared(html, tag) !== shared(pages.get('/'), tag)) fail(`<${tag}> differs from the home page`)
  for (const id of ids.get(path)) if (ids.get(path).filter((x) => x === id).length > 1) fail(`id "${id}" is used twice`)
  for (const [img] of html.matchAll(/<img\s[^>]*>/gs)) if (!/\salt[ =>]/.test(img)) fail(`image without alt: ${img.slice(0, 80)}`)
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
    try { JSON.parse(json) } catch (err) { fail(`structured data: ${err.message}`) }
  }

  if (path !== '/404.html') {
    const title = meta(/<title>(.*?)<\/title>/)
    const description = meta(/<meta name="description" content="(.*?)">/)
    if (title.length < 30 || title.length > 63) fail(`title has ${title.length} characters (30-63 fit in search results)`)
    if (description.length < 110 || description.length > 160) fail(`description has ${description.length} characters (110-160 fit)`)
    if (titles.has(title)) fail(`same title as ${titles.get(title)}`)
    titles.set(title, path)
    if (!html.includes(`<link rel="canonical" href="${BASE}${path}">`)) fail('canonical link is missing or wrong')
    if (!sitemap.includes(`<loc>${BASE}${path}</loc>`)) fail('not in sitemap.xml')
    if (!existsSync(join(SITE, meta(/<meta property="og:image" content="(.*?)">/).replace(BASE, '') || 'none'))) fail('og:image file is missing (scripts/site-share-images.ts)')
  }

  const links = [...html.matchAll(/\s(?:href|src|data-full)="([^"]+)"/g)].map((m) => m[1])
  for (const [, set] of html.matchAll(/srcset="([^"]+)"/g)) links.push(...set.split(',').map((s) => s.trim().split(' ')[0]))
  for (const link of new Set(links)) {
    if (/^(https?:|mailto:)/.test(link)) continue
    const [file, anchor] = link.split('#')
    const target = file ? new URL(file, BASE + path).pathname : path
    if (pages.has(target)) {
      if (anchor && !ids.get(target).includes(anchor)) fail(`no such anchor: ${link}`)
    } else if (!statSync(join(SITE, target), { throwIfNoEntry: false })?.isFile()) fail(`no such file: ${link}`)
  }
}
for (const [, url] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) if (!pages.has(url.replace(BASE, ''))) problems.push(`sitemap.xml  lists a missing page: ${url}`)

console.log(problems.length ? problems.join('\n') : `${pages.size} pages, no problems`)
process.exitCode = problems.length ? 1 : 0

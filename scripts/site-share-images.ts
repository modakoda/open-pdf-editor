// Makes the link preview image of every website page (site/og/<page>.jpg, site/og.jpg for the home page) from its <h1> and first
// screenshot. Run after adding a page or changing a heading: node scripts/site-share-images.ts
import { chromium } from '@playwright/test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site')
const url = (path: string) => pathToFileURL(join(SITE, path)).href

const html = (title: string, screenshot: string) => `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Geist; src: url(${url('fonts/geist-latin.woff2')}); font-weight: 400 800; }
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: #faf8f5; color: #14161c; font-family: Geist; }
  .text { position: absolute; left: 64px; top: 0; bottom: 0; width: 500px; display: flex; flex-direction: column; justify-content: center; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 27px; font-weight: 600; letter-spacing: -.025em; }
  .title { margin: 30px 0 28px; font-size: ${title.length > 48 ? 50 : 58}px; line-height: 1.06; font-weight: 700; letter-spacing: -.04em; text-wrap: balance; }
  .note { font-size: 24px; line-height: 1.4; color: #626874; }
  .shot { position: absolute; left: 616px; top: 72px; width: 1000px; border-radius: 16px; border: 1px solid #d6d0c6; box-shadow: 0 24px 70px -12px rgba(60, 20, 20, .35); }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; background: linear-gradient(90deg, #ff6a55, #d3263a); }
</style>
<div class="text"><div class="brand"><img src="${url('icon.svg')}" width="46" height="46">Open PDF Editor</div>
<div class="title">${title}</div><div class="note">Free, open source and offline.<br>Windows, macOS and Linux.</div></div>
<img class="shot" src="${url(screenshot)}"><div class="bar"></div>`

const dir = mkdtempSync(join(tmpdir(), 'ope-share-'))
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  mkdirSync(join(SITE, 'og'), { recursive: true })
  const pages = readdirSync(SITE, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('index.html'))
  for (const file of pages) {
    const source = readFileSync(join(SITE, file), 'utf8')
    const title = source.match(/<h1[^>]*>(.*?)<\/h1>/s)![1].replace(/<[^>]+>/g, '')
    const screenshot = source.match(/<img src="\/?(screenshots\/[^"]+)"/)![1]
    const image = dirname(file) === '.' ? 'og.jpg' : `og/${dirname(file)}.jpg`
    writeFileSync(join(dir, 'share.html'), html(title, screenshot))
    await page.goto(pathToFileURL(join(dir, 'share.html')).href)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(SITE, image), type: 'jpeg', quality: 82 })
    console.log(`wrote site/${image}  ${title}`)
  }
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}

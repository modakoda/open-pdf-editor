// Shared by every page: theme toggle, nav border, reveal on scroll and download links.
(() => {
  const REPO = 'modakoda/open-pdf-editor'
  const root = document.documentElement

  // ---- Visitor and download counts: Umami, without cookies; skipped on localhost ----
  const umami = document.createElement('script')
  umami.src = 'https://cloud.umami.is/script.js'
  umami.dataset.websiteId = 'c1d20453-53ee-4548-ae4b-1c63867d5012'
  umami.dataset.domains = 'open-pdf-editor.modakoda.com'
  document.head.append(umami)
  document.addEventListener('click', (e) => {
    const url = e.target.closest('a')?.href ?? ''
    if (url.includes('/releases/download/')) window.umami?.track('download', { file: url.split('/').pop() })
  })

  // ---- Theme toggle (explicit light/dark overrides the system setting) ----
  const systemDark = matchMedia('(prefers-color-scheme: dark)')
  const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches
  // The home page's hero <source> follows the system by itself; an explicit theme forces it on or off.
  const heroDark = document.querySelector('[data-hero-dark]')
  const syncHero = () => { if (heroDark) heroDark.media = root.dataset.theme ? (root.dataset.theme === 'dark' ? 'all' : 'not all') : '(prefers-color-scheme: dark)' }
  document.querySelector('.theme-btn').addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark'
    try { localStorage.setItem('ope-theme', root.dataset.theme) } catch {}
    syncHero()
  })
  syncHero()

  // ---- Nav border once scrolled ----
  const nav = document.querySelector('.nav')
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8)
  addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  // ---- Phone menu: close it once a link is picked ----
  const menu = document.getElementById('menu')
  menu.addEventListener('click', (e) => { if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover() })

  // ---- Reveal on scroll ----
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
  }, { rootMargin: '0px 0px -8% 0px' })
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el))

  // ---- Downloads: detect the visitor's system, link straight to the latest release's files ----
  const ua = navigator.userAgent
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ''
  // iPads call themselves Macs, but no Mac has a touch screen.
  const mobile = /Android|iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(ua) && navigator.maxTouchPoints > 1)
  const os = mobile ? null : /Mac/i.test(plat + ua) ? 'mac' : /Win/i.test(plat + ua) ? 'win' : /Linux|X11|CrOS/i.test(plat + ua) ? 'linux' : null
  let arm = /arm|aarch64/i.test(ua)
  const OS_NAMES = { mac: 'macOS', win: 'Windows', linux: 'Linux' }

  // Asset name patterns, following electron-builder.yml's artifactName settings.
  const PATTERNS = {
    'mac-arm64-dmg': /-mac-arm64\.dmg$/, 'mac-x64-dmg': /-mac-x64\.dmg$/, 'mac-arm64-zip': /-mac-arm64\.zip$/, 'mac-x64-zip': /-mac-x64\.zip$/,
    'win-x64-setup': /-win-setup-x64\.exe$/, 'win-arm64-setup': /-win-setup-arm64\.exe$/,
    'win-x64-portable': /-win-portable-x64\.exe$/, 'win-arm64-portable': /-win-portable-arm64\.exe$/,
    'linux-x64-appimage': /-linux-(x86_64|x64)\.AppImage$/, 'linux-arm64-appimage': /-linux-(arm64|aarch64)\.AppImage$/,
    'linux-x64-deb': /_(amd64|x64)\.deb$/, 'linux-arm64-deb': /_arm64\.deb$/,
    'linux-x64-tar': /-linux-x64\.tar\.gz$/, 'linux-arm64-tar': /-linux-arm64\.tar\.gz$/
  }
  const PRIMARY = { mac: () => 'mac-arm64-dmg', win: () => arm ? 'win-arm64-setup' : 'win-x64-setup', linux: () => arm ? 'linux-arm64-appimage' : 'linux-x64-appimage' }
  const assetUrls = {}

  const primaryBtns = document.querySelectorAll('[data-dl="primary"]')
  const updatePrimary = () => {
    if (!os) return
    for (const btn of primaryBtns) {
      btn.querySelector('[data-dl-label]').textContent = 'Download for ' + OS_NAMES[os]
      btn.href = assetUrls[PRIMARY[os]()] || '/#download'
    }
  }
  if (os) {
    document.querySelector(`.dl[data-os="${os}"]`)?.classList.add('current')
    updatePrimary()
  }
  // Phones and tablets can't run the app, so the button sends the link to a computer instead.
  if (mobile && navigator.share) {
    for (const btn of primaryBtns) {
      btn.querySelector('[data-dl-label]').textContent = 'Send link to my computer'
      btn.querySelector('use').setAttribute('href', '#i-arrow')
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        navigator.share({ title: 'Open PDF Editor', url: 'https://open-pdf-editor.modakoda.com/' }).catch(() => { /* closed without sharing */ })
      })
    }
  }
  const versionNote = document.querySelector('[data-version]')
  if (mobile && versionNote) versionNote.textContent = 'For Windows, macOS and Linux computers'
  // Chromium can tell ARM from x64; Intel Macs can't be told apart from Apple silicon in Safari.
  if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['architecture']).then((v) => { arm = v.architecture === 'arm'; updatePrimary() }).catch(() => {})
  }

  fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((release) => {
      for (const [key, re] of Object.entries(PATTERNS)) {
        const asset = release.assets.find((a) => re.test(a.name))
        if (asset) assetUrls[key] = asset.browser_download_url
      }
      document.querySelectorAll('[data-asset]').forEach((a) => { if (assetUrls[a.dataset.asset]) a.href = assetUrls[a.dataset.asset] })
      const date = new Date(release.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
      const setText = (selector, text) => { const el = document.querySelector(selector); if (el) el.textContent = text }
      setText('[data-release-info]', `Latest: ${release.tag_name}, released ${date}.`)
      if (!mobile) setText('[data-version]', `${release.tag_name} · MIT licensed`)
      updatePrimary()
    })
    .catch(() => { /* links stay on the Releases page */ })
})()

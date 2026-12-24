const theme = document.querySelector('#theme')
function applyTheme(mode) {
  document.documentElement.dataset.mode = mode
  if (theme) theme.textContent = mode === 'dark' ? '☀' : '☾'
}
applyTheme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
if (theme) {
  theme.onclick = () => {
    const mode = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark'
    applyTheme(mode)
    localStorage.setItem('theme', mode)
  }
}

const menu = document.querySelector('#menu')
const links = document.querySelector('#links')
if (menu && links) {
  menu.onclick = () => menu.setAttribute('aria-expanded', links.classList.toggle('open'))
  links.onclick = () => {
    links.classList.remove('open')
    menu.setAttribute('aria-expanded', 'false')
  }
}

// Start real UI demo videos from 0s when scrolled into view, pause when off-screen (respects reduced motion)
const demoVideos = document.querySelectorAll('#pilot-video, .auto-demo-video')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
if (demoVideos.length && !reducedMotion && 'IntersectionObserver' in window) {
  demoVideos.forEach(video => {
    let hasPlayedOnce = false
    let userPaused = false
    let autoPausing = false
    video.addEventListener('pause', () => {
      if (autoPausing) {
        autoPausing = false
        return
      }
      if (!video.ended) userPaused = true
    })
    video.addEventListener('play', () => {
      autoPausing = false
      userPaused = false
    })
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          if (!userPaused) {
            if (!hasPlayedOnce) {
              try { video.currentTime = 0 } catch (_) {}
              hasPlayedOnce = true
            }
            video.play().catch(() => {})
          }
        } else if (!video.paused) {
          autoPausing = true
          video.pause()
        }
      })
    }, { threshold: 0.35 })
    io.observe(video)
  })
}

// Interactive receipt split + live May sync
const money = n => n.toLocaleString('ru-RU') + ' ₽'
const months = document.querySelectorAll('.months button')
const splitButtons = document.querySelectorAll('.split-mode button')
const socksPill = document.querySelector('#socks-pill')
const socksRow = document.querySelector('#socks-row')
const miniBreakdown = document.querySelector('#mini-breakdown')
const chartEl = document.querySelector('#chart')
const chartBadge = document.querySelector('#chart-badge')
const syncMayLink = document.querySelector('#sync-may-link')

const baseData = [
  [18200, 5100, 7300, 4400], // Март
  [15600, 6300, 4200, 6100], // Апрель
  [13900, 4800, 6800, 3200], // Май (весь чек в Продукты)
]
let splitMode = 'bank'
let activeMonth = 2

function getMonthData(i) {
  const row = baseData[i].slice()
  if (i === 2 && splitMode === 'finfix') {
    row[0] -= 200 // Продукты: 13 900 -> 13 700
    row[3] += 200 // Прочее:    3 200 ->  3 400
  }
  return row
}

function renderChart() {
  if (!chartEl) return
  const row = getMonthData(activeMonth)
  const total = row.reduce((a, b) => a + b, 0)
  const labels = ['Продукты', 'Транспорт', 'Кафе', 'Прочее']
  if (chartBadge) {
    chartBadge.textContent = activeMonth === 2
      ? (splitMode === 'finfix'
          ? 'Май · «Носки» (200 ₽) перенесены в «Прочее»'
          : 'Май · весь чек «Лавка № 7» записан в «Продукты»')
      : ''
  }
  chartEl.innerHTML = '<h3>' + money(total) + '</h3>' + row.map((n, j) =>
    '<div><b>' + money(n) + '</b>' + labels[j] + '<i style="width:' + (100 * n / total) + '%"></i></div>'
  ).join('')
}

function renderReceipt() {
  if (!socksPill || !miniBreakdown) return
  const isFinfix = splitMode === 'finfix'
  socksPill.textContent = isFinfix ? 'Прочее' : 'Продукты'
  socksPill.className = 'pill ' + (isFinfix ? 'pill-purple' : 'pill-green')
  if (socksRow) socksRow.classList.toggle('highlight', isFinfix)

  miniBreakdown.innerHTML = isFinfix
    ? '<div class="mini-row"><span>Итог по чеку</span><span>350 ₽</span></div>'
      + '<div class="mini-bar"><i class="seg-purple" style="width:57%"></i><i class="seg-green" style="width:43%"></i></div>'
      + '<div class="mini-row"><span>Прочее · 57%</span><span>200 ₽</span></div>'
      + '<div class="mini-row"><span>Продукты · 43%</span><span>150 ₽</span></div>'
    : '<div class="mini-row"><span>Итог по чеку</span><span>350 ₽</span></div>'
      + '<div class="mini-bar"><i class="seg-green" style="width:100%"></i></div>'
      + '<div class="mini-row"><span>Продукты · 100%</span><span>350 ₽</span></div>'
}

splitButtons.forEach(btn => {
  btn.onclick = () => {
    splitMode = btn.dataset.split || 'bank'
    splitButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)))
    renderReceipt()
    renderChart()
  }
})

months.forEach((button, i) => {
  button.onclick = () => {
    activeMonth = i
    months.forEach(b => b.setAttribute('aria-pressed', String(b === button)))
    renderChart()
  }
})

if (syncMayLink && months[2]) {
  syncMayLink.onclick = () => {
    months[2].click()
  }
}

if (splitButtons.length) renderReceipt()
if (months[2]) months[2].click()

// Hydrate #release download block automatically from /releases/latest.json
;(function initReleaseDownload() {
  const kickerEl = document.querySelector('#release-kicker')
  const titleEl = document.querySelector('#release-title')
  const primaryBtn = document.querySelector('#release-primary-btn')
  const notesBtn = document.querySelector('#release-notes-btn')
  const abiGrid = document.querySelector('#release-abigrid')
  const bridgeBox = document.querySelector('#release-bridge')
  const bridgeBtn = document.querySelector('#release-bridge-btn')
  const checksumsEl = document.querySelector('#release-checksums')
  const shaPre = document.querySelector('#release-sha-pre')
  if (!primaryBtn || !abiGrid) return

  const formatSize = bytes => {
    if (!Number.isInteger(bytes) || bytes <= 0) return ''
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ'
    return Math.max(1, Math.round(bytes / 1024)) + ' КБ'
  }

  const ALLOWED_PREFIX = 'https://github.com/FinFix-App/FinFix/releases/'
  const SEMVER_RE = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/
  const SHA_RE = /^[0-9a-f]{64}$/i
  const ABI_META = [
    { key: 'arm64-v8a', title: 'arm64-v8a (рекомендуется)', desc: 'Современные Android-телефоны' },
    { key: 'armeabi-v7a', title: 'armeabi-v7a', desc: 'Старые 32-битные устройства' },
    { key: 'x86_64', title: 'x86_64', desc: 'Эмуляторы и Chromebook' },
  ]

  fetch('releases/latest.json', { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : null))
    .then(data => {
      if (!data || typeof data !== 'object' || Array.isArray(data)) return
      const versionName = typeof data.versionName === 'string' ? data.versionName.trim() : ''
      const minSdk = Number.isInteger(data.minSdk) ? data.minSdk : 26
      if (!SEMVER_RE.test(versionName)) return

      const expectedNotesUrl = ALLOWED_PREFIX + 'tag/v' + versionName
      const hasApks = data.apks && typeof data.apks === 'object' && !Array.isArray(data.apks) && Object.keys(data.apks).length > 0

      if (hasApks) {
        const validated = []
        for (const meta of ABI_META) {
          const entry = data.apks[meta.key]
          const expectedUrl = ALLOWED_PREFIX + 'download/v' + versionName + '/FinFix-v' + versionName + '-' + meta.key + '.apk'
          if (
            !entry ||
            typeof entry !== 'object' ||
            entry.apkUrl !== expectedUrl ||
            typeof entry.sha256 !== 'string' ||
            !SHA_RE.test(entry.sha256)
          ) {
            return
          }
          validated.push({ meta, url: entry.apkUrl, sha256: entry.sha256.toLowerCase() })
        }

        const primary = validated[0] // verified arm64-v8a
        if (kickerEl) kickerEl.textContent = 'Актуальный релиз · Android ' + (minSdk === 26 ? '8.0+' : 'API ' + minSdk + '+')
        if (titleEl) titleEl.textContent = 'Скачать FinFix v' + versionName
        primaryBtn.href = primary.url
        primaryBtn.textContent = 'Скачать APK v' + versionName + ' (arm64-v8a) ↓'

        if (notesBtn && data.releaseNotesUrl === expectedNotesUrl) {
          notesBtn.href = expectedNotesUrl
          notesBtn.textContent = 'Что нового в v' + versionName + ' ↗'
        }

        const shaLines = []
        abiGrid.textContent = ''
        validated.forEach(item => {
          const a = document.createElement('a')
          a.className = 'release-abi-card'
          a.href = item.url
          const strong = document.createElement('strong')
          strong.textContent = item.meta.title
          const span = document.createElement('span')
          span.textContent = item.meta.desc
          a.appendChild(strong)
          a.appendChild(span)
          abiGrid.appendChild(a)
          shaLines.push(item.sha256 + '  FinFix-v' + versionName + '-' + item.meta.key + '.apk')
        })
        abiGrid.hidden = false

        const MAX_BRIDGE_BYTES = 15 * 1024 * 1024
        const bridge = data.aiBridge
        if (bridgeBox && bridgeBtn) {
          bridgeBox.hidden = true
          if (bridge && typeof bridge === 'object' && !Array.isArray(bridge)) {
            const bridgeVer = typeof bridge.versionName === 'string' ? bridge.versionName.trim() : ''
            const expectedBridgeUrl = ALLOWED_PREFIX + 'download/v' + bridgeVer + '/FinFix-AI-Bridge-v' + bridgeVer + '.apk'
            const versionMatchesParent =
              bridgeVer === versionName &&
              Number.isSafeInteger(data.versionCode) &&
              data.versionCode > 0 &&
              bridge.versionCode === data.versionCode
            if (
              SEMVER_RE.test(bridgeVer) &&
              Number.isSafeInteger(bridge.versionCode) &&
              bridge.versionCode > 0 &&
              versionMatchesParent &&
              Number.isSafeInteger(bridge.sizeBytes) &&
              bridge.sizeBytes >= 1 &&
              bridge.sizeBytes <= MAX_BRIDGE_BYTES &&
              Number.isInteger(bridge.minSdk) &&
              bridge.minSdk === 26 &&
              Number.isInteger(bridge.protocolMin) &&
              Number.isInteger(bridge.protocolMax) &&
              bridge.protocolMin >= 1 &&
              bridge.protocolMin <= bridge.protocolMax &&
              bridge.protocolMin <= 1 &&
              1 <= bridge.protocolMax &&
              bridge.apkUrl === expectedBridgeUrl &&
              typeof bridge.sha256 === 'string' &&
              SHA_RE.test(bridge.sha256)
            ) {
              const sizeLabel = formatSize(bridge.sizeBytes)
              bridgeBtn.href = bridge.apkUrl
              bridgeBtn.textContent = 'Скачать AI Bridge v' + bridgeVer + ' (' + sizeLabel + ') ↓'
              bridgeBox.hidden = false
              shaLines.push(bridge.sha256.toLowerCase() + '  FinFix-AI-Bridge-v' + bridgeVer + '.apk')
            }
          }
        }

        if (checksumsEl && shaPre) {
          shaPre.textContent = shaLines.join('\n')
          checksumsEl.hidden = false
        }
        return
      }

      // Legacy single-APK manifest fallback
      const expectedLegacyUrl = ALLOWED_PREFIX + 'download/v' + versionName + '/FinFix-v' + versionName + '.apk'
      if (data.apkUrl !== expectedLegacyUrl || typeof data.sha256 !== 'string' || !SHA_RE.test(data.sha256)) return

      if (kickerEl) kickerEl.textContent = 'Актуальный релиз · Android ' + (minSdk === 26 ? '8.0+' : 'API ' + minSdk + '+')
      if (titleEl) titleEl.textContent = 'Скачать FinFix v' + versionName
      primaryBtn.href = data.apkUrl
      primaryBtn.textContent = 'Скачать APK v' + versionName + ' ↓'
      if (notesBtn && data.releaseNotesUrl === expectedNotesUrl) {
        notesBtn.href = expectedNotesUrl
        notesBtn.textContent = 'Что нового в v' + versionName + ' ↗'
      }
      if (checksumsEl && shaPre) {
        shaPre.textContent = data.sha256.toLowerCase() + '  FinFix-v' + versionName + '.apk'
        checksumsEl.hidden = false
      }
    })
    .catch(() => {})
})()

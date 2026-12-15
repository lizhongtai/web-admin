/**
 * AI 用量报表页 · 真浏览器验证（Playwright + 系统 Chrome，无需下载浏览器）
 *
 * ── 为什么不用 agent-browser ──
 * 它的 `open` 能返回，但之后的任何命令都永久挂住（daemon IPC 不通）。
 * 这里换成 playwright-core 直连系统 Chrome，进程内可控、失败会抛错而不是静默卡死。
 *
 * 断言口径：
 *   ① 数字来自接口 —— 页面自己算不算得对不重要，重要的是**不许自己算**：逐项比对 summary
 *   ② 溢出/遮挡靠几何测量（scrollWidth / offsetWidth），不靠看图
 *   ③ 深色下的可读性用 WCAG 对比度算，不用"看着还行"
 */

import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const API = 'http://127.0.0.1:5001'
const WEB = 'http://localhost:5175'
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const OUT = 'D:\\Program Files\\code\\课外教师排课与教学管理系统\\Web-AI\\tools\\_shots'
mkdirSync(OUT, { recursive: true })

let ok = 0
let bad = 0
const failures = []

function check(name, cond, detail = '') {
  if (cond) {
    ok++
    console.log(`  \x1b[32m✓\x1b[0m ${name}`)
  } else {
    bad++
    failures.push(`${name} ${detail}`)
    console.log(`  \x1b[31m✗\x1b[0m ${name}   \x1b[90m${detail}\x1b[0m`)
  }
}

async function apiJson(path, body, token) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  return res.json()
}

/** 相对亮度 + 对比度（WCAG 2.1） */
const LUM_JS = `
  (sel, bgSel) => {
    const parse = (s) => {
      const m = s.match(/[\\d.]+/g); if (!m) return null;
      return m.slice(0, 3).map(Number);
    };
    const lum = (rgb) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
    };
    const el = document.querySelector(sel);
    const bgEl = document.querySelector(bgSel);
    if (!el || !bgEl) return null;
    const fg = lum(parse(getComputedStyle(el).color));
    const bg = lum(parse(getComputedStyle(bgEl).backgroundColor));
    const hi = Math.max(fg, bg), lo = Math.min(fg, bg);
    return +( (hi + 0.05) / (lo + 0.05) ).toFixed(2);
  }
`

async function main() {
  const login = await apiJson('/api/auth/login', { account: '13900000000', password: 'TeacherHub@2026' })
  const token = login.data.accessToken
  const summary = (await apiJson('/api/ai/usage/summary', null, token)).data
  const trend = (await apiJson('/api/ai/usage/trend?days=7', null, token)).data

  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  await ctx.addInitScript(
    ([t, mode]) => {
      localStorage.setItem('teacherhub_admin_token', t)
      localStorage.setItem('teacherhub_admin_theme', mode)
    },
    [token, 'light']
  )
  const page = await ctx.newPage()
  const errors = []
  const notFound = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', (r) => { if (r.status() === 404) notFound.push(r.url()) })

  /* ───────── ① 渲染 ───────── */
  console.log('── ① 页面渲染 ──')
  await page.goto(WEB + '/ai-usage', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.kpi__value', { timeout: 15000 })
  await page.waitForTimeout(900) // 等图表动画走完再截图

  const title = await page.textContent('.th-page-title')
  check('标题是「AI 用量」', (title || '').trim() === 'AI 用量', JSON.stringify(title))

  const kpis = await page.$$eval('.kpi', (els) =>
    els.map((e) => ({
      label: e.querySelector('.kpi__label')?.textContent.trim(),
      value: e.querySelector('.kpi__value')?.textContent.trim(),
      hint: e.querySelector('.kpi__hint')?.textContent.trim()
    }))
  )
  console.log('    ' + kpis.map((k) => `${k.label}=${k.value}`).join('  '))
  check('KPI 4 张', kpis.length === 4, `got ${kpis.length}`)
  check(
    'KPI 顺序与文案',
    kpis.map((k) => k.label).join('|') === '问答次数|Token 消耗|平均规划耗时|确认执行',
    kpis.map((k) => k.label).join('|')
  )

  // 页面显示的数字必须等于接口给的（页面不许自己算账）。
  // 单位（次 / s / ms）在同一个值元素里，所以比前缀而不是全等。
  const fmt = (n) => Number(n).toLocaleString('zh-CN')
  const latency = summary.avgPlannerMs
    ? summary.avgPlannerMs >= 1000
      ? `${(summary.avgPlannerMs / 1000).toFixed(1)}s`
      : `${fmt(summary.avgPlannerMs)}ms`
    : '—'

  check(`问答次数 = 接口 ${summary.requests}`, kpis[0]?.value?.startsWith(fmt(summary.requests)), `页面=${kpis[0]?.value}`)
  check(`Token 消耗 = 接口 ${summary.totalTokens}`, kpis[1]?.value?.startsWith(fmt(summary.totalTokens)), `页面=${kpis[1]?.value}`)
  check(`平均规划耗时 = ${latency}`, kpis[2]?.value === latency, `页面=${kpis[2]?.value}`)
  check(`确认执行 = 接口 ${summary.executions}`, kpis[3]?.value?.startsWith(fmt(summary.executions)), `页面=${kpis[3]?.value}`)
  check('每张卡都有说明行', kpis.every((k) => (k.hint || '').length > 0), JSON.stringify(kpis.map((k) => k.hint)))

  const canvasCount = await page.locator('.usage canvas').count()
  check('两张图都渲染', canvasCount === 2, `canvas=${canvasCount}`)

  // 画布真的画了东西（位图像素计数，不用肉眼看）
  const ink = await page.evaluate(() => {
    const c = document.querySelectorAll('.usage canvas')[0]
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++
    return n
  })
  check('趋势图有墨迹（非空白画布）', ink > 500, `ink=${ink}`)
  check('趋势接口给了 7 天', trend.length === 7, `len=${trend.length}`)

  // 曾出过一次：接口的 date 是 ISO（2026-10-20T00:00:00），页面按 '-' 切分后拿 "20T00:00:00"
  // 去 Number() 得到 NaN，整条 x 轴变成 10/NaN —— 看图像是"渲染坏了"，其实是数据形状没对齐。
  const badDates = trend.filter((d) => !Number.isFinite(Number(String(d.date).slice(0, 10).split('-')[2])))
  check('趋势日期可按 yyyy-MM-dd 解析（x 轴不出 NaN）', badDates.length === 0, JSON.stringify(badDates))

  const hitRows = await page.locator('.hit__row').count()
  check('工具命中行 > 0', hitRows > 0, `rows=${hitRows}`)
  const defRows = await page.locator('.usage__def-row').count()
  check('口径说明 4 条', defRows === 4, `rows=${defRows}`)

  // 工具名必须是中文：出现裸英文码说明 labels 表漏了
  const toolNames = await page.$$eval('.hit__name', (els) => els.map((e) => e.textContent.trim()))
  const rawNames = toolNames.filter((n) => /^[a-z_]+$/.test(n))
  check('工具名全部中文化', rawNames.length === 0, `未翻译：${rawNames.join(',')}`)

  const actNames = await page.$$eval('.acts__name', (els) => els.map((e) => e.textContent.trim()))
  const rawActs = actNames.filter((n) => /^[a-z_]+(\.[a-z_]+)?$/.test(n))
  check('写动作名全部中文化', rawActs.length === 0, `未翻译：${rawActs.join(',')}`)

  /* ───────── ② 布局 ───────── */
  console.log('── ② 布局（1440 / 1024 / 375）──')
  for (const [w, h, tag] of [
    [1440, 900, 'desktop'],
    [1024, 800, 'tablet'],
    [375, 812, 'phone']
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(450)
    const geo = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      // 逐个检查有没有元素比视口还宽（比只看 document 更能定位真凶）
      wide: [...document.querySelectorAll('.usage *')]
        .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1.5)
        .slice(0, 3)
        .map((e) => `${e.className}`)
    }))
    check(`${w}px 无横向溢出`, geo.sw <= geo.cw + 1, `sw=${geo.sw} cw=${geo.cw} 越界=${geo.wide.join('|')}`)
    await page.screenshot({ path: `${OUT}/usage-${tag}.png`, fullPage: tag !== 'phone' })
  }

  /* ───────── ③ 深色可读性 ───────── */
  console.log('── ③ 深色模式 ──')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => {
    localStorage.setItem('teacherhub_admin_theme', 'dark')
    document.documentElement.classList.add('dark')
  })
  await page.waitForTimeout(700)
  const darkRatio = await page.evaluate(`(${LUM_JS})('.kpi__value', '.kpi')`)
  const darkLabelRatio = await page.evaluate(`(${LUM_JS})('.kpi__label', '.kpi')`)
  const darkHintRatio = await page.evaluate(`(${LUM_JS})('.kpi__hint', '.kpi')`)
  console.log(`    对比度 数值=${darkRatio} 标签=${darkLabelRatio} 说明=${darkHintRatio}`)
  // 阈值按「大字号」标准（WCAG AA 大字 3:1）。数值是 30px 的展示字，
  // 拿正文的 7:1 卡它会把正常的深色纸底判成不合格。
  check('深色：KPI 数值 ≥ 4.5:1', darkRatio >= 4.5, `ratio=${darkRatio}`)
  check('深色：KPI 标签 ≥ 4.5:1', darkLabelRatio >= 4.5, `ratio=${darkLabelRatio}`)
  check('深色：KPI 说明 ≥ 4.5:1', darkHintRatio >= 4.5, `ratio=${darkHintRatio}`)
  await page.screenshot({ path: `${OUT}/usage-dark.png`, fullPage: true })

  /* ───────── ④ 皮肤联动（7 套）───────── */
  console.log('── ④ 皮肤联动 ──')
  const skins = ['c', 'a', 'b', 'd', 'e', 'f', 'g']
  const navBg = []
  for (const s of skins) {
    await page.evaluate((skin) => {
      document.documentElement.setAttribute('data-nav', skin)
    }, s)
    await page.waitForTimeout(320)
    // 读令牌而不是 backgroundColor：.th-card 的底色是 background 渐变（多层 radial + linear），
    // getComputedStyle().backgroundColor 恒为 rgba(0,0,0,0)，会给出「7 套皮肤都一样」的假象。
    const bg = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement)
      return `${cs.getPropertyValue('--th-card').trim()}|${cs.getPropertyValue('--th-primary').trim()}`
    })
    navBg.push(`${s}:${bg}`)
    if (['a', 'g'].includes(s)) await page.screenshot({ path: `${OUT}/usage-skin-${s}.png`, fullPage: true })
  }
  check('7 套皮肤给出 7 种卡片/主色组合', new Set(navBg.map((x) => x.split(':')[1])).size === 7, navBg.join(' '))

  // 回到默认亮色
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark')
    document.documentElement.setAttribute('data-nav', 'c')
    localStorage.setItem('teacherhub_admin_theme', 'light')
  })
  await page.waitForTimeout(400)

  /* ───────── ⑤ 切日期 ───────── */
  console.log('── ⑤ 切到没有记录的那天 ──')
  const emptyDay = trend.find((d) => d.requests === 0)?.date?.slice(0, 10)
  if (emptyDay) {
    const dayNum = String(Number(emptyDay.slice(8, 10)))
    await page.click('.usage__date input')
    await page.waitForTimeout(350)
    // 只点「本月」的格子：面板里还有上/下月的日期，同号会被误点
    const clicked = await page.evaluate((n) => {
      const cells = [...document.querySelectorAll('.el-date-table td.available')]
        .filter((c) => !c.classList.contains('prev-month') && !c.classList.contains('next-month'))
      const hit = cells.find((c) => c.textContent.trim() === n)
      if (hit) { hit.click(); return true }
      return false
    }, dayNum)
    await page.waitForTimeout(1500)
    const state = await page.evaluate(() => ({
      empty: document.body.innerText.includes('这一天没有 AI 用量'),
      kpi: document.querySelectorAll('.kpi').length,
      charts: document.querySelectorAll('.usage canvas').length
    }))
    check(`点中 ${emptyDay} 的日期格`, clicked, '面板里没找到该日期')
    check('空日期显示整页空态', state.empty, JSON.stringify(state))
    check('空态下不留旧 KPI / 旧图', state.kpi === 0 && state.charts === 0, JSON.stringify(state))
    if (clicked) await page.screenshot({ path: `${OUT}/usage-empty.png` })
  } else {
    console.log('    （近 7 天没有空日，跳过）')
  }

  /* ───────── ⑥ 无前端异常 ───────── */
  // 「Failed to load resource」不带 URL，单看它永远说不清是接口挂了还是图标没配。
  // 所以下面分两条：
  //   · notFound —— 来自 response 事件，**带 URL**，是权威判定
  //   · console —— 只用来抓真正的 JS 异常；资源类 404 已被上一条覆盖，
  //     且浏览器自己取的 /favicon.ico 根本不产生 page response 事件（实测确认），
  //     留着只会每次报一条无法定位的假红。
  const fatal = errors.filter(
    (e) => !/favicon|ResizeObserver|Download the Vue|Failed to load resource/i.test(e)
  )
  const real404 = notFound.filter((u) => !/favicon\.ico/.test(u))
  check('无 404 资源（按 URL 判定）', real404.length === 0, real404.slice(0, 3).join(' | '))
  check('无 JS 报错', fatal.length === 0, fatal.slice(0, 3).join(' | '))

  await browser.close()

  console.log()
  console.log(`通过 ${ok}，失败 ${bad}`)
  if (bad) {
    console.log('失败项：')
    failures.forEach((f) => console.log('  · ' + f))
  }
  process.exit(bad === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('脚本异常：', e)
  process.exit(2)
})

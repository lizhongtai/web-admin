import { defineStore } from 'pinia'
import { ref } from 'vue'

export type PaperTone = 'cream' | 'matcha' | 'indigo' | 'amber'

export interface PaperToneMeta {
  value: PaperTone
  label: string
  hint: string
  swatch: string
  accent: string
}

export const PAPER_TONES: PaperToneMeta[] = [
  { value: 'cream', label: '奶油方格', hint: '小程序同源手账 · 朱砂印章红', swatch: '#fbf6ea', accent: '#c7452a' },
  { value: 'matcha', label: '抹茶宣纸', hint: '清新松叶绿 · 长时间排课护眼', swatch: '#f4f7f1', accent: '#4c7c59' },
  { value: 'indigo', label: '青瓷蓝墨', hint: '沉稳书房调 · 蓝墨水线条', swatch: '#f3f5f9', accent: '#486796' },
  { value: 'amber', label: '暖杏麦香', hint: '午后暖光纸 · 琥珀金点缀', swatch: '#fcf5e6', accent: '#b87420' }
]

const THEME_KEY = 'teacherhub_theme'
const PAPER_KEY = 'teacherhub_paper_tone'

function detectInitialDark(): boolean {
  const saved = localStorage.getItem(THEME_KEY)
  if (saved === 'dark') return true
  if (saved === 'light') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

function detectInitialPaper(): PaperTone {
  const saved = localStorage.getItem(PAPER_KEY) as PaperTone | null
  if (saved && PAPER_TONES.some((p) => p.value === saved)) return saved
  return 'cream'
}

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref<boolean>(detectInitialDark())
  const paperTone = ref<PaperTone>(detectInitialPaper())

  function applyDom() {
    const html = document.documentElement
    html.classList.toggle('dark', isDark.value)
    html.setAttribute('data-paper', paperTone.value)
  }

  function setDark(val: boolean) {
    isDark.value = val
    localStorage.setItem(THEME_KEY, val ? 'dark' : 'light')
    applyDom()
  }

  /**
   * 炫酷昼夜圆形光波扩散切换（View Transitions API）
   * 传入点击坐标 (x, y) 时，从该点呈圆形水墨/台灯光波向全屏丝滑扩散；
   * 浏览器不支持或用户开启减少动效时自动平滑降级。
   */
  function toggle(origin?: { x: number; y: number }) {
    const nextDark = !isDark.value
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (!doc.startViewTransition || reduced) {
      setDark(nextDark)
      return
    }

    const x = origin?.x ?? window.innerWidth - 96
    const y = origin?.y ?? 30
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    const transition = doc.startViewTransition(() => {
      setDark(nextDark)
    })

    transition.ready.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`
      ]
      document.documentElement.animate(
        {
          clipPath: nextDark ? clipPath : [...clipPath].reverse()
        },
        {
          duration: 520,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: nextDark
            ? '::view-transition-new(root)'
            : '::view-transition-old(root)'
        }
      )
    }).catch(() => {
      // ignore abort
    })
  }

  function setPaperTone(tone: PaperTone) {
    paperTone.value = tone
    localStorage.setItem(PAPER_KEY, tone)
    applyDom()
  }

  applyDom()

  return {
    isDark,
    paperTone,
    setDark,
    toggle,
    setPaperTone
  }
})

import { WELCOME_QUOTES } from '@/constants/welcome-quotes'

/** 最近展示记录（存索引），用于避开刚出现过的句子 */
const HISTORY_KEY = 'teacherhub_welcome_quote_history'

/**
 * 记忆窗口：窗口内的条目不会被再次抽中。
 * 取库容量的 1/4 并封顶 40 —— 既保证「最近 N 次绝不重复」，
 * 又不至于把可抽范围压得太小（剩余候选仍有 3/4，随机性充分）。
 */
const WINDOW = Math.min(40, Math.floor(WELCOME_QUOTES.length / 4))

function readHistory(): number[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < WELCOME_QUOTES.length
    )
  } catch {
    return []
  }
}

function writeHistory(list: number[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-WINDOW)))
  } catch {
    /* 无痕模式等写入受限场景：忽略，退化为纯随机 */
  }
}

/**
 * 随机取一条欢迎语录。
 *
 * 防重复策略：剔除「最近 WINDOW 条已展示过」的索引后再随机。
 * 若历史记录异常导致候选为空，则回退为全库随机，绝不抛错。
 */
export function pickWelcomeQuote(): string {
  const history = readHistory()
  const shown = new Set(history)

  const candidates: number[] = []
  for (let i = 0; i < WELCOME_QUOTES.length; i += 1) {
    if (!shown.has(i)) candidates.push(i)
  }

  const pool = candidates.length > 0 ? candidates : WELCOME_QUOTES.map((_, i) => i)
  const index = pool[Math.floor(Math.random() * pool.length)]

  writeHistory([...history, index])
  return WELCOME_QUOTES[index]
}

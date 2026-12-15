const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
  'img',
  'span',
  'div',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'pre',
  'code',
  'font',
  'mark'
])

const DROP_ENTIRELY_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'style',
  'form',
  'noscript',
  'template'
])

const ALLOWED_ATTRS = new Set(['href', 'src', 'alt', 'title', 'target', 'rel', 'class', 'style', 'color'])
const SAFE_COLOR_RE = /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\)|[a-z]{3,20})$/i
const SAFE_ALIGN_RE = /^(left|center|right|justify)$/i

function sanitizeInlineStyle(raw: string): string {
  const safeParts: string[] = []
  for (const decl of raw.split(';')) {
    const idx = decl.indexOf(':')
    if (idx <= 0) continue
    const prop = decl.slice(0, idx).trim().toLowerCase()
    const val = decl.slice(idx + 1).trim()
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val)) continue
    if ((prop === 'color' || prop === 'background-color') && SAFE_COLOR_RE.test(val)) {
      safeParts.push(`${prop}: ${val}`)
    } else if (prop === 'text-align' && SAFE_ALIGN_RE.test(val)) {
      safeParts.push(`text-align: ${val.toLowerCase()}`)
    }
  }
  return safeParts.join('; ')
}
const ALLOWED_TARGETS = new Set(['_blank', '_self', '_parent', '_top'])

function isSafeUrl(rawUrl: string, attrName: 'href' | 'src'): boolean {
  const normalized = rawUrl.replace(/[\u0000-\u001f\u007f\s]+/g, '').toLowerCase()
  if (!normalized) return false

  if (normalized.startsWith('#')) {
    return attrName === 'href'
  }
  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    return true
  }
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return true
  }
  if (attrName === 'href' && normalized.startsWith('mailto:')) {
    return true
  }
  if (normalized.startsWith('data:image/')) {
    // Disallow SVG data URIs because SVG can carry scripts
    return !normalized.startsWith('data:image/svg')
  }
  return false
}

function sanitizeNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent ?? '')
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null
  }

  const el = node as Element
  const tag = el.tagName.toLowerCase()

  if (DROP_ENTIRELY_TAGS.has(tag)) {
    return null
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = doc.createDocumentFragment()
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child, doc)
      if (cleanChild) fragment.appendChild(cleanChild)
    }
    return fragment
  }

  const cleanEl = doc.createElement(tag)

  for (const attr of Array.from(el.attributes)) {
    const attrName = attr.name.toLowerCase()
    if (attrName.startsWith('on') || !ALLOWED_ATTRS.has(attrName)) {
      continue
    }

    const attrValue = attr.value.trim()
    if (attrName === 'href' || attrName === 'src') {
      if (isSafeUrl(attrValue, attrName)) {
        cleanEl.setAttribute(attrName, attrValue)
      }
      continue
    }

    if (attrName === 'target') {
      if (ALLOWED_TARGETS.has(attrValue)) {
        cleanEl.setAttribute('target', attrValue)
      }
      continue
    }

    if (attrName === 'style') {
      const safeStyle = sanitizeInlineStyle(attr.value)
      if (safeStyle) cleanEl.setAttribute('style', safeStyle)
      continue
    }

    if (attrName === 'color') {
      if (SAFE_COLOR_RE.test(attrValue)) {
        cleanEl.setAttribute('color', attrValue)
      }
      continue
    }

    cleanEl.setAttribute(attrName, attr.value)
  }

  if (tag === 'a' && cleanEl.getAttribute('target') === '_blank') {
    const existingRel = cleanEl.getAttribute('rel') ?? ''
    const relTokens = new Set(existingRel.split(/\s+/).filter(Boolean))
    relTokens.add('noopener')
    relTokens.add('noreferrer')
    cleanEl.setAttribute('rel', Array.from(relTokens).join(' '))
  }

  for (const child of Array.from(el.childNodes)) {
    const cleanChild = sanitizeNode(child, doc)
    if (cleanChild) cleanEl.appendChild(cleanChild)
  }

  return cleanEl
}

/**
 * 基于浏览器原生 DOMParser 的严格白名单富文本清洗函数（零第三方依赖）。
 */
export function sanitizeRichHtml(raw?: string | null): string {
  const input = String(raw ?? '').trim()
  if (!input) return ''

  if (typeof DOMParser === 'undefined') {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  const parser = new DOMParser()
  const parsed = parser.parseFromString(input, 'text/html')
  const outDoc = document.implementation.createHTMLDocument('')
  const container = outDoc.body

  for (const child of Array.from(parsed.body.childNodes)) {
    const cleanChild = sanitizeNode(child, outDoc)
    if (cleanChild) container.appendChild(cleanChild)
  }

  return container.innerHTML
}

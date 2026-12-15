/**
 * #2-097 彩纸爆发（轻量高性能手账色系 Canvas 彩纸，自动清理零残留）
 */
export function launchConfetti(origin?: { x?: number; y?: number }) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const canvas = document.createElement('canvas')
  canvas.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:200;'
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  document.body.appendChild(canvas)

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return
  }
  ctx.scale(dpr, dpr)

  const colors = ['#c7452a', '#e8b64c', '#517a5d', '#55739c', '#f3e3b8', '#e07a5f']
  const ox = origin?.x ?? w / 2
  const oy = origin?.y ?? h * 0.42

  const particles = Array.from({ length: 64 }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9
    const speed = 5 + Math.random() * 9
    return {
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.5,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.28,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1,
      decay: 0.012 + Math.random() * 0.01
    }
  })

  let rafId = 0
  const tick = () => {
    ctx.clearRect(0, 0, w, h)
    let alive = 0
    for (const p of particles) {
      if (p.life <= 0) continue
      alive++
      p.x += p.vx
      p.y += p.vy
      p.vy += 0.24
      p.vx *= 0.985
      p.rot += p.vrot
      p.life -= p.decay

      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.globalAlpha = Math.max(0, p.life)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65)
      ctx.restore()
    }
    if (alive > 0) {
      rafId = requestAnimationFrame(tick)
    } else {
      cancelAnimationFrame(rafId)
      canvas.remove()
    }
  }
  rafId = requestAnimationFrame(tick)
}

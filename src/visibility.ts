import { lanternSight, LIGHT_SECONDS } from './game'

const maxHalfAngle = lanternSight(LIGHT_SECONDS).halfAngle

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function beamMask() {
  const size = 320
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size * 2
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  for (let row = 0; row < canvas.height; row++) {
    const y = (row + .5 - size) / size
    for (let col = 0; col < size; col++) {
      const x = (col + .5) / size
      const radius = Math.hypot(x, y)
      if (radius >= 1) continue
      const angle = Math.abs(Math.atan2(y, x))
      const strength = smooth((1 - radius) / .44) * smooth((maxHalfAngle - angle) / (maxHalfAngle * .37))
      pixels.data[(row * size + col) * 4 + 3] = Math.round(255 * strength)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

export class LanternVisibility {
  private canvas = document.querySelector<HTMLCanvasElement>('#visibility')!
  private context = this.canvas.getContext('2d', { alpha: true })!
  private beam = beamMask()

  draw(width: number, height: number, x: number, y: number, angle: number, zoom: number, light: number | undefined, farBlend = 0) {
    this.canvas.hidden = light === undefined
    if (light === undefined || width <= 0 || height <= 0) return
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
    const ctx = this.context
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#040b13'
    ctx.fillRect(0, 0, width, height)
    if (light <= 0) return

    const sight = lanternSight(light)
    // The full-screen build gets a wider lantern pool; deep-water fog then
    // gradually removes up to 20% of that visibility.
    const visibilityScale = 1.2 * (1 - .2 * farBlend)
    const radius = sight.radius * zoom * visibilityScale
    const range = sight.forward * zoom * visibilityScale
    ctx.save()
    ctx.translate(x, y)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.save()
    ctx.rotate(angle - Math.PI / 2)
    const beamHeight = range * Math.tan(sight.halfAngle) / Math.tan(maxHalfAngle)
    ctx.drawImage(this.beam, 0, -beamHeight, range, 2 * beamHeight)
    ctx.restore()
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
    halo.addColorStop(0, '#fff')
    halo.addColorStop(.63, '#fff')
    halo.addColorStop(.86, '#ffffff77')
    halo.addColorStop(1, '#ffffff00')
    ctx.fillStyle = halo
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
    ctx.restore()

    // Deep-water haze is subtle and ramps in continuously with distance.
    if (farBlend > 0.001) {
      const haze = ctx.createLinearGradient(0, 0, width, height)
      haze.addColorStop(0, `rgba(133, 157, 165, ${.025 * farBlend})`)
      haze.addColorStop(.5, `rgba(133, 157, 165, ${.075 * farBlend})`)
      haze.addColorStop(1, `rgba(133, 157, 165, ${.13 * farBlend})`)
      ctx.fillStyle = haze
      ctx.fillRect(0, 0, width, height)
    }
  }
}

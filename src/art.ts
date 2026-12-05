import { coast, coastAt, DOCK, FISHING_GROUNDS, type FishingGround, WORLD } from './game'
import type { TerrainTile } from './terrain'

const point = (x: number, y: number) => [x, y] as const
type Vertex = ReturnType<typeof point>
const coastRenderLimit = Math.max(...coast.map(position => position.y)) + 55

function polygon(ctx: CanvasRenderingContext2D, vertices: Vertex[], color: string) {
  ctx.beginPath()
  ctx.moveTo(...vertices[0])
  for (const v of vertices.slice(1)) ctx.lineTo(...v)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function stroke(ctx: CanvasRenderingContext2D, vertices: Vertex[], color: string, width = 1) {
  ctx.beginPath()
  ctx.moveTo(...vertices[0])
  for (const v of vertices.slice(1)) ctx.lineTo(...v)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string | CanvasGradient) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

function lantern(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const falloff = ctx.createRadialGradient(x, y, 1, x, y, size)
  falloff.addColorStop(0, '#ffe3a1aa')
  falloff.addColorStop(.23, '#e9ac5b43')
  falloff.addColorStop(1, '#df9d4a00')
  dot(ctx, x, y, size, falloff)
  dot(ctx, x, y, 3, '#ffe3a6')
}

function house(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, roof: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  polygon(ctx, [point(-53, 17), point(18, -1), point(69, 29), point(7, 54), point(-49, 45)], '#1223259c')
  polygon(ctx, [point(-48, -10), point(0, 9), point(45, -9), point(45, 25), point(0, 47), point(-48, 27)], '#27352f')
  polygon(ctx, [point(0, 10), point(45, -9), point(45, 25), point(0, 47)], '#182a2b')
  polygon(ctx, [point(-54, -12), point(-11, -43), point(44, -21), point(3, 13)], roof)
  polygon(ctx, [point(3, 13), point(44, -21), point(52, -11), point(3, 18)], '#152325')
  stroke(ctx, [point(-54, -12), point(-11, -43), point(44, -21), point(3, 13), point(-54, -12)], '#6f7a68a0', 1.2)
  for (let i = 0; i < 5; i++) {
    const d = i * 7
    stroke(ctx, [point(-47 + d, -15 - d * .7), point(9 + d, 8 - d * .78)], '#192a2d77')
  }
  polygon(ctx, [point(16, 20), point(27, 15), point(27, 24), point(16, 28)], '#eab16a')
  lantern(ctx, 22, 22, 17)
  ctx.restore()
}

function paintFishingGround(ctx: CanvasRenderingContext2D, spot: FishingGround) {
  const { x, y, radius, terrain } = spot
  const tint = spot.rare ? '#52617e2b' : '#789c7c24'
  ctx.save()
  ctx.translate(x, y)
  const shoal = ctx.createRadialGradient(0, 0, radius * .12, 0, 0, radius * 1.55)
  shoal.addColorStop(0, tint)
  shoal.addColorStop(1, '#53797000')
  ctx.fillStyle = shoal
  ctx.beginPath()
  ctx.ellipse(0, 0, radius * 1.55, radius * .94, -.18, 0, Math.PI * 2)
  ctx.fill()
  const scale = Math.max(1, radius / 270)
  ctx.scale(scale, scale)

  if (terrain === 'kelp') {
    for (let i = 0; i < 29; i++) {
      const dx = Math.cos(i * 2.83) * (66 + (i * 31) % 88)
      const dy = Math.sin(i * 2.83) * (44 + (i * 13) % 65)
      ctx.strokeStyle = i % 3 ? '#66806766' : '#86a58355'
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(dx, dy)
      ctx.bezierCurveTo(dx - 12, dy - 24, dx + 11, dy - 33, dx - 4, dy - 48)
      ctx.stroke()
      stroke(ctx, [point(dx - 3, dy - 18), point(dx + 13, dy - 27), point(dx + 17, dy - 37)], '#72957d60', 1.4)
    }
  }
  if (terrain === 'wreck') {
    ctx.save()
    ctx.rotate(-.55)
    polygon(ctx, [point(-110, -26), point(-66, -47), point(48, -42), point(95, -8), point(54, 34), point(-62, 29)], '#202c2d')
    stroke(ctx, [point(-110, -26), point(-66, -47), point(48, -42), point(95, -8), point(53, 33)], '#9d8b6c82', 3)
    for (let i = -63; i <= 59; i += 19) {
      stroke(ctx, [point(i, -34), point(i + 12, -11), point(i + 15, 25)], '#9f8a5d57', 4)
    }
    stroke(ctx, [point(-13, -2), point(49, -75), point(108, -96)], '#9f8a5d67', 5)
    ctx.restore()
  }
  if (terrain === 'reef' || terrain === 'bank') {
    for (let i = 0; i < 18; i++) {
      const dx = Math.cos(i * 2.65) * (18 + (i * 37) % 161)
      const dy = Math.sin(i * 2.65) * (18 + (i * 19) % 112)
      ctx.save()
      ctx.translate(dx, dy)
      const size = .38 + ((i * 22) % 72) / 100
      ctx.scale(size, size)
      polygon(ctx, [point(-29, 4), point(-14, -14), point(7, -22), point(28, -8), point(24, 14), point(0, 18)],
        terrain === 'reef' ? '#344849' : '#252f3b')
      polygon(ctx, [point(-29, 4), point(-14, -14), point(7, -22), point(28, -8), point(1, -5)],
        terrain === 'reef' ? '#687d70a0' : '#56617c80')
      ctx.restore()
    }
  }
  if (terrain === 'trench') {
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(-190 + i * 27, 95 + i * 8)
      ctx.bezierCurveTo(-104 + i * 27, -20, 28 + i * 21, 56, 105 + i * 22, -97)
      ctx.strokeStyle = i % 2 ? '#70839630' : '#98a4b322'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
  ctx.restore()
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}


function smoothStep(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

/** Soft depth bands: color and wave texture change gradually, never at a hard border. */
function paintSeaZones(ctx: CanvasRenderingContext2D, tile: TerrainTile) {
  // Avoid rectangular tile fills: zone identity is carried by continuous, coast-following wave strokes.
  const step = 76
  for (let x = Math.floor(tile.x / step) * step; x < tile.x + tile.width + step; x += step) {
    const shore = coastAt(x + step / 2)
    for (let y = Math.ceil(Math.max(tile.y, shore + 90) / step) * step; y < tile.y + tile.height; y += step) {
      const distance = y - shore
      const open = smoothStep((distance - 1450) / 1100)
      const far = smoothStep((distance - 3550) / 1250)
      const openAlpha = open * (1 - far)
      const farAlpha = far
      const phase = Math.sin((x * .0017) + (y * .0009))
      const irregular = Math.sin((x + y * .37) / (farAlpha > .2 ? 88 : 124)) * 5
      if (openAlpha > .06 || farAlpha > .06) {
        ctx.beginPath()
        ctx.moveTo(x - 24, y + 22 + irregular)
        ctx.bezierCurveTo(x + 2, y + 9 + phase * 4, x + 40, y + 36 - irregular, x + 88, y + 18 + phase * 5)
        ctx.strokeStyle = farAlpha > .12
          ? `rgba(143, 164, 183, ${.23 * farAlpha})`
          : `rgba(157, 202, 190, ${.16 * openAlpha})`
        ctx.lineWidth = farAlpha > .12 ? 1.8 : 1.2
        ctx.stroke()
      }
      if (farAlpha > .12) {
        ctx.beginPath()
        ctx.arc(x + 28, y + 30, 12 + 5 * phase, .15, Math.PI * 1.45)
        ctx.strokeStyle = `rgba(93, 120, 151, ${.14 * farAlpha})`
        ctx.lineWidth = 1.4
        ctx.stroke()
      }
    }
  }
}

function paintWaterDetails(ctx: CanvasRenderingContext2D, tile: TerrainTile) {
  const size = 192
  // Detail belongs to world cells so the same wave is drawn across tile edges.
  const left = Math.max(0, Math.floor((tile.x - 56) / size))
  const top = Math.max(0, Math.floor((tile.y - 2) / size))
  const right = Math.ceil((tile.x + tile.width + 2) / size)
  const bottom = Math.ceil((tile.y + tile.height + 10) / size)
  for (let row = top; row < bottom; row++) {
    for (let column = left; column < right; column++) {
      const random = seededRandom(1416 ^ Math.imul(column + 1, 73856093) ^ Math.imul(row + 1, 19349663))
      for (let i = 0; i < 48; i++) {
        const x = (column + random()) * size
        const y = (row + random()) * size
        ctx.fillStyle = i % 3 ? '#a2beb30c' : '#010e1720'
        ctx.fillRect(x, y, 1 + random() * 3, 1)
      }
      for (let i = 0; i < 8; i++) {
        const x = (column + random()) * size
        const y = (row + random()) * size
        const width = 8 + random() * 47
        const rise = 3 + random() * 5
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + width * .55, y - rise, x + width, y)
        ctx.strokeStyle = i % 7 ? '#6e9c9630' : '#9bb5a849'
        ctx.lineWidth = i % 7 ? .8 : 1.2
        ctx.stroke()
      }
    }
  }
}

export function paintWorld(tile: TerrainTile) {
  const surface = document.createElement('canvas')
  surface.width = tile.width
  surface.height = tile.height
  const ctx = surface.getContext('2d')!
  ctx.translate(-tile.x, -tile.y)
  const water = ctx.createLinearGradient(200, 260, 6900, 6450)
  water.addColorStop(0, '#223f40')
  water.addColorStop(.09, '#19363c')
  water.addColorStop(.25, '#112a36')
  water.addColorStop(.64, '#101e2e')
  water.addColorStop(1, '#0b1726')
  ctx.fillStyle = water
  ctx.fillRect(tile.x, tile.y, tile.width, tile.height)
  paintSeaZones(ctx, tile)

  const inside = (x: number, y: number, margin: number) => x > tile.x - margin && x < tile.x + tile.width + margin &&
    y > tile.y - margin && y < tile.y + tile.height + margin
  paintWaterDetails(ctx, tile)

  if (tile.y < coastRenderLimit) {
    const random = seededRandom(1416)
    for (const [offset, color, size] of [[47, '#6c9d8d19', 5], [27, '#7ca29134', 3], [13, '#8eb3a446', 2]] as const) {
      stroke(ctx, coast.map(p => point(p.x, p.y + offset)), color, size)
    }
    const shoreline = coast.map(p => point(p.x, p.y))
    polygon(ctx, [point(0, 0), point(WORLD.width, 0), ...[...shoreline].reverse()], '#273a34')
    polygon(ctx, [point(0, 0), point(WORLD.width, 0), ...[...shoreline].reverse().map(([x, y]) => point(x, y - 24))], '#2e4138')
    stroke(ctx, shoreline, '#759383', 3)
    stroke(ctx, shoreline.map(([x, y]) => point(x, y - 8)), '#435c4e', 6)
    stroke(ctx, coast.map(({ x, y }) => point(x, y - 93)), '#776953', 13)
    stroke(ctx, coast.map(({ x, y }) => point(x, y - 93)), '#595445', 10)
    stroke(ctx, [point(450, 248), point(441, 278), point(443, 345)], '#655b4a', 13)
    for (let i = 0; i < 1080; i++) {
      const x = random() * WORLD.width
      const y = random() * (coastAt(x) - 12)
      const width = 2 + random() * 9
      if (!inside(x, y, 13)) continue
      ctx.fillStyle = i % 3 ? '#a1a28524' : '#14271d47'
      ctx.fillRect(x, y, width, 1.6)
    }

    for (let i = 0; i < 325; i++) {
      const x = random() * WORLD.width
      const y = random() * Math.max(6, coastAt(x) - 142)
      const r = 8 + random() * 18
      if (!inside(x, y, 38)) continue
      dot(ctx, x + 6, y + 7, r, '#162a28a3')
      dot(ctx, x, y, r, i % 3 ? '#354a3d' : '#354638')
      dot(ctx, x - r * .28, y - r * .25, r * .72, i % 3 ? '#405747' : '#3b5142')
    }
    house(ctx, 149, 233, 1.03, '#57584a')
    house(ctx, 265, 185, .93, '#4b5449')
    house(ctx, 360, 267, .81, '#6a5f4e')
    house(ctx, 575, 226, 1.18, '#6a5848')
    house(ctx, 696, 163, .92, '#4c574b')
    house(ctx, 778, 216, .73, '#61594a')
    house(ctx, 935, 130, 1, '#556054')
    house(ctx, 1068, 182, .74, '#4c574b')
    house(ctx, 1255, 99, .92, '#655949')

    ctx.fillStyle = '#10272798'
    ctx.fillRect(423, 346, 44, 112)
    ctx.fillRect(391, 425, 122, 34)
    ctx.fillStyle = '#62523f'
    ctx.fillRect(419, 337, 40, 104)
    ctx.fillRect(390, 421, 119, 29)
    for (let i = 0; i < 11; i++) {
      stroke(ctx, [point(420, 343 + i * 7), point(458, 343 + i * 7)], '#b4996a65')
    }
    for (let x = 398; x < 509; x += 9) stroke(ctx, [point(x, 422), point(x, 449)], '#ad906567')
    ctx.strokeStyle = '#a08259'
    ctx.lineWidth = 1
    ctx.strokeRect(419.5, 337.5, 39, 83)
    ctx.strokeRect(390.5, 421.5, 118, 28)
    for (const [x, y] of [[394, 426], [504, 427], [395, 447], [504, 446], [420, 343], [456, 343]]) {
      dot(ctx, x, y, 4, '#352d29')
      dot(ctx, x - 1, y - 1, 2, '#9c805b')
    }
    lantern(ctx, 438, 347, 67)
    lantern(ctx, 502, 425, 56)
    lantern(ctx, 339, 307, 37)
    lantern(ctx, 611, 268, 36)

  }

  // These rocks distinguish the shallows near the village.
  for (const [x, y, s] of [[1180, 668, 1], [1235, 712, .7], [1249, 752, .55], [904, 732, .72], [1171, 643, .61]]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(s, s)
    polygon(ctx, [point(-25, 3), point(-13, -16), point(4, -21), point(21, -12), point(25, 6), point(9, 12)], '#283e40')
    polygon(ctx, [point(-25, 3), point(-13, -16), point(4, -21), point(17, -12), point(8, -5)], '#617064')
    stroke(ctx, [point(-34, 10), point(-18, 14), point(4, 17), point(28, 11)], '#83a79a80', 2)
    ctx.restore()
  }
  for (const ground of FISHING_GROUNDS) if (inside(ground.x, ground.y, ground.radius * 1.8)) paintFishingGround(ctx, ground)
  return surface
}

export function lightTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 420
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(210, 210, 2, 210, 210, 210)
  glow.addColorStop(0, '#ffd391b8')
  glow.addColorStop(.16, '#ffc56a64')
  glow.addColorStop(.42, '#db9e4d35')
  glow.addColorStop(.69, '#b9884415')
  glow.addColorStop(1, '#e9b26d00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 420, 420)
  return canvas
}

export function boatTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 74
  canvas.height = 110
  const ctx = canvas.getContext('2d')!
  ctx.translate(37, 55)
  function hull(inset: number, color: string, edge: string) {
    ctx.beginPath()
    ctx.moveTo(0, -43 + inset)
    ctx.bezierCurveTo(-23 + inset, -24, -24 + inset, 15, -19 + inset, 34 - inset)
    ctx.quadraticCurveTo(0, 43 - inset, 19 - inset, 34 - inset)
    ctx.bezierCurveTo(24 - inset, 15, 23 - inset, -24, 0, -43 + inset)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = edge
    ctx.stroke()
  }
  hull(0, '#312c26', '#d3ac73')
  hull(5, '#785c3d', '#9f7950')
  for (const x of [-8, 0, 8]) stroke(ctx, [point(0, -29), point(x, -5), point(x, 33)], '#4e3b2a', .9)
  for (const y of [-8, 12, 26]) stroke(ctx, [point(-15, y), point(15, y)], '#bb9364', 3)
  dot(ctx, 0, 6, 8, '#17292d')
  dot(ctx, -1, 4, 4, '#53635a')
  ctx.fillStyle = '#2e3f3d'
  ctx.fillRect(-8, 19, 16, 13)
  ctx.strokeStyle = '#c1a576'
  ctx.strokeRect(-8, 19, 16, 13)
  lantern(ctx, 0, -24, 22)
  return canvas
}

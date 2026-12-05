import Phaser from 'phaser'
import { boatTexture, lightTexture, paintWorld } from './art'
import { HAZARDS, DISCOVERIES } from './world'
import { FISH, FISHING_GROUNDS, lanternSight, LIGHT_SECONDS, Night, readProgress, TOP_SPEED, WORLD, coastAt } from './game'
import { terrainRange, terrainTile } from './terrain'
import { Interface } from './ui'
import { LanternVisibility } from './visibility'
import './style.css'

const night = new Night()
try {
  Object.assign(night, readProgress(window.localStorage))
} catch {
  // The game still runs where the browser blocks persistent storage.
}

function smoothBand(value: number, center: number, width: number) {
  const t = Math.max(0, Math.min(1, (value - (center - width / 2)) / width))
  return t * t * (3 - 2 * t)
}

const ui = new Interface(night, () => {
  const { order, money, landed, discoveries, artifacts, artifactStock, hull } = night
  try {
    window.localStorage.setItem('lantern-night-v1', JSON.stringify({ order, money, landed, discoveries, artifacts, artifactStock, hull }))
  } catch {
    // Progress can still be used throughout the current page session.
  }
})

class Water extends Phaser.Scene {
  private position = { x: 490, y: 407 }
  private ripples!: Phaser.GameObjects.Graphics
  private worldMarks!: Phaser.GameObjects.Graphics
  private glow!: Phaser.GameObjects.Image
  private boat!: Phaser.GameObjects.Image
  private terrainBounds: ReturnType<typeof terrainRange> | undefined
  private terrain = new Map<string, { column: number; row: number; image: Phaser.GameObjects.Image }>()
  private visibility = new LanternVisibility()
  private timePassed = 0
  private wasHidden = false
  private flickerTimer = 19 + Math.random() * 11
  private flickerRemaining = 0
  private flickerElapsed = 0
  private flickerDuration = .9
  private flickerPulses = 3

  constructor() {
    super('water')
  }

  create() {
    this.textures.addCanvas('boat', boatTexture())
    this.textures.addCanvas('lantern-glow', lightTexture())
    this.glow = this.add.image(0, 0, 'lantern-glow').setAlpha(.82)
    this.ripples = this.add.graphics()
    this.worldMarks = this.add.graphics().setDepth(-.2)
    this.boat = this.add.image(night.boat.x, night.boat.y, 'boat').setScale(.78)
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height)
    this.resize()
    this.scale.on('resize', this.resize, this)
  }

  private resize() {
    const camera = this.cameras.main
    camera.setZoom(Math.min(1.16, Math.max(.66, camera.width / 1000)))
    camera.centerOn(this.position.x, this.position.y)
    this.loadTerrain(camera, camera.clampX(camera.scrollX), camera.clampY(camera.scrollY))
  }

  private loadTerrain(camera: Phaser.Cameras.Scene2D.Camera, scrollX: number, scrollY: number) {
    const left = scrollX + (camera.width - camera.width / camera.zoom) / 2
    const top = scrollY + (camera.height - camera.height / camera.zoom) / 2
    const range = terrainRange({ left, top, right: left + camera.width / camera.zoom,
      bottom: top + camera.height / camera.zoom }, WORLD)
    const previous = this.terrainBounds
    if (previous && range.left === previous.left && range.top === previous.top &&
        range.right === previous.right && range.bottom === previous.bottom) return
    this.terrainBounds = range

    for (const [key, tile] of this.terrain) {
      if (tile.column < range.left || tile.column > range.right || tile.row < range.top || tile.row > range.bottom) {
        tile.image.destroy()
        this.textures.remove(key)
        this.terrain.delete(key)
      }
    }
    for (let row = range.top; row <= range.bottom; row++) {
      for (let column = range.left; column <= range.right; column++) {
        const key = 'shore-' + column + '-' + row
        if (this.terrain.has(key)) continue
        const tile = terrainTile(column, row, WORLD)
        this.textures.addCanvas(key, paintWorld(tile))
        const image = this.add.image(tile.x, tile.y, key).setOrigin(0).setDepth(-1)
        this.terrain.set(key, { column, row, image })
      }
    }
  }

  update(_now: number, delta: number) {
    if (document.hidden) {
      this.wasHidden = true
      return
    }
    const dt = this.wasHidden ? 0 : Math.min(delta / 1000, .12)
    this.wasHidden = false
    this.timePassed += dt
    this.flickerTimer -= dt
    if (this.flickerTimer <= 0 && this.flickerRemaining <= 0) {
      // A brief cluster of 2–3 soft dips, rather than one near-black blackout.
      this.flickerDuration = .78 + Math.random() * .28
      this.flickerRemaining = this.flickerDuration
      this.flickerElapsed = 0
      this.flickerPulses = 2 + Math.floor(Math.random() * 2)
      this.flickerTimer = 19 + Math.random() * 11
    }
    if (this.flickerRemaining > 0) {
      this.flickerElapsed += dt
      this.flickerRemaining = Math.max(0, this.flickerRemaining - dt)
    }
    const { horizontal, vertical, held } = ui.motion()
    night.update(dt, horizontal, vertical, held)
    this.draw(dt)
    ui.tick()
  }

  private draw(dt: number) {
    const { boat, phase } = night
    const onLand = phase === 'intro' || phase === 'village'
    const easing = 1 - Math.exp(-3.8 * dt)
    const forwardX = Math.sin(boat.angle)
    const forwardY = -Math.cos(boat.angle)
    const lookAhead = lanternSight(night.light).forward * .22
    const aimX = onLand ? 490 : boat.x + forwardX * lookAhead + boat.vx * .14
    const aimY = onLand ? 407 : boat.y + forwardY * lookAhead * .84 + boat.vy * .14 + 34
    this.position.x += (aimX - this.position.x) * easing
    this.position.y += (aimY - this.position.y) * easing
    const camera = this.cameras.main
    camera.centerOn(this.position.x, this.position.y)

    const bob = Math.sin(this.timePassed * 2.3) * 2
    const bowX = boat.x + forwardX * 18
    const bowY = boat.y + forwardY * 18
    this.boat.setPosition(boat.x, boat.y + bob).setRotation(boat.angle)
    const level = onLand ? .8 : night.light / LIGHT_SECONDS
    const flickerEnvelope = this.flickerRemaining > 0
      ? Math.pow(Math.max(0, Math.sin((this.flickerElapsed / this.flickerDuration) * Math.PI * this.flickerPulses)), 2)
      : 0
    const flicker = (night.light <= 12 ? .61 + Math.sin(this.timePassed * 22) * .16 : .94) * (1 - .48 * flickerEnvelope)
    this.glow.setVisible(phase !== 'lost').setPosition(bowX, bowY + bob)
      .setScale(.34 + .54 * level).setAlpha((.37 + .53 * level) * flicker)
    const halfWidth = camera.width / 2
    const halfHeight = camera.height / 2
    const scrollX = camera.clampX(camera.scrollX)
    const scrollY = camera.clampY(camera.scrollY)
    this.loadTerrain(camera, scrollX, scrollY)
    const screenX = halfWidth + (boat.x - scrollX - halfWidth) * camera.zoom
    const screenY = halfHeight + (boat.y + bob - scrollY - halfHeight) * camera.zoom
    const coastDistance = boat.y - coastAt(boat.x)
    const farBlend = smoothBand(coastDistance, 4100, 620)
    const flickerLight = night.light * (1 - .24 * flickerEnvelope)
    this.visibility.draw(camera.width, camera.height, screenX, screenY, boat.angle, camera.zoom, onLand ? undefined : flickerLight, farBlend)

    const g = this.ripples
    g.clear()
    const pulse = (this.timePassed * .58) % 1
    if (night.atSea) this.drawSplashes(g)
    this.drawWake(g)
    this.drawWorldMarks()

    const castTarget = night.castTarget
    if (castTarget) {
      const floatX = castTarget.x
      const floatY = castTarget.y + (phase === 'bite' ? Math.sin(this.timePassed * 15) * 5 : bob)
      g.lineStyle(1.2, 0xd1cbb0, .9)
      g.beginPath()
      g.moveTo(bowX, bowY)
      for (let step = 1; step <= 12; step++) {
        const t = step / 12
        g.lineTo(bowX + (floatX - bowX) * t, bowY + (floatY - bowY) * t - Math.sin(t * Math.PI) * 15)
      }
      g.strokePath()
      const rare = night.hookedFish && FISH[night.hookedFish].difficulty === 'legendary'
      g.fillStyle(rare ? 0xe7b2fc : phase === 'bite' ? 0xffaa8e : 0xf5cd93, 1)
      g.fillCircle(floatX, floatY, phase === 'bite' ? 5 : 3.5)
      g.lineStyle(1.1, 0xd2e4ca, .48 - pulse * .34)
      g.strokeEllipse(floatX, floatY, 13 + 30 * pulse, 7 + 17 * pulse)
    }
  }

  private drawWorldMarks() {
    const b = night.boat
    const g = this.worldMarks
    g.clear()
    if (!night.atSea) return
    for (const item of HAZARDS) {
      if (Math.hypot(item.x - b.x, item.y - b.y) > 720) continue
      const color = item.kind === 'monster' ? 0x80506c : item.kind === 'wave' ? 0x8db6b4 : 0x9a8b76
      g.lineStyle(2, color, .62)
      if (item.kind === 'rock') {
        g.fillStyle(0x39464a, .84); g.fillTriangle(item.x-58,item.y+34,item.x,item.y-58,item.x+62,item.y+34)
        g.strokeTriangle(item.x-58,item.y+34,item.x,item.y-58,item.x+62,item.y+34)
      } else if (item.kind === 'wreck') {
        g.lineBetween(item.x-65,item.y-31,item.x+58,item.y+40); g.lineBetween(item.x-48,item.y+48,item.x+39,item.y-51)
        g.strokeCircle(item.x,item.y,78)
      } else if (item.kind === 'wave') {
        g.strokeEllipse(item.x,item.y,330,142); g.strokeEllipse(item.x,item.y,220,88); g.strokeEllipse(item.x,item.y,120,48)
      } else {
        g.strokeCircle(item.x,item.y,82); g.strokeEllipse(item.x,item.y,142,46)
        g.lineBetween(item.x-42,item.y-18,item.x+42,item.y+18)
      }
    }
    for (const item of DISCOVERIES) {
      if ((item.kind === 'letter' ? night.discoveries.includes(item.id) : night.artifacts.includes(item.id) || night.hold.some(cargo => cargo.kind === `artifact:${item.id}`)) || Math.hypot(item.x-b.x,item.y-b.y)>620) continue
      g.fillStyle(item.rare ? 0xc49b65 : 0x9eb7a7, .7)
      g.fillCircle(item.x,item.y, item.rare ? 8 : 6)
      g.lineStyle(1.5,item.rare ? 0xe7c98a : 0xc3d2c2,.72)
      g.strokeCircle(item.x,item.y,item.rare ? 16 : 12)
    }
  }

  private drawSplashes(graphics: Phaser.GameObjects.Graphics) {
    const boat = night.boat
    for (const [index, ground] of FISHING_GROUNDS.entries()) {
      if (Math.hypot(boat.x - ground.x, boat.y - ground.y) > ground.radius + 510) continue
      for (let i = 0; i < 5; i++) {
        const clock = this.timePassed * .64 + i * .46 + index * .77
        const progress = clock % 1
        if (progress > .51) continue
        const age = progress / .51
        const angle = i * 2.4 + Math.floor(clock) * .83
        const distance = ground.radius * (.14 + i * .14)
        const x = ground.x + Math.cos(angle) * distance
        const y = ground.y + Math.sin(angle) * distance * .76
        graphics.lineStyle(1.35, 0xb1d1c5, (1 - age) * .66)
        graphics.strokeEllipse(x, y, 7 + age * 36, 4 + age * 17)
        if (age < .28) {
          graphics.fillStyle(0xd1e5d4, (1 - age * 3) * .86)
          graphics.fillCircle(x - 4, y - 4 - age * 14, 1.7)
          graphics.fillCircle(x + 3, y - 7 - age * 9, 1.2)
        }
      }
    }
  }

  private drawWake(graphics: Phaser.GameObjects.Graphics) {
    const b = night.boat
    if (night.phase === 'lost') return
    const speed = Math.hypot(b.vx, b.vy) / TOP_SPEED
    if (speed < .07) {
      graphics.lineStyle(1, 0x91bfb2, .16)
      graphics.strokeEllipse(b.x, b.y + 7, 80 + Math.sin(this.timePassed * 2) * 5, 39)
      return
    }
    const aftX = -Math.sin(b.angle)
    const aftY = Math.cos(b.angle)
    const crossX = aftY
    const crossY = -aftX
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const offset = 18 + (i + (this.timePassed * 10) % 1) * 7.5
        const span = side * (14 + i * 2.6)
        const x = b.x + aftX * offset + crossX * span
        const y = b.y + aftY * offset + crossY * span
        graphics.lineStyle(1.2, 0xbad1ba, (1 - i / 10) * speed * .68)
        graphics.lineBetween(x, y, x + aftX * 9 + crossX * side * 3, y + aftY * 9 + crossY * side * 3)
      }
    }
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#102733',
  parent: 'bay',
  scene: [Water],
  scale: { mode: Phaser.Scale.RESIZE, width: 1100, height: 620 },
  banner: false,
})

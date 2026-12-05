import { coast, DOCK, FISHING_GROUNDS, type Point, WORLD } from './game'
import { HAZARDS } from './world'

const svgNamespace = 'http://www.w3.org/2000/svg'
const CHART_CELL = 145

function locate(node: HTMLElement, point: Point) {
  node.style.left = 100 * point.x / WORLD.width + '%'
  node.style.top = 100 * point.y / WORLD.height + '%'
}

export class SeaChart {
  private root = document.querySelector<HTMLElement>('#chart')!
  private closeButton = this.root.querySelector<HTMLButtonElement>('#chart-close')!
  private dockButton = this.root.querySelector<HTMLButtonElement>('#chart-dock')!
  private dockPin = this.root.querySelector<HTMLButtonElement>('#chart-dock-pin')!
  private diagram = this.root.querySelector<HTMLElement>('#chart-water')!
  private routeLine = this.root.querySelector<SVGLineElement>('#chart-route')!
  private boatMarker = this.root.querySelector<HTMLElement>('#chart-boat')!
  private explored = this.root.querySelector<SVGGElement>('#chart-explored')!
  private covered = this.root.parentElement!.querySelectorAll<HTMLElement>('.hud, #side, #touch-steer, #command')
  private visited = new Set<string>()
  private revealed = new Set<string>()
  private known = new Map<string, HTMLElement>()

  constructor(setCourseHome: () => void, close: () => void) {
    this.closeButton.addEventListener('click', close)
    for (const button of [this.dockButton, this.dockPin]) button.addEventListener('click', setCourseHome)
    locate(this.dockPin, DOCK)
    const map = this.diagram.querySelector('svg')!
    map.setAttribute('viewBox', `0 0 ${WORLD.width} ${WORLD.height}`)
    for (const node of map.querySelectorAll('#chart-mask, #chart-survey-water')) {
      node.setAttribute('width', String(WORLD.width))
      node.setAttribute('height', String(WORLD.height))
    }
    const survey = map.querySelector('#chart-survey')!
    const land = document.createElementNS(svgNamespace, 'path')
    const shoreline = coast.map(point => point.x + ' ' + point.y).join(' L')
    land.setAttribute('d', 'M0 0H' + WORLD.width + ' L' + coast.slice().reverse().map(point => point.x + ' ' + point.y).join(' L') + 'Z')
    land.setAttribute('class', 'chart-land')
    const wash = document.createElementNS(svgNamespace, 'path')
    wash.setAttribute('d', 'M' + shoreline)
    wash.setAttribute('class', 'chart-coast')

    // Soft, coast-following zone washes, clipped by the explored-area mask.
    const zones = document.createElementNS(svgNamespace, 'g')
    zones.setAttribute('class', 'chart-zone-washes')
    const offsetPath = (offset: number) => coast.map(point => ({ x: point.x, y: point.y + offset }))
    const upperOpen = offsetPath(1250), lowerOpen = offsetPath(4650)
    const openBand = document.createElementNS(svgNamespace, 'path')
    openBand.setAttribute('d', 'M' + upperOpen.map(point => `${point.x} ${point.y}`).join(' L') + ' L' + lowerOpen.slice().reverse().map(point => `${point.x} ${point.y}`).join(' L') + ' Z')
    openBand.setAttribute('class', 'chart-zone-open')
    const farEdge = offsetPath(3550)
    const farBand = document.createElementNS(svgNamespace, 'path')
    farBand.setAttribute('d', 'M' + farEdge.map(point => `${point.x} ${point.y}`).join(' L') + ` L${WORLD.width} ${WORLD.height} L0 ${WORLD.height} Z`)
    farBand.setAttribute('class', 'chart-zone-far')
    zones.append(openBand, farBand)
    survey.append(zones, land, wash)

    for (const dx of [-CHART_CELL, 0, CHART_CELL]) {
      this.observe({ x: DOCK.x + dx, y: DOCK.y - CHART_CELL })
      this.observe({ x: DOCK.x + dx, y: DOCK.y })
    }
  }

  get isOpen() { return !this.root.hidden }

  show() {
    this.root.hidden = false
    for (const node of this.covered) node.inert = true
    this.closeButton.focus({ preventScroll: true })
  }

  hide() {
    this.root.hidden = true
    for (const node of this.covered) node.inert = false
  }

  observe(position: Point) {
    const x = Math.floor(position.x / CHART_CELL) * CHART_CELL
    const y = Math.floor(position.y / CHART_CELL) * CHART_CELL
    const key = x + ':' + y
    if (this.visited.has(key)) return
    this.visited.add(key)
    const cell = document.createElementNS(svgNamespace, 'rect')
    cell.setAttribute('x', String(x)); cell.setAttribute('y', String(y))
    cell.setAttribute('width', String(CHART_CELL)); cell.setAttribute('height', String(CHART_CELL))
    this.explored.append(cell)
  }

  private addMark(id: string, point: Point, glyph: string, label: string, kind: string) {
    if (this.known.has(id)) return
    const mark = document.createElement('span')
    mark.className = `chart-mark ${kind}`
    mark.textContent = glyph
    mark.title = label
    mark.setAttribute('aria-label', label)
    locate(mark, point)
    this.diagram.append(mark)
    this.known.set(id, mark)
  }

  private revealNearby(position: Point) {
    for (const hazard of HAZARDS) {
      if (this.revealed.has(hazard.id) || Math.hypot(hazard.x - position.x, hazard.y - position.y) > hazard.radius + 250) continue
      const glyph = hazard.kind === 'rock' ? '▲' : hazard.kind === 'wreck' ? '⚓' : hazard.kind === 'wave' ? '≋' : '◉'
      const label = hazard.kind === 'rock' ? 'Скалы' : hazard.kind === 'wreck' ? 'Обломки корабля' : hazard.kind === 'wave' ? 'Опасные волны' : 'Зона чудовища'
      this.revealed.add(hazard.id)
      this.addMark(hazard.id, hazard, glyph, label, 'hazard')
    }
    for (const ground of FISHING_GROUNDS) {
      if (this.revealed.has(ground.id) || Math.hypot(ground.x - position.x, ground.y - position.y) > ground.radius + 180) continue
      this.revealed.add(ground.id)
      this.addMark(ground.id, ground, '⌁', 'Место ловли рыбы', 'fishing')
    }
  }

  update(boat: Point & { angle: number }, headingHome: boolean, atSea: boolean) {
    if (atSea) this.revealNearby(boat)
    locate(this.boatMarker, boat)
    this.boatMarker.hidden = Math.hypot(boat.x - DOCK.x, boat.y - DOCK.y) < 52
    this.boatMarker.style.setProperty('--angle', boat.angle + 'rad')
    this.routeLine.setAttribute('visibility', headingHome && atSea ? 'visible' : 'hidden')
    this.routeLine.setAttribute('x1', String(boat.x)); this.routeLine.setAttribute('y1', String(boat.y))
    this.routeLine.setAttribute('x2', String(DOCK.x)); this.routeLine.setAttribute('y2', String(DOCK.y))
    this.dockButton.disabled = this.dockPin.disabled = !atSea
  }
}

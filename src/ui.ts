import { SeaChart } from './chart'
import { DISCOVERIES } from './world'
import { canPlace, cargoName, cargoPrice, cargoSize, DOCK, firstFit, FISH, HOLD_COLS, HOLD_ROWS, LIGHT_SECONDS, type CargoKind, type FishKind, type Night } from './game'

type Panel = 'board' | 'mira' | 'shop' | 'hold' | 'journal' | 'tutorial'
type Action = { text: string; kind?: 'primary' | 'danger'; key?: string } &
  ({ run: () => void; held?: false } | { held: true })
type Copy = { title: string; text: string; speaker?: string; actions?: Action[] }
const MIRA = 'Мира · смотрительница причала'

const glyphs = {
  pin: '<path d="M20 10c0 4-8 9-8 9s-8-5-8-9a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.4"/>',
  lamp: '<path d="M8 5h8M9 5l-2 5v8h10v-8l-2-5M7 13h10m-5 0v5M10 5V3h4v2M7 21h10"/>',
  crate: '<path d="M4 6h16v13H4zM4 10h16M8 6v13m8-13v13"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  cod: '<path d="M3 12c6-6 11-6 15-2l3-3v10l-3-3c-4 4-9 4-15-2Z"/><path d="M11 8l2-3 3 4"/><circle cx="8" cy="11" r=".5"/>',
  perch: '<path d="M4 12c4-7 10-8 14-2l3-3v10l-3-3c-4 6-10 5-14-2Z"/><path d="M12 8v8m3-6v4"/><circle cx="8" cy="11" r=".5"/>',
  flatfish: '<path d="M2 12c5-8 13-8 16-2l3-3v10l-3-3C15 20 7 20 2 12Z"/><circle cx="7" cy="10" r=".6"/><circle cx="10" cy="9" r=".6"/>',
  eel: '<path d="M3 15c3-7 6-8 9-3s5 6 9-2M3 12c3-7 7-7 11-2 3 4 5 2 7 0"/>',
  angler: '<path d="M3 13c2-6 9-6 15-3l3-3v10l-3-3C11 19 5 18 3 13Zm7-5c0-4-3-5-5-3"/><circle cx="5" cy="5" r="1"/><circle cx="7" cy="12" r=".6"/>',
}
const fishGlyphs = { cod: 'cod', perch: 'perch', flounder: 'flatfish', mackerel: 'cod',
  eel: 'eel', seaBass: 'perch', halibut: 'flatfish', angler: 'angler', ghostEel: 'eel', moonAngler: 'angler' } as const

function icon(name: keyof typeof glyphs, size = 16) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="' + size + '" height="' + size +
    '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">' +
    glyphs[name] + '</svg>'
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export class Interface {
  private panel: Panel | undefined
  private returning = false
  private stateSignature = ''
  private seconds = -1
  private savedDiscoveries = -1
  private savedArtifacts = -1
  private savedArtifactStock = -1
  private savedHull = -1
  private side = el('side')
  private actions = el('actions')
  private route = el('route')
  private lamp = el('lamp')
  private lightFill = el('light-level')
  private hullFill = el('hull-level')
  private hullValue = el('hull-value')
  private hullChip = el('hull-chip')
  private holdButton = el('hold-toggle')
  private mapButton = el('map-toggle')
  private journalButton = el<HTMLButtonElement>('journal-toggle')
  private tutorialButton = el<HTMLButtonElement>('tutorial-toggle')
  private artifactStockButton = el<HTMLButtonElement>('artifact-stock')
  private chart: SeaChart
  private steering = el('touch-steer')
  private tension: { target: HTMLElement; pointer: HTMLElement; progress: HTMLElement; words: HTMLElement } | undefined
  private keys = new Set<string>()
  private touch = new Map<number, string>()
  private heldPointers = new Set<number>()

  constructor(private night: Night, private save: () => void) {
    el('pin').innerHTML = icon('pin')
    el('lamp-icon').innerHTML = icon('lamp')
    el('hold-icon').innerHTML = icon('crate')
    el('coin-icon').innerHTML = icon('coin')
    el('map-icon').innerHTML = icon('map')
    this.chart = new SeaChart(() => this.headHome(), () => this.closeChart())
    this.mapButton.addEventListener('click', () => this.toggleChart())
    this.journalButton.addEventListener('click', () => this.open(this.panel === 'journal' ? undefined : 'journal'))
    this.tutorialButton.addEventListener('click', () => this.open(this.panel === 'tutorial' ? undefined : 'tutorial'))
    this.artifactStockButton.addEventListener('click', () => this.open(this.panel === 'shop' ? undefined : 'shop'))
    this.holdButton.addEventListener('click', () => this.toggleHold())
    window.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.release())
    document.addEventListener('visibilitychange', () => this.release())
    window.addEventListener('pointerup', e => this.releasePointer(e.pointerId))
    window.addEventListener('pointercancel', e => this.releasePointer(e.pointerId))

    for (const button of this.steering.querySelectorAll<HTMLButtonElement>('button')) {
      button.addEventListener('pointerdown', e => {
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        button.classList.add('active')
        this.touch.set(e.pointerId, button.dataset.steer!)
      })
      button.addEventListener('lostpointercapture', e => this.releasePointer(e.pointerId))
    }
    this.refresh()
  }

  motion() {
    if (this.chart.isOpen) return { horizontal: 0, vertical: 0, held: false }
    const key = (...codes: string[]) => codes.some(code => this.keys.has(code))
    const touch = [...this.touch.values()]
    const horizontal = Number(key('KeyD', 'ArrowRight') || touch.includes('right')) -
      Number(key('KeyA', 'ArrowLeft') || touch.includes('left'))
    const vertical = Number(key('KeyS', 'ArrowDown') || touch.includes('down')) -
      Number(key('KeyW', 'ArrowUp') || touch.includes('up'))
    return { horizontal, vertical, held: key('Space') || this.heldPointers.size > 0 }
  }

  private release() {
    this.keys.clear()
    this.touch.clear()
    this.heldPointers.clear()
    this.steering.querySelectorAll('.active').forEach(node => node.classList.remove('active'))
    this.actions.querySelectorAll('.held').forEach(node => node.classList.remove('held'))
  }

  private releasePointer(id: number) {
    const direction = this.touch.get(id)
    this.touch.delete(id)
    if (direction && ![...this.touch.values()].includes(direction)) {
      this.steering.querySelector('[data-steer=' + direction + ']')?.classList.remove('active')
    }
    this.heldPointers.delete(id)
    if (!this.heldPointers.size) this.actions.querySelector('.held')?.classList.remove('held')
  }

  private keyDown = (event: KeyboardEvent) => {
    const n = this.night
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const code = event.code
    if (!event.repeat && code === 'KeyM' && !this.mapButton.hidden) {
      this.toggleChart()
      return
    }
    if (this.chart.isOpen) {
      if (code === 'Escape' && !event.repeat) this.closeChart()
      return
    }
    if (n.atSea && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) event.preventDefault()
    this.keys.add(code)
    if (event.repeat) return
    if (code === 'Escape' && this.panel) this.open()
    if (!n.atSea) return
    if (code === 'KeyI') this.toggleHold()
    if (code === 'KeyE') {
      if (n.phase === 'sailing' && n.nearDock) this.dock()
      else if (n.phase === 'sailing') this.cast()
      else if (n.phase === 'bite') this.hook()
    }
    if (code === 'Space') {
      if (n.phase === 'sailing') this.cast()
      else if (n.phase === 'bite') this.hook()
    }
  }

  private button(action: Action) {
    const node = element('button', 'action' + (action.kind ? ' ' + action.kind : ''), action.text)
    node.type = 'button'
    if (action.key) node.append(element('span', 'shortcut', action.key))
    if (action.held) {
      node.addEventListener('pointerdown', e => {
        e.preventDefault()
        node.setPointerCapture(e.pointerId)
        this.heldPointers.add(e.pointerId)
        node.classList.add('held')
      })
      node.addEventListener('lostpointercapture', e => this.releasePointer(e.pointerId))
      node.addEventListener('keydown', e => {
        if (e.code === 'Enter') {
          e.preventDefault()
          this.keys.add('Space')
        }
      })
      node.addEventListener('keyup', e => {
        if (e.code === 'Enter') this.keys.delete('Space')
      })
      node.addEventListener('blur', () => this.keys.delete('Space'))
    } else {
      node.addEventListener('click', action.run)
    }
    return node
  }

  private open(panel?: Panel) {
    this.panel = panel
    this.refresh()
  }

  private get headingHome() {
    return this.night.atSea && (this.returning || this.night.light <= 12)
  }

  private toggleChart() {
    if (this.chart.isOpen) {
      this.closeChart()
      return
    }
    this.release()
    this.chart.update(this.night.boat, this.headingHome, this.night.atSea)
    this.chart.show()
    this.mapButton.setAttribute('aria-expanded', 'true')
  }

  private closeChart(returnFocus = true) {
    this.chart.hide()
    this.mapButton.setAttribute('aria-expanded', 'false')
    if (returnFocus) this.mapButton.focus({ preventScroll: true })
  }

  private headHome() {
    this.returning = true
    this.night.message = ''
    if (this.chart.isOpen) this.closeChart()
    this.refresh()
  }

  private toggleHold() {
    if (this.night.phase !== 'sailing') return
    this.open(this.panel === 'hold' ? undefined : 'hold')
  }

  private depart() {
    if (!this.night.depart()) return
    this.returning = false
    this.open()
  }

  private dock() {
    if (!this.night.dock()) return
    this.returning = false
    this.save()
    this.open()
  }

  private cast() {
    this.night.cast()
    this.open()
  }

  private hook() {
    this.night.hook()
    this.refresh()
  }

  private message(text: string) {
    this.night.message = text
    el('announcement').textContent = text
  }

  private accept() {
    if (!this.night.accept()) return
    this.save()
    this.message('Заказ принят. Треска часто клюёт недалеко от берега.')
    this.open()
  }

  private sell(kind: FishKind) {
    if (!this.night.sell(kind)) return
    this.save()
    this.message('Продано: ' + FISH[kind].name.toLowerCase() + '. +' + FISH[kind].price + ' монет.')
    this.refresh()
  }

  private repair() {
    if (!this.night.repair()) { this.message('Недостаточно монет для ремонта.'); return }
    this.save()
    this.message('Лодка отремонтирована. Корпус восстановлен до 100%.')
    this.refresh()
  }

  private sellArtifact(id: string) {
    const price = cargoPrice(('artifact:' + id) as CargoKind)
    if (!this.night.sellArtifact(id)) return
    this.save()
    this.message('Продан артефакт. +' + price + ' монет.')
    this.refresh()
  }

  private deliver() {
    if (!this.night.deliver()) return
    this.save()
    this.message('Заказ выполнен. Мира заплатила 12 монет.')
    this.refresh()
  }

  refresh() {
    const n = this.night
    if (n.phase === 'lost') {
      this.panel = undefined
      if (this.chart.isOpen) this.closeChart(false)
    }
    const signature = [n.phase, n.order, n.nearDock && n.phase === 'sailing', n.pending, n.pendingArtifact,
      n.light <= 12, n.hold.length, n.landed.join(','), n.money, n.message, this.panel,
      this.headingHome, n.discoveries.length, n.artifacts.length, n.artifactStock.length, n.hull].join('|')
    if (signature === this.stateSignature) return
    this.stateSignature = signature

    const command = this.content()
    el('speaker').textContent = command.speaker ?? ''
    el('heading').textContent = command.title
    el('copy').textContent = command.text
    this.actions.replaceChildren(...(command.actions ?? []).map(action => this.button(action)))
    const location = n.phase === 'intro' ? 'Старый причал' : n.phase === 'village' ? 'Рыбацкая деревня' :
      n.nearDock && n.phase !== 'lost' ? 'У причала' : 'Открытая вода'
    el('location').textContent = location
    el('viewport').classList.toggle('lost', n.phase === 'lost')
    this.route.hidden = n.phase !== 'sailing' || !this.headingHome
    this.lamp.hidden = !n.atSea && n.phase !== 'lost'
    this.hullChip.hidden = !n.atSea && n.phase !== 'lost'
    this.holdButton.hidden = !n.atSea
    this.holdButton.setAttribute('aria-pressed', String(this.panel === 'hold' || n.phase === 'cargo'))
    this.mapButton.hidden = n.phase !== 'village' && n.phase !== 'sailing'
    this.journalButton.hidden = n.phase === 'intro' || n.phase === 'lost'
    this.tutorialButton.hidden = n.phase === 'lost'
    this.artifactStockButton.hidden = n.phase !== 'village' || n.artifactStock.length === 0
    el('journal-count').textContent = String(n.discoveries.length)
    el('artifact-count').textContent = String(n.artifactStock.length)
    el('hold-count').textContent = String(n.hold.length)
    el('balance').hidden = n.phase !== 'village'
    el('balance-value').textContent = String(n.money)
    this.steering.hidden = n.phase !== 'sailing'
    this.renderSide()
  }

  tick() {
    const n = this.night
    if (n.discoveries.length !== this.savedDiscoveries || n.artifacts.length !== this.savedArtifacts || n.artifactStock.length !== this.savedArtifactStock || n.hull !== this.savedHull) {
      this.savedDiscoveries = n.discoveries.length
      this.savedArtifacts = n.artifacts.length
      this.savedArtifactStock = n.artifactStock.length
      this.savedHull = n.hull
      this.save()
    }
    this.refresh()
    const seconds = Math.ceil(n.light)
    if (seconds !== this.seconds) {
      this.seconds = seconds
      el('clock').textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
      this.lamp.classList.toggle('low', seconds <= 12)
    }
    if (!this.lamp.hidden) this.lightFill.style.transform = 'scaleX(' + n.light / LIGHT_SECONDS + ')'
    if (!this.hullChip.hidden) {
      this.hullFill.style.transform = 'scaleX(' + n.hull / n.maxHull + ')'
      this.hullValue.textContent = Math.ceil(n.hull) + '%'
      this.hullChip.classList.toggle('critical', n.hull <= 30)
    }
    if (!this.route.hidden) {
      const relativeX = DOCK.x - n.boat.x
      const relativeY = DOCK.y - n.boat.y
      const arrow = el('bearing')
      arrow.style.transform = 'rotate(' + (Math.atan2(relativeY, relativeX) + Math.PI / 2) + 'rad)'
      arrow.style.visibility = n.nearDock ? 'hidden' : ''
      el('destination').textContent = n.nearDock ? 'Можно швартоваться' : 'Причал · ≈ ' + n.eta + ' с'
    }
    if (n.atSea) this.chart.observe(n.boat)
    this.chart.update(n.boat, this.headingHome, n.atSea)
    if (this.tension && n.hookedFish) {
      const half = FISH[n.hookedFish].tolerance / 2
      const top = Math.max(0, 1 - n.target - half)
      const bottom = Math.min(1, 1 - n.target + half)
      this.tension.target.style.top = 100 * top + '%'
      this.tension.target.style.height = 100 * (bottom - top) + '%'
      this.tension.pointer.style.top = 100 * (1 - n.marker) + '%'
      this.tension.progress.style.transform = 'scaleX(' + n.progress + ')'
      this.tension.words.textContent = n.slack > 2 ? 'Леска слабеет' : 'Рыба подтягивается'
      this.tension.words.classList.toggle('slack', n.slack > 2)
    }
  }

  private content(): Copy {
    const n = this.night
    switch (n.phase) {
      case 'intro':
        return {
          speaker: MIRA, title: 'Первая ночь',
          text: 'В этих водах можно заработать на новую лодку. Только вернись к причалу, пока горит фонарь.',
          actions: [{ text: 'Сойти на берег', run: () => { n.openVillage(); this.refresh() }, kind: 'primary' }],
        }
      case 'village':
        return this.villageContent()
      case 'sailing': {
        const cast: Action = { text: 'Забросить удочку', run: () => this.cast(), kind: 'primary', key: 'Пробел' }
        if (n.nearDock) return {
          title: n.hold.length ? 'Виден огонь причала' : 'Лодка на воде',
          text: n.message || (n.hold.length ? 'Пришвартуйся, чтобы перенести улов на берег.' : 'Лови прямо здесь или ищи всплески там, куда падает свет фонаря.'),
          actions: n.hold.length
            ? [{ text: 'Пришвартоваться', run: () => this.dock(), key: 'E', kind: 'primary' }, { ...cast, kind: undefined }]
            : [cast, { text: 'Пришвартоваться', run: () => this.dock(), key: 'E' }],
        }
        return {
          title: n.light <= 12 ? 'Свет почти погас' : this.headingHome ? 'Обратный путь' : 'Открытая вода',
          text: n.light <= 12 ? 'Осталось несколько секунд. Стрелка показывает, где причал.' :
            n.message || (this.headingHome ? 'Держи курс по стрелке. Фонарь продолжает гореть.' : 'Забрасывай где угодно. Повторяющиеся всплески выдают места с хорошим клёвом.'),
          actions: this.headingHome ? [cast] : [cast, { text: 'Курс к причалу', run: () => this.headHome() }],
        }
      }
      case 'casting':
        return { title: 'Ждём поклёвку', text: 'Следи за поплавком. Как только он уйдёт под воду, подсекай.' }
      case 'bite':
        return {
          title: n.hookedFish && FISH[n.hookedFish].difficulty === 'legendary' ? 'Поплавок вспыхнул!' : 'Клюёт!',
          text: 'Подсеки, пока рыба держится на крючке.',
          actions: [{ text: 'Подсечь', run: () => this.hook(), key: 'Пробел', kind: 'primary' }],
        }
      case 'reeling':
        return {
          title: 'Вываживание', text: 'Нажимай и отпускай пробел или кнопку, чтобы держать указатель в зелёной зоне.',
          actions: [{ text: 'Удерживать леску', kind: 'primary', held: true }],
        }
      case 'cargo':
        return {
          title: n.pending && FISH[n.pending].difficulty === 'legendary' ? FISH[n.pending].name : 'Улов на борту',
          text: n.pending && !firstFit(n.hold, n.pending) ? 'Для этой рыбы в трюме не хватает места. Её можно отпустить.' :
            'Уложи рыбу в трюм. Пока раскладываешь улов, фонарь продолжает гореть.',
          actions: [{ text: 'Отпустить рыбу', run: () => { n.discard(); this.open() } }],
        }
      case 'lost':
        return {
          title: n.lostBy === 'hull' ? 'Лодка пошла ко дну' : 'Фонарь погас', text: n.lostBy === 'hull' ? 'Корпус не выдержал столкновений. Лодка затонула, а улов остался в глубине.' : 'Щупальца тянутся к лодке из темноты. Рыбак погиб, улов потерян.',
          actions: [
            { text: 'Начать вылазку заново', run: () => this.depart(), kind: 'danger' },
            { text: 'В деревню', run: () => { n.returnToVillage(); this.open() } },
          ],
        }
    }
  }

  private villageContent(): Copy {
    const n = this.night
    const leave = { text: 'К причалу', run: () => this.open() }
    if (this.panel === 'board') return {
      title: 'Доска объявлений', text: 'Здесь жители оставляют просьбы к рыбакам.',
      actions: [{ text: 'Поговорить с Мирой', run: () => this.open('mira'), kind: 'primary' }, leave],
    }
    if (this.panel === 'mira') {
      if (n.order === 'available') return {
        speaker: MIRA, title: 'Треска к утру',
        text: 'Принеси одну треску, заплачу 12 монет. Остальной улов можешь продать в лавке.',
        actions: [{ text: 'Принять заказ', run: () => this.accept(), kind: 'primary' }, leave],
      }
      if (n.order === 'complete') return {
        speaker: MIRA, title: 'Заказ выполнен',
        text: n.message.startsWith('Заказ выполнен') ? 'Спасибо за треску. Вот обещанные 12 монет.' : 'Спасибо за треску, рыбак. Повезло, что ты успел до темноты.',
        actions: [leave],
      }
      const hasCod = n.landed.includes('cod')
      return {
        speaker: MIRA, title: '«Ты вернулся. Как улов?»',
        text: hasCod ? 'Ты привёз треску. Передай её, чтобы получить 12 монет.' : 'Мне всё ещё нужна одна треска. Попробуй забросить удочку недалеко от берега.',
        actions: hasCod ? [{ text: 'Отдать треску', run: () => this.deliver(), kind: 'primary' }, leave] : [leave],
      }
    }
    if (this.panel === 'shop') return {
      title: 'Рыбацкая лавка', text: n.message.startsWith('Продано') ? n.message : 'Выбери рыбу на прилавке, чтобы продать её.',
      actions: [leave],
    }
    return {
      title: 'Рыбацкая деревня',
      text: n.message || (n.landed.length || n.artifactStock.length ? 'Улов и артефакты можно продать в лавке. Корпус лодки: ' + Math.ceil(n.hull) + '%. Ремонт не автоматический.' : 'Можно взять заказ на доске или сразу выйти на воду.'),
      actions: [
        ...(n.hull < n.maxHull ? [{ text: 'Ремонт лодки · ' + n.repairCost + ' монет', run: () => this.repair(), kind: 'primary' as const }] : []),
        { text: 'Отчалить', run: () => this.depart(), kind: 'primary' },
        { text: 'Объявления', run: () => this.open('board') },
        { text: 'Мира', run: () => this.open('mira') },
        { text: 'Лавка', run: () => this.open('shop') },
      ],
    }
  }

  private addHeader(title: string, caption = '', close = false, rare = false) {
    const header = element('div', 'side-header')
    const section = element('div')
    section.append(element('h3', '', title))
    if (caption) section.append(element('p', rare ? 'rare-caption' : '', caption))
    header.append(section)
    if (close) {
      const button = this.button({ text: '×', run: () => this.open() })
      button.classList.add('close')
      button.setAttribute('aria-label', 'Закрыть панель')
      header.append(button)
    }
    this.side.append(header)
  }

  private notice(title: string, text: string, value: string, action?: Action) {
    const row = element('div', 'notice')
    const content = element('div')
    content.append(element('strong', '', title), element('span', '', text))
    row.append(content)
    if (value) row.append(element('strong', 'value', value))
    if (action) row.append(this.button(action))
    return row
  }

  private renderSide() {
    const n = this.night
    this.side.replaceChildren()
    this.side.hidden = false
    this.side.classList.toggle('market', n.phase === 'village' && this.panel === 'shop')
    this.tension = undefined
    if (n.phase === 'cargo' || n.phase === 'sailing' && this.panel === 'hold') {
      this.renderHold()
    } else if (n.phase === 'reeling') {
      this.renderFight()
    } else if (n.phase === 'village' && this.panel === 'shop') {
      this.addHeader('Прилавок', 'Покупатель платит монетами', true)
      const kinds = [...new Set(n.landed)]
      if (!kinds.length && !n.artifactStock.length) this.side.append(element('p', '', 'На берегу пока нет улова или артефактов.'))
      for (const kind of kinds) {
        const count = n.landed.filter(fish => fish === kind).length
        const reserved = kind === 'cod' && count > 0 && n.order === 'accepted'
        const sellable = count - Number(reserved)
        const text = reserved ? '1 для Миры' : FISH[kind].difficulty === 'legendary' ? 'Легендарная рыба' : 'Свободный улов'
        this.side.append(this.notice(FISH[kind].name + ' ×' + count, text, sellable ? '' : '—',
          sellable ? { text: 'Продать · ' + FISH[kind].price, run: () => this.sell(kind), kind: 'primary' } : undefined))
      }
      for (const id of n.artifactStock) {
        const item = DISCOVERIES.find(entry => entry.id === id)
        if (item) this.side.append(this.notice(item.title, 'Уникальный артефакт', '', { text: 'Продать · ' + cargoPrice(('artifact:' + id) as CargoKind), run: () => this.sellArtifact(id), kind: 'primary' }))
      }
    } else if (n.phase === 'village' && this.panel === 'board') {
      this.addHeader('Объявления жителей', '', true)
      const status = n.order === 'available' ? '12 монет' : n.order === 'accepted' ? 'Принят' : 'Выполнен'
      this.side.append(this.notice('Треска к утру', 'Мира · принести одну треску', status))
    } else if (this.panel === 'journal') {
      this.renderJournal()
    } else if (this.panel === 'tutorial') {
      this.addHeader('Обучение', 'Краткая памятка', true)
      for (const line of ['WASD или стрелки — управление лодкой', 'Пробел — забросить удочку / подсечь', 'Во время вываживания удерживай пробел и отпускай его, чтобы держать маркер в зелёной зоне', 'I — открыть трюм; M — карту; E — действие рядом с причалом', 'Записки автоматически попадают в архив. Артефакты занимают 1 ячейку трюма и продаются в деревне.', 'Повреждённую лодку нужно ремонтировать вручную за монеты перед следующей вылазкой.']) this.side.append(element('p', '', line))
    } else if (n.phase === 'village' && this.panel === 'mira') {
      this.addHeader('Треска к утру', '', true)
      const hasCod = n.landed.includes('cod')
      this.side.append(this.notice(n.order === 'complete' ? 'Заказ выполнен' : 'Принести одну треску',
        n.order === 'complete' ? 'Награда получена' : hasCod && n.order === 'accepted' ? 'Треска на берегу' : 'Мелководье', '12 монет'))
    } else {
      this.side.hidden = true
    }
  }

  private renderJournal() {
    const found = new Set(this.night.discoveries)
    const entries = DISCOVERIES.filter(item => item.kind === 'letter' && found.has(item.id))
    this.addHeader('Архив записок', `Записок: ${entries.length}`, true)
    if (!entries.length) {
      this.side.append(element('p', '', 'Пока пусто. Записки автоматически попадают сюда, когда лодка проходит рядом с ними.'))
      return
    }
    for (const item of entries) {
      const row = element('div', 'notice')
      const content = element('div')
      content.append(element('strong', '', item.title), element('span', '', item.lore))
      row.append(content)
      this.side.append(row)
    }
  }

  private renderHold() {
    const n = this.night
    const pending = n.pending
    const pendingArtifact = n.pendingArtifact
    const pendingKind = pendingArtifact ? ('artifact:' + pendingArtifact) as CargoKind : pending
    const rare = pending !== undefined && FISH[pending].difficulty === 'legendary'
    const caption = pendingArtifact ? (DISCOVERIES.find(item => item.id === pendingArtifact)?.title ?? 'Артефакт') + ' · 1 × 1' : pending ? FISH[pending].name + ' · ' + FISH[pending].width + ' × ' + FISH[pending].height : 'Предметов в трюме: ' + n.hold.length
    this.addHeader('Трюм', rare ? caption + ' · Легендарная рыба' : caption, !pending, rare)
    const grid = element('div', 'grid')
    const recommended = pendingKind && firstFit(n.hold, pendingKind)
    for (let y = 0; y < HOLD_ROWS; y++) {
      for (let x = 0; x < HOLD_COLS; x++) {
        const available = pendingKind && canPlace(n.hold, pendingKind, x, y)
        const preferred = recommended && recommended.x === x && recommended.y === y
        const cell = available && !preferred ? element('button', 'cell can-stow') : element('div', 'cell')
        cell.style.gridArea = (y + 1) + ' / ' + (x + 1)
        if (cell instanceof HTMLButtonElement) {
          cell.type = 'button'
          cell.setAttribute('aria-label', (pendingArtifact ? 'Положить артефакт' : 'Положить рыбу') + ': ряд ' + (y + 1) + ', колонка ' + (x + 1))
          cell.addEventListener('click', () => { if (pendingArtifact) n.stowArtifact(x, y); else n.stow(x, y); this.open('hold') })
        }
        grid.append(cell)
      }
    }
    n.hold.forEach((fish, index) => {
      const artifact = fish.kind.startsWith('artifact:')
      const fishKind = fish.kind as FishKind
      const piece = element('button', 'fish-item' + (artifact ? ' artifact-item' : !artifact && FISH[fishKind].difficulty === 'legendary' ? ' legendary' : '')) as HTMLButtonElement
      piece.type = 'button'
      piece.title = artifact ? cargoName(fish.kind) : cargoName(fish.kind) + ' — нажми, чтобы отпустить'
      piece.setAttribute('aria-label', piece.title)
      piece.textContent = artifact ? '✧' : ''
      if (!artifact) piece.innerHTML = icon(fishGlyphs[fishKind], 26)
      if (!artifact) piece.addEventListener('click', () => {
        if (n.discardHoldItem(index)) this.open('hold')
      })
      else piece.disabled = true
      this.placeGridItem(piece, fish.kind, fish.x, fish.y)
      grid.append(piece)
    })
    if (pendingKind && recommended) {
      const piece = element('button', 'fish-item pending' + (rare ? ' legendary' : pendingArtifact ? ' artifact-item' : ''))
      piece.type = 'button'
      piece.setAttribute('aria-label', 'Положить в подсвеченные ячейки')
      if (pendingArtifact) piece.textContent = '✧'
      else piece.innerHTML = icon(fishGlyphs[pending as FishKind], 26)
      this.placeGridItem(piece, pendingKind, recommended.x, recommended.y)
      piece.addEventListener('click', () => { if (pendingArtifact) n.stowArtifact(recommended.x, recommended.y); else n.stow(recommended.x, recommended.y); this.open('hold') })
      grid.append(piece)
    }
    this.side.append(grid)
    if (recommended) this.side.append(element('p', 'grid-help', 'Нажми на подсвеченные ячейки. Рыбу в трюме можно нажать, чтобы отпустить и освободить место.'))
    else if (pendingKind) this.side.append(element('p', 'grid-help', 'Нет свободного места. Нажми на рыбу в трюме, чтобы отпустить её и разместить находку.'))
    else if (n.hold.some(item => !item.kind.startsWith('artifact:'))) this.side.append(element('p', 'grid-help', 'Нажми на рыбу, чтобы отпустить её обратно в море.'))
  }

  private placeGridItem(node: HTMLElement, kind: CargoKind, x: number, y: number) {
    const size = cargoSize(kind)
    node.style.gridArea = (y + 1) + ' / ' + (x + 1) + ' / span ' + size.height + ' / span ' + size.width
  }

  private renderFight() {
    this.addHeader('Натяжение лески')
    const fight = element('div', 'fight')
    const slider = element('div', 'tension')
    const target = element('div', 'target')
    const pointer = element('div', 'pointer')
    slider.append(target, pointer)
    const copy = element('div')
    const meter = element('div', 'meter-track')
    const progress = element('div')
    meter.append(progress)
    const words = element('p')
    copy.append(element('p', '', 'Держи указатель в зелёной зоне'), meter, words)
    fight.append(slider, copy)
    this.side.append(fight)
    this.tension = { target, pointer, progress, words }
  }
}

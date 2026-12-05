type Point = { x: number; y: number }
const WORLD = { width: 9000, height: 6900 }
const shoreline: Point[] = [{x:0,y:337},{x:900,y:238},{x:1800,y:157},{x:2700,y:217},{x:3600,y:163},{x:4500,y:312},{x:5400,y:321},{x:6300,y:270},{x:7200,y:320},{x:8100,y:379},{x:9000,y:239}]
function coastAt(x:number) { const i=shoreline.findIndex(p=>p.x>x); if(i<1)return shoreline.at(-1)!.y; const a=shoreline[i-1],b=shoreline[i]; return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x) }

export type SeaZone = 'safe' | 'open' | 'far'
export type HazardKind = 'rock' | 'wreck' | 'wave' | 'monster'
export type FindKind = 'letter' | 'relic' | 'salvage'
export type Hazard = Point & { id: string; kind: HazardKind; radius: number; damage: number }
export type Discovery = Point & { id: string; kind: FindKind; title: string; lore: string; rare: boolean }

const CELL = 520
function hash(x: number, y: number, salt = 0) {
  let n = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(salt + 1, 3266489917)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function seaZone(point: Point): SeaZone {
  const distance = point.y - coastAt(point.x)
  return distance < 1800 ? 'safe' : distance < 4100 ? 'open' : 'far'
}
export function zoneInfo(point: Point) {
  const zone = seaZone(point)
  return zone === 'safe'
    ? { zone, hazardChance: 0, rareChance: 0, collectionChance: .10, label: 'Прибрежные воды' }
    : zone === 'open'
      ? { zone, hazardChance: .15, rareChance: .15, collectionChance: 0, label: 'Открытая вода' }
      : { zone, hazardChance: .30, rareChance: .20, collectionChance: 0, label: 'Дальние воды' }
}
const lore = [
  ['letter', 'Письмо смотрителя маяка', '«На третью ночь свет погас не от ветра. Что-то огромное заслонило звёзды, а колокол под водой ответил на мой сигнал».'],
  ['relic', 'Осколок чёрного идола', 'Камень холоднее морской воды. На нём вырезаны очертания города, которого нет ни на одной карте.'],
  ['salvage', 'Медный водолазный жетон', 'На жетоне выбито имя экспедиции «Астерион» и дата возвращения, которая ещё не наступила.'],
  ['letter', 'Страница из судового журнала', '«Компас вращается, хотя море спокойно. Матросы слышат под килем пение на языке, которому никто не учил».'],
  ['relic', 'Глаз глубин', 'Мутная линза с вертикальным зрачком. Если смотреть сквозь неё, берег кажется далёким даже рядом с ним.'],
  ['salvage', 'Банка с последним сообщением', '«Не ищите нас у рифа. Мы нашли лестницу, уходящую вниз, туда, где должно быть дно».'],
  ['letter', 'Записка картографа', '«Береговая линия меняется между приливами. Думаю, остров не движется — это мы медленно забываем его форму».'],
  ['relic', 'Серебряная печать ордена', 'Знак братства, поклонявшегося спящему под толщей воды. Внутри печати слышен слабый стук.'],
] as const

const artifactLore = [
  ['relic', 'Кость святого Эльма', 'Пористая кость покрыта солью, но внутри неё слышен тихий гул, похожий на далёкий прибой.'],
  ['salvage', 'Компас экспедиции «Астерион»', 'Стрелка указывает не на север, а на точку под самым глубоким участком моря.'],
  ['relic', 'Осколок чёрного идола', 'На обсидиане вырезан город с башнями, уходящими ниже линии морского дна.'],
  ['salvage', 'Медный водолазный жетон', 'На жетоне выбито имя человека, пропавшего за сорок лет до основания деревни.'],
  ['relic', 'Глаз глубин', 'Мутная линза с вертикальным зрачком. Через неё берег кажется далёким даже рядом с ним.'],
  ['salvage', 'Серебряный ключ от каюты', 'Ключ покрыт ракушками, хотя его бороздки остаются тёплыми на ощупь.'],
  ['relic', 'Печать утонувшего ордена', 'Внутри серебряной печати слышен слабый стук, будто кто-то просится наружу.'],
  ['salvage', 'Карманные часы капитана', 'Стрелки движутся назад и останавливаются каждый раз, когда на небе гаснет звезда.'],
  ['relic', 'Фрагмент звёздного камня', 'Камень не отражает свет фонаря, но отбрасывает тень в противоположную сторону.'],
  ['salvage', 'Банка с последним сообщением', 'Записка внутри заканчивается словами: «Лестница продолжается. Дна нет».'],
  ['relic', 'Маска без лица', 'На внутренней стороне маски проступают черты того, кто смотрит на неё слишком долго.'],
  ['salvage', 'Колокол с затонувшего судна', 'Маленький колокол звучит только под водой, хотя внутри него нет языка.'],
  ] as const

const hazards: Hazard[] = []
const discoveries: Discovery[] = []
let artifactIndex = 0
for (let row = 1; row < Math.ceil(WORLD.height / CELL); row++) {
  for (let col = 0; col < Math.ceil(WORLD.width / CELL); col++) {
    const x = Math.min(WORLD.width - 80, col * CELL + 70 + hash(col, row, 1) * (CELL - 140))
    const y = Math.max(coastAt(x) + 230, row * CELL + 60 + hash(col, row, 2) * (CELL - 120))
    const zone = zoneInfo({ x, y })
    if (zone.hazardChance && hash(col, row, 3) < zone.hazardChance) {
      const kinds: HazardKind[] = ['rock', 'wreck', 'wave', 'monster']
      const kind = kinds[Math.floor(hash(col, row, 4) * kinds.length)]
      hazards.push({ id: `h-${col}-${row}`, x, y, kind, radius: kind === 'wave' ? 205 : kind === 'monster' ? 178 : kind === 'wreck' ? 164 : 152, damage: kind === 'monster' ? 28 : kind === 'wreck' ? 22 : 18 })
    }
    const findChance = zone.zone === 'safe' ? zone.collectionChance : zone.rareChance
    if (hash(col, row, 5) < findChance) {
      const sampled = lore[Math.floor(hash(col, row, 6) * lore.length)]
      const entry = sampled[0] === 'letter' ? sampled : artifactLore[artifactIndex++ % artifactLore.length]
      discoveries.push({ id: `d-${col}-${row}`, x: x + 80, y: y + 65, kind: entry[0], title: entry[1], lore: entry[2], rare: zone.zone !== 'safe' })
    }
  }
}
export const HAZARDS = hazards
export const DISCOVERIES = discoveries.filter((item, index) => item.kind === 'letter' || discoveries.slice(0, index + 1).filter(entry => entry.kind !== 'letter').length <= 12)
export function nearbyHazards(point: Point, radius: number) {
  return HAZARDS.filter(item => Math.hypot(item.x - point.x, item.y - point.y) < radius + item.radius + 100)
}
export function nearbyDiscoveries(point: Point, radius: number) {
  return DISCOVERIES.filter(item => Math.hypot(item.x - point.x, item.y - point.y) < radius + 100)
}

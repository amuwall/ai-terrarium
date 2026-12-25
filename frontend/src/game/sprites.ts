const palette: Record<string, string> = {
  '#': '#423831',
  w: '#fffbe3',
  p: '#fe9c92',
  s: '#d9c5ac',
  o: '#f07a31',
  r: '#d64439',
  y: '#ffd453',
  g: '#78bd38',
  d: '#276044',
  l: '#c1ec50',
  b: '#5bbef1',
  u: '#9975e6',
  t: '#a66b41',
}
const art: Record<string, string> = {
  蜜蜂: '    ##  ##/   #ww##ww#/   #wb#bw#/  ########/ #ty#yy#wy#/#tyy#yy#y##/ #ty#yy#yy#/  ########/   #  #',
  小鸟: '       ###/      #bbb#/     #bw#b#/ #  ##bbbbb#oo/#b##bbbbww#/ #buddbwww#/  ##bbwww#/   ######/    o  o',
  河狸: '      ## ##/     #tt#tt#/    #ttttttt#/ ## #tttt#tt#/##t##tttttss##/#tt##tttsssw#/ ##t#tttsssww/   #tttttts#/    ##tt#t#/      ## ##',
  木坝: ' #ttttttttttt#/#oottttoottttt#/  #ttt#tt#tt#/#ttttotttttott#/  #ttt#tt#tt#/ #ttottttttot#',
  松鼠: ' ###    #/ #oo#  #t#/ #to# #tt##/#to# #ttt#w#/#oo##tttww#/ #tttttw#/  #tttw#/   ## ##',
  兔子: '   ## ##/   #w##w#/   #p##p#/   #wwww#/  #wwwwww#/ #wwwww#w#/##wwwwwpw#/#wwwwwws#/ #swwssw#/  ######',
  狐狸: '     #   #/     ## ##/ #   #o#o#/ #w##ooooo#/ #wo#o#o#o#/  #ooww#ww#/   #oowww#/   #o# #o#/   ##  ##',
  青蛙: '  ##  ##/ #lw##lw#/ #l#ggl##/ #gggggg#/##g####g##/#gglyylgg#/ ##yyyy##/## #### ##',
  蝴蝶: '#       #/ # # # #/ #u###u#/#bbu#ubb#/#ubu#ubu#/ ###y###/ #uy#yu#/  ## ##',
  胡萝卜: '    d g/   gdgg/    dd/  ###d/ #oyo#/ #oo#/ #y#/ #o#/ #',
  青草: '   l   g/ g g  gd/ dgld gd/  dgggd/   dgd',
  草根: ' g  d g/  dddd',
  鲜花: '  ww/ wwww/wwyyww/ wwww/  ww g/ g dgg/  gd/   d',
  花苞: '  p/ pp/  d g/ gdd/  d',
  浆果: '   gg/  dd/ #rr#/ #yr#/  ##',
  昆虫: ' ww ww/  w#w/  #y#/   #',
  树苗: 'gg   ll/dgg ll/  dgd/   t/   t',
  幼树: '  ggg/ glggg/ggggggg/dgggggd/ ddddd/   t/   t',
  树木: '    ddddd/   dllgggd/  dllgggggd/ dggggglgggd/dlgggllgggggd/dgggggggggggd/dggggggggggdd/ ddgggddggdd/   dddttdd/     #tt/     #tt/    ##tt#',
  池塘: '  bbbb/ bwwbbb/bbbbbbbb/bbbwwwbb/ bbbbbb',
  观察: '  ####/ #wwbb#/ #wbbb#/ #bbbb#/  #####/     ###/      ##',
  喂养: '  #  #/ #p##p#/ #pppp#/  #pp#/   ##',
  清除: '   ###/  #ww#/ #ww#/ #p#/  #',
}
const coats: Record<string, [string, string][]> = {
  蜜蜂: [
    ['#ffaf3a', '#9a5340'],
    ['#fff59a', '#643f48'],
    ['#ff9d81', '#a34535'],
  ],
  小鸟: [
    ['#f79049', '#b44548'],
    ['#92c358', '#3d6455'],
    ['#be9adf', '#735387'],
  ],
  河狸: [
    ['#8f6048', '#efc78c'],
    ['#786567', '#d6bbbb'],
    ['#c18850', '#ffde98'],
  ],
  兔子: [
    ['#f7cea0', '#c08265'],
    ['#c6ccdb', '#8585a3'],
    ['#b68a72', '#7e5855'],
  ],
  狐狸: [
    ['#cb593b', '#903448'],
    ['#baa4b6', '#786175'],
    ['#ffb64c', '#d76c37'],
  ],
  松鼠: [
    ['#f5864a', '#a84232'],
    ['#a19491', '#685666'],
    ['#dfb778', '#af693b'],
  ],
  青蛙: [
    ['#50b781', '#b0ef87'],
    ['#45afba', '#84eedf'],
    ['#eab434', '#ffeb84'],
  ],
  蝴蝶: [
    ['#ef678e', '#ffbb48'],
    ['#5188db', '#75eded'],
    ['#b654ad', '#f0a4eb'],
  ],
}
export function sprite(kind: string, variant = 0) {
  const colors = { ...palette }
  if (variant && coats[kind]) {
    const [base, trim] = coats[kind][variant - 1]
    const keys: Record<string, string> = {
      兔子: 'ws',
      狐狸: 'or',
      松鼠: 'ot',
      蝴蝶: 'ub',
      青蛙: 'gl',
      小鸟: 'bd',
      蜜蜂: 'yt',
      河狸: 'ts',
    }
    const [body, detail] = keys[kind]
    colors[body] = base
    colors[detail] = trim
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const ctx = canvas.getContext('2d')!
  const rows = art[kind].split('/')
  const x = Math.floor((16 - Math.max(...rows.map((r) => r.length))) / 2)
  rows.forEach((row, i) =>
    [...row].forEach((ch, j) => {
      if (ch !== ' ') {
        ctx.fillStyle = colors[ch]
        ctx.fillRect(x + j, 15 - rows.length + i, 1, 1)
      }
    }),
  )
  return canvas
}
export const kinds = Object.keys(art)
export const animals = [
  '兔子',
  '狐狸',
  '蝴蝶',
  '青蛙',
  '松鼠',
  '蜜蜂',
  '小鸟',
  '河狸',
]
export const flying = (kind: string) => ['蝴蝶', '蜜蜂', '小鸟'].includes(kind)

// Idle, stride, feeding and curled-up rest share one 16px frame grid.
export function poses(kind: string, variant: number) {
  const sheet = document.createElement('canvas')
  sheet.width = 80
  sheet.height = 16
  const ctx = sheet.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const base = sprite(kind, variant)
  ctx.drawImage(base, 0, 0)
  if (kind === '蝴蝶') {
    ctx.drawImage(base, 20, 0, 8, 16)
  } else if (kind === '蜜蜂') {
    ctx.drawImage(base, 0, 9, 16, 7, 16, 9, 16, 7)
    ctx.drawImage(base, 0, 0, 16, 9, 16, 4, 16, 5)
  } else if (kind === '小鸟') {
    ctx.drawImage(base, 16, 0)
    ctx.fillStyle = '#29546a'
    ctx.fillRect(20, 5, 2, 6)
    ctx.fillRect(22, 7, 2, 5)
    ctx.fillStyle = '#fff9ce'
    ctx.fillRect(20, 5, 2, 2)
  } else {
    ctx.drawImage(base, 0, 0, 16, 13, 16, -1, 16, 13)
    ctx.drawImage(base, 0, 13, 8, 3, 15, 12, 8, 3)
    ctx.drawImage(base, 8, 13, 8, 3, 25, 12, 8, 3)
  }
  ctx.drawImage(base, 0, 0, 8, 16, 32, 0, 8, 16)
  ctx.drawImage(base, 8, 0, 8, 16, 40, 3, 8, 13)
  ctx.drawImage(base, 49, 5, 14, 11)
  ctx.fillStyle = palette.w
  ctx.fillRect(59, 4, 3, 1)
  ctx.fillRect(60, 5, 1, 1)
  ctx.fillRect(59, 6, 3, 1)
  // A fifth frame for listening, swishing a tail or puffing out cheeks.
  ctx.drawImage(base, 64, 0)
  if (kind === '兔子') {
    ctx.clearRect(64, 0, 16, 8)
    ctx.drawImage(base, 0, 0, 16, 8, 64, -2, 16, 10)
  } else if (kind === '松鼠' || kind === '狐狸' || kind === '河狸') {
    ctx.clearRect(64, 0, 6, 16)
    ctx.drawImage(base, 0, 0, 6, 16, 64, -2, 6, 18)
  } else if (kind === '青蛙') {
    ctx.fillStyle = '#fff3b7'
    ctx.fillRect(74, 11, 3, 3)
  } else ctx.drawImage(base, 66, 0, 12, 16)
  return sheet
}

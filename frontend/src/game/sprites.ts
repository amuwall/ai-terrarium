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
export function sprite(kind: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const ctx = canvas.getContext('2d')!
  const rows = art[kind].split('/')
  const x = Math.floor((16 - Math.max(...rows.map((r) => r.length))) / 2)
  rows.forEach((row, i) =>
    [...row].forEach((ch, j) => {
      if (ch !== ' ') {
        ctx.fillStyle = palette[ch]
        ctx.fillRect(x + j, 15 - rows.length + i, 1, 1)
      }
    }),
  )
  return canvas
}
export const kinds = Object.keys(art)

// Idle, stride, feeding and curled-up rest share one 16px frame grid.
export function poses(kind: string) {
  const sheet = document.createElement('canvas')
  sheet.width = 64
  sheet.height = 16
  const ctx = sheet.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const base = sprite(kind)
  ctx.drawImage(base, 0, 0)
  if (kind === '蝴蝶') {
    ctx.drawImage(base, 20, 0, 8, 16)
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
  return sheet
}

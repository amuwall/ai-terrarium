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
export const landscaping = ['木桥', '花园', '鸟屋', '瀑布', '倒木']
const art: Record<string, string> = {
  木桥: '  t          t/ ##############/ #yyyyyyyyyyyy#/ t#tt#tt#tt#ttt/ #s##s##s##s##s/ #t##t##t##t##t/ #t##t##t##t##t/ ##############/  t          t',
  花园: '      pp/  ww pwwp  uu/ wyww pp  uyuu/  ww  d    uu/   dg dlgg d/ ggddllggrrdg/llgrrgggryrlgg/ dgyrlgggrggd/  dddddddddd',
  鸟屋: '      r/     ryr/    ryyyr/   ryyyyyr/  rrrrrrrrr/  #ttttttt#/  #tyy#yyt#/  #ty###yt#/  #ty###yt#/  #tyyyyy t#/  #tttwwtt#/  #########/     tt/     tt/    gttg',
  瀑布: '    ssssss/  sswwbbwws/ s##bwbbwb#s/ #t#bwbbwb##/ s#wbwbbwbw#s/s##wbwbbbbw##s/#s#wbwbbwbw#s#/ #wbwbwwbwbw#/ bbwbbwbbwbbb/wwbwwbwwwwbww/ bwwbbwwbbwwb/   bbbbbbbb',
  倒木: '     gg  t/    gd  t/  ##########/ #tsssssssyy#/ #tttttttyty#/ #t##tt##yty#/ #tttttttyyy#/  ##########/  dg     lg',
  小鱼: '       oo/ #   #####/ #b##yyoyo#/  #byyww#y#/ #b##owyyo#/ #   #####/       oo',
  刺猬: '    # # #/  ##t#t#t#/ #t#t#t#t##/##t#t#t#sss#/ #t#t#ssw#w#/##t#tsswwww##/ #tttsswwwp#/  #########/   ##  ##',
  猫头鹰:
    ' #       #/ #t#####t#/ #ttttttt#/##wwwtwww##/#tw#wyw#wt#/#ttwsyswtt#/#ttsswsstt#/ #tswswst#/  #######/   y   y',
  梅花鹿:
    '       t  t/      tt tt/    #  t t  #/    #t#####t#/ #   #ttttt#/ #t###ttt#ts#/  #twtttsssw##/  #ttwtst###/  #tsssst#/  #t####t#/  #t#  #t#/  ##   ##',
  兔洞: '     g  g/   tttdtt/  tttttttt/ tt#####ttt/tt#######ttt/tt#######ttt/ dggttgttgd',
  鸟巢: ' t  ww bb  t/  ttwwbbttt/ ttottotott/  tttotott/   ######',
  藏果: '    gg/    dt/   tttt/  ttottt/ ddttttdd',
  冬粮: '   ww  ww/   rrr rr/  ryrtrrrt/ ttttottww/  ttttttt',
  灌丛: '      gg/   ggllgg/  glggggdgg/ gggddggglgg/ dggggddgggd/  ddddddddd',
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
  小鱼: [
    ['#7ccefa', '#487ccc'],
    ['#ffa990', '#df5755'],
    ['#9ee1cc', '#229c86'],
  ],
  刺猬: [
    ['#795455', '#f9bf98'],
    ['#bb7549', '#ffdea8'],
    ['#616077', '#c4becd'],
  ],
  猫头鹰: [
    ['#78617b', '#ced3fb'],
    ['#a59588', '#eee3bd'],
    ['#bf743e', '#fcd994'],
  ],
  梅花鹿: [
    ['#cf7d45', '#ffde9e'],
    ['#815148', '#e3b082'],
    ['#a99481', '#fbf1dd'],
  ],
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
  if (variant === 4) {
    Object.assign(colors, {
      u: '#1a597c',
      b: '#57e8dd',
      d: '#3e5baf',
      g: '#3686ae',
      l: '#ffe77c',
      y: '#fff397',
    })
  } else if (variant && coats[kind]) {
    const [base, trim] = coats[kind][variant - 1]
    const keys: Record<string, string> = {
      小鱼: 'yo',
      刺猬: 'ts',
      梅花鹿: 'ts',
      猫头鹰: 'ts',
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
  if (variant === 4) {
    ctx.fillStyle = '#fff399'
    ctx.fillRect(1, 4, 5, 1)
    ctx.fillRect(3, 2, 1, 5)
    ctx.fillRect(13, 5, 1, 1)
  }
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
  '小鱼',
  '刺猬',
  '猫头鹰',
  '梅花鹿',
]
export const flying = (kind: string) =>
  ['蝴蝶', '蜜蜂', '小鸟', '猫头鹰'].includes(kind)

// Idle, stride, feeding and curled-up rest share one 16px frame grid.
export function poses(kind: string, variant: number) {
  const sheet = document.createElement('canvas')
  sheet.width = poseCount * 16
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
  // Three extra cels for the characteristic movement of each species.
  for (let i = 0; i < 3; i++) {
    ctx.save()
    ctx.translate((5 + i) * 16, 0)
    const n = i + 1
    const ink = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = palette[c]
      ctx.fillRect(x, y, w, h)
    }
    ctx.drawImage(base, 0, 0)
    switch (kind) {
      case '兔子':
        ctx.clearRect(0, 0, 16, 8)
        ctx.drawImage(base, 0, 0, 16, 8, -n, n, 16, 8 - n)
        ink(9, 12 - n, 3, 2, 's')
        ink(9, 12 - n, 2, 1, 'w')
        break
      case '青蛙':
        ink(6, 10, 4, n + 1, 'p')
        ink(7, 10 + n, 2, 1, 'r')
        break
      case '小鸟':
      case '猫头鹰':
        ink(2, 10 - n * 2, 3, n * 2 + 1, kind === '小鸟' ? 'b' : 't')
        ink(1, 9 - n * 2, 2, 2, '#')
        ink(3, 11 - n, 3, 1, 'w')
        break
      case '蝴蝶':
      case '蜜蜂':
        ctx.clearRect(0, 0, 16, 16)
        if (kind === '蝴蝶') ctx.drawImage(base, n, 0, 16 - 2 * n, 16)
        else {
          ctx.drawImage(base, 0, 9, 16, 7, 0, 9, 16, 7)
          ctx.drawImage(base, 0, 0, 16, 9, 0, n, 16, 9 - n)
        }
        break
      case '小鱼':
      case '狐狸':
      case '河狸':
      case '松鼠':
        ctx.clearRect(0, 0, 5, 16)
        ctx.drawImage(base, 0, 0, 5, 16, 0, 1 - n, 5, 16)
        if (kind === '松鼠') {
          ink(9, 14 - n, 3, 2, 't')
          ink(10, 13 - n, 2, 1, 'y')
        }
        break
      case '刺猬':
        ctx.clearRect(0, 0, 16, 16)
        ctx.drawImage(base, n, n, 16 - n * 2, 16 - n)
        ink(9, 9 + n, 3, 2, 't')
        break
      case '梅花鹿':
        ctx.clearRect(7, 0, 9, 10)
        ctx.drawImage(base, 7, 0, 9, 10, 7, n, 9, 10)
        break
    }
    ctx.restore()
  }
  // Breathe slowly, tuck in, then stir before waking.
  for (let i = 0; i < 2; i++) {
    const x = (8 + i) * 16
    ctx.drawImage(base, x, 5 + i, 16, 11 - i)
    ctx.fillStyle = '#fff6ca'
    ctx.fillRect(x + 11, 4 - i, 3, 1)
    ctx.fillRect(x + 12, 5 - i, 1, 1)
    ctx.fillRect(x + 11, 6 - i, 3, 1)
  }
  // Two distinct phases of a stretch, feet planted.
  ctx.drawImage(base, 160, 2, 16, 14)
  ctx.drawImage(base, 176, -1, 16, 17)
  return sheet
}

export const poseCount = 12
export function pose(
  kind: string,
  action: string,
  moving: boolean,
  time: number,
) {
  const cycle = Math.floor(time / 130)
  if (action === '休息' || action === '冬眠')
    return [3, 8, 9, 8][Math.floor(time / 540) % 4]
  if (action === '嬉戏') return [10, 11, 1, 4, 1, 10][cycle % 6]
  if (['进食', '滤食', '捕食'].includes(action))
    return kind === '青蛙'
      ? [0, 5, 6, 7, 5, 0][cycle % 6]
      : [0, 2, 2, 0][cycle % 4]
  if (flying(kind) || kind === '小鱼') return [0, 5, 6, 7, 6, 5][cycle % 6]
  if (moving) return [1, 0, 1, 4][cycle % 4]
  if (action === '躲避') return 4
  if (['筑坝', '挖洞', '藏果', '筑巢'].includes(action))
    return [2, 5, 6, 7][cycle % 4]
  if (cycle % 36 >= 26 && cycle % 36 < 32)
    return [10, 10, 11, 11, 4, 0][(cycle % 36) - 26]
  return [4, 4, 5, 6, 7, 6, 5, 0][cycle % 36] ?? 0
}

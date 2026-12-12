// 特写头像的向量版（1.4.4 试作 B）：ACG 立绘风的半身头像，干净线稿＋两阶赛璐璐上色，朝左四分之三侧脸、瀏海遮眼。
// 每个部位是一组路径（后发、肩颈、脸、耳、红晕、嘴、眉、眼睑、前发、侧发、汗、口水），换色只改填色；
// 表情与像素版用同一份 expression（mouth、brow、lid、blush、sweat、drool、pale、tilt）。

const VIEW = 120;
let uid = 0;

const hexToRgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, k) => v + (hexToRgb(b)[k] - v) * t));

// ---- 形状（viewBox 0 0 120 120）----
// 脸（含头颅）：额 → 眉骨 → 鼻梁 → 鼻尖 → 人中 → 唇 → 下巴 → 颚 → 耳前 → 头顶
const FACE = 'M41,30 C34,38 34.5,48 35.6,55 C35.2,58.5 33.6,62 31.2,65.4 C30.8,66.4 31.6,67.4 33.4,67.8 C34.6,68.2 34.8,70.2 34.2,71.6 C33.6,72.8 33.8,73.8 34.6,74.4 C33.6,75.4 33.6,76.6 34.6,77.6 C34.8,81.4 36.2,85.6 39.6,88.6 C43.6,92 50.6,92.2 56.8,89 C64,85.2 71,80 76.4,74 C81,68.8 82.6,62 82.4,54 L82,34 C76,22 64,18.4 54,19.6 C47.6,20.4 43.4,24.6 41,30 Z';
const NECK = 'M49,86 C56,84 66,80 73,74 L76.6,104 C69,108 60,109 52.6,107.4 C52.2,100 51,92 49,86 Z';
const SHOULDERS = 'M2,120 C6,112 16,105.6 32,103 C46,100.8 58,104.6 66,105 C78,104.6 92,102 104,107 C111,110.4 116,115 118,120 Z';
const EAR = 'M78.2,60.6 C81.6,57.4 86,58.6 86.2,63.6 C86.4,68.6 83.4,73 79.6,72.6 Z';
// 后发：头颅后半＋披到肩上
const HAIR_BACK = 'M38,34 C37,17 51,8 66.6,8.4 C86,8.8 99.4,21 101.6,38 C103.4,51 102.2,64 104,77 C105.6,89 104.4,101 100.6,110.8 C99,112.4 97.2,111 96.4,108.4 C95.4,111.6 93,113.8 90,113.6 C88.8,112.6 88.6,110.4 89,108 C87,111 84.4,112.4 81.2,111.6 C80.8,100 79,88 76.8,78 C74,64 70,48 60,38 Z';
// 前发：额头到眼睛下缘，一缕一个尖（右→左），太阳穴那段盖住
// 前发：额头到眼睛下缘。一束一束的发束，长短不一、尖端微微往前（往左）勾，束与束之间是圆的凹口
const BANG_CLUMPS = [
  // [尖端 x, 尖端 y, 往前勾的量]（右 → 左）
  [85.4, 61, 1.6], [78.4, 69.4, 2.2], [70.6, 66.4, 1.8], [62.6, 72.2, 2.6], [54.2, 67.4, 2], [46.6, 69.6, 2.2], [39.6, 63.2, 1.6],
];
const BANG_NOTCHES = [[82.4, 53.4], [74.6, 56.2], [66.8, 54.8], [58.4, 57.4], [50.4, 55.6], [43, 56.4]];
function bangsPath() {
  let d = 'M35.4,40 C36,24 48,13.2 64,13.4 C79,13.6 89.6,22 91,36 C91.6,44 90.2,50.6 88.6,54.6';
  let from = [88.6, 54.6];
  BANG_CLUMPS.forEach(([tx, ty, hook], k) => {
    // 发束右缘往下到尖端：先直落、再往前勾
    d += ` C${from[0] - 0.4},${from[1] + (ty - from[1]) * 0.5} ${tx + hook * 0.6},${ty - 3.2} ${tx},${ty}`;
    const notch = BANG_NOTCHES[k];
    if (notch) {
      // 左缘往上到凹口：弧形
      d += ` C${tx - 0.6},${ty - 4.6} ${notch[0] + 1.6},${notch[1] + 3.4} ${notch[0]},${notch[1]}`;
      from = notch;
    } else {
      d += ` C${tx - 2.4},${ty - 4} ${35.4},${56} ${35.2},${52.6} C34.6,48.6 34.8,44.2 35.4,40 Z`;
    }
  });
  return d;
}
const BANGS = bangsPath();
// 耳前的一缕侧发
const SIDE_LOCK = 'M79.6,38 C85.6,42 89.4,50 89.6,60 C89.8,72 87.8,84 83,95.6 C81.6,98.6 79.8,99.4 79.4,96 C79.6,86 79,76 77.6,66 C76.6,57 77,46 79.6,38 Z';

// 赛璐璐阴影（同色系暗一阶）
const HAIR_BACK_SHADE = 'M80,40 C90,50 94,66 95,82 C96,94 95,104 92,112.6 C88,113.6 84,113 80.4,111 C80.6,100 79,88 76.8,78 C75,68 73,58 70,50 Z';
const BANGS_SHADE = 'M72,44 C80,44 86,46 88.4,51 C86.8,56 85,60.4 83.6,64.4 C82.6,59.6 81.4,55.2 80.2,52 C79.4,57.6 78.2,63 76.2,68 C75,62.4 73.4,57.6 71.6,54 C71.4,50 71.6,47 72,44 Z';
const SIDE_LOCK_SHADE = 'M84.6,50 C88,56 89.8,62 89.6,70 C89,80 86.6,90 83,95.6 C83.6,84 84.6,72 84.2,62 Z';
// 天使环（头顶一道亮弧）
const HAIR_SHINE = 'M45,30 C52,21 66,17.4 80,22.4 C83,23.6 84.4,25.6 83,26.4 C70,22.4 58,24 48.6,32 C46.6,33.6 44,32.6 45,30 Z';
// 脸上的影：瀏海投影（沿着瀏海下缘往下 3）、耳前、下颚
const FACE_SHADE = 'M35,52 C40,58 46,62 52,62 C60,64 70,66 78,62 L84,54 L84,80 C78,84 70,86 64,88 C70,82 76,76 80,70 C76,72 70,72 66,73 C60,72 52,70 44,66 C40,63 37,58 35,52 Z';
const NECK_SHADE = 'M50,87 C58,85 66,81 73,75 L74.4,86 C66,92 58,95 51.4,95.2 C51.2,92 50.6,89.4 50,87 Z';
const SHOULDER_SHADE = 'M66,105 C78,104.6 92,102 104,107 C111,110.4 116,115 118,120 L74,120 C76,114 74,108 66,105 Z';

// ---- 表情部件 ----
// 嘴的位置在侧脸前缘（唇的转角在 34.4,75.6）
const MOUTHS = {
  flat: { line: 'M34.6,75.6 C36.4,75.4 38.4,75.6 40,76.2' },
  slight: { fill: 'M34.6,75 C36.4,74.6 38.6,75 39.6,75.8 C38.2,77 36,77.2 34.6,76.6 Z', line: 'M34.6,75 C36.4,74.6 38.6,75 39.6,75.8' },
  pant: { fill: 'M34.4,73.8 C36.8,73.2 39.6,74 40.2,75.8 C39.4,78.6 36.6,79.6 34.6,78.8 C34,77.2 34,75.4 34.4,73.8 Z', tongue: 'M35,77.6 C36.6,76.6 38.6,77 39.4,78 C38,79.2 36.2,79.4 35,78.8 Z' },
  yawn: { fill: 'M34.2,72.6 C37.4,71.6 40.8,73 41.4,76.4 C41,80.4 37.8,82.4 34.8,81.4 C33.8,78.6 33.6,75.4 34.2,72.6 Z', tongue: 'M35,79.4 C37,78.2 39.6,78.8 40.4,80.2 C38.6,81.8 36.4,82 35,81 Z' },
  biteLip: { line: 'M34.6,75.4 C36.4,75.2 38.4,75.4 40,76', teeth: 'M35.6,75.6 L38.4,75.7 L38.2,77 L35.8,76.9 Z' },
  grit: { teeth: 'M34.6,74.2 C36.8,73.8 39,74.2 40.4,75 L40.2,77.6 C38.6,78.2 36.4,78.2 34.8,77.6 Z', line: 'M34.8,75.9 L40.3,76.3 M37.4,74 L37.4,78' },
  frown: { line: 'M34.6,75.4 C36.6,75 38.6,75.4 40.6,77.2' },
  exhale: { fill: 'M34.4,73.6 C36.6,73.2 38.8,74.2 39.2,76 C38.8,78.2 36.6,79 34.8,78.4 C34.2,76.8 34,75.2 34.4,73.6 Z' },
  smileOpen: { fill: 'M34.4,74.4 C36.8,74.8 39.4,74.4 41,72.8 C40.6,76.6 38,79.4 35,79 C34.4,77.6 34.2,76 34.4,74.4 Z', tongue: 'M35.2,77.6 C36.8,76.8 38.8,77 39.6,77.6 C38.4,78.8 36.4,79.2 35.2,78.8 Z' },
};
// 眉：画在瀏海上（ACG 透过瀏海看得到眉），近侧一道、远侧一小段；外端在右
const BROWS = {
  flat: ['M50.6,49.6 C54,47.6 59,47 63.6,47.8', 'M39,49.6 C40.6,48.8 42.4,48.6 43.8,48.8'],
  furrow: ['M50.6,51.4 C54.4,49.4 59,47 63.8,45.6', 'M39,48.4 C40.6,48.8 42.4,49.6 43.8,50.4'],
  troubled: ['M50.4,47.2 C54.4,47 58.8,48.4 63.4,51', 'M39.2,50.6 C40.6,49.4 42.2,48.4 43.8,47.6'],
  droop: ['M50.6,49.2 C54.4,48.4 58.6,49 62.8,50.8', 'M39,49.6 C40.6,49.2 42.4,49.4 43.8,49.8'],
};
// 眼睑：瀏海下缘露出的那一点（近侧眼在 53,63 附近）
const LIDS = {
  none: [],
  half: ['M48.6,63.6 C51.4,62.4 55,62.4 58.4,63.4', 'M49.4,63.4 L48.2,65.2', 'M52.4,62.8 L51.8,64.8'],
  closed: ['M48.6,63 C51.4,65.2 55.2,65.4 58.4,63.6', 'M50.2,64.2 L49.6,65.8', 'M53.6,65.2 L53.4,66.8'],
};

/**
 * expression = { mouth, brow, lid, blush 0–3, sweat 0–2, drool, pale 0–1, tilt: [dx, dy], sweatFall }
 * colors = { skin: 5 阶（暗→亮）, hair: 4 阶（暗→亮）, line, mouthDark, teeth, tongue, blush, sweat, sweatShine, drool }
 * 回传 SVG 字串（宽高由外层 CSS 决定）
 */
export function buildAvatarSvg(expression = {}, colors) {
  const id = `bsav${(uid += 1)}`;
  const pale = Math.max(0, Math.min(1, expression.pale || 0));
  const paled = (c) => (pale ? mix(c, '#efe9ec', 0.38 * pale) : c);
  const skin = paled(colors.skin[3]);
  const skinShade = paled(colors.skin[2]);
  const skinDeep = paled(colors.skin[1]);
  const skinLight = paled(colors.skin[4]);
  const [hairLine, hairShade, hair, hairLight] = colors.hair;
  const line = colors.line;
  const lightHair = hexToRgb(hair).reduce((n, v, k) => n + v * [0.299, 0.587, 0.114][k], 0) > 120;
  const browColor = lightHair ? mix(hairLine, line, 0.5) : mix(hairLight, skin, 0.45);
  const [tx, ty] = expression.tilt || [0, 0];
  // 头的倾斜：绕脖子根部转，往下垂时略往前倾
  const rotate = -1.6 * ty + 1.2 * tx;
  const head = `translate(${tx * 1.2} ${ty * 1.2}) rotate(${rotate} 62 96)`;
  const stroke = (color, width = 1.2) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  const path = (d, fill, outline = null, width = 1.2) => `<path d="${d}" fill="${fill}"${outline ? ` stroke="${outline}" stroke-width="${width}" stroke-linejoin="round"` : ''}/>`;

  const mouth = MOUTHS[expression.mouth] || MOUTHS.flat;
  const mouthSvg = [
    mouth.fill ? path(mouth.fill, colors.mouthDark, line, 0.9) : '',
    mouth.tongue ? path(mouth.tongue, colors.tongue) : '',
    mouth.teeth ? path(mouth.teeth, colors.teeth, line, 0.7) : '',
    mouth.line ? `<path d="${mouth.line}" ${stroke(line, 1)}/>` : '',
  ].join('');

  const blush = Math.max(0, Math.min(3, expression.blush || 0));
  const blushSvg = blush ? [
    `<ellipse cx="49" cy="70.6" rx="${6 + blush}" ry="${2.8 + 0.5 * blush}" fill="${colors.blush}" opacity="${0.22 + 0.14 * blush}"/>`,
    ...Array.from({ length: blush + 1 }, (_, k) => `<path d="M${43.4 + k * 3.2},72.4 L${45.4 + k * 3.2},69.4" ${stroke(mix(colors.blush, line, 0.25), 0.8)}/>`),
  ].join('') : '';

  const brows = BROWS[expression.brow] || BROWS.flat;
  const browSvg = brows.map((d, k) => `<path d="${d}" ${stroke(browColor, k ? 1.1 : 1.5)}/>`).join('');
  const lidSvg = (LIDS[expression.lid] || []).map((d, k) => `<path d="${d}" ${stroke(line, k ? 0.8 : 1.1)}/>`).join('');

  const fall = expression.sweatFall || 0;
  const drop = (x, y) => `<path d="M${x},${y + fall} C${x + 1.8},${y + 3 + fall} ${x + 2.4},${y + 5 + fall} ${x},${y + 6.2 + fall} C${x - 2.4},${y + 5 + fall} ${x - 1.8},${y + 3 + fall} ${x},${y + fall} Z" fill="${colors.sweat}" stroke="${mix(colors.sweat, line, 0.5)}" stroke-width="0.6"/>`
    + `<circle cx="${x - 0.6}" cy="${y + 4.4 + fall}" r="0.7" fill="${colors.sweatShine}"/>`;
  const sweatSvg = [[86.6, 44], [40.6, 33]].slice(0, Math.max(0, Math.min(2, expression.sweat || 0))).map(([x, y]) => drop(x, y)).join('');
  const droolSvg = expression.drool ? `<path d="M39.4,77.6 C39.8,80 39.4,82.4 38.6,84.6" ${stroke(colors.drool, 1.1)}/><circle cx="38.5" cy="85.2" r="0.9" fill="${colors.drool}"/>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" role="img" aria-hidden="true">
  <defs><clipPath id="${id}f"><path d="${FACE}"/></clipPath><clipPath id="${id}b"><path d="${HAIR_BACK}"/></clipPath><clipPath id="${id}g"><path d="${BANGS}"/></clipPath><clipPath id="${id}s"><path d="${SIDE_LOCK}"/></clipPath><clipPath id="${id}n"><path d="${NECK}"/></clipPath><clipPath id="${id}h"><path d="${SHOULDERS}"/></clipPath></defs>
  ${path(SHOULDERS, skin, line)}
  <g clip-path="url(#${id}h)">${path(SHOULDER_SHADE, skinShade)}<ellipse cx="30" cy="110" rx="12" ry="4" fill="${skinLight}" opacity="0.7"/></g>
  <g transform="${head}">
    ${path(HAIR_BACK, hair, hairLine)}
    <g clip-path="url(#${id}b)">${path(HAIR_BACK_SHADE, hairShade)}<path d="M92,40 C96,60 97,84 96.4,108.4 M86,50 C88,70 89,90 89,108" ${stroke(hairLine, 0.8)} opacity="0.6"/></g>
    ${path(NECK, skin, line)}
    <g clip-path="url(#${id}n)">${path(NECK_SHADE, skinDeep)}</g>
    ${path(FACE, skin, line)}
    <g clip-path="url(#${id}f)">${path(FACE_SHADE, skinShade)}<ellipse cx="44" cy="70" rx="7" ry="4.6" fill="${skinLight}" opacity="0.65"/></g>
    ${path(EAR, skin, line)}<path d="M80.6,62.6 C82.6,62 83.6,64 82.4,66.4" ${stroke(skinDeep, 0.9)}/>
    ${blushSvg}
    ${mouthSvg}
    ${droolSvg}
    ${lidSvg}
    ${path(SIDE_LOCK, hair, hairLine)}
    <g clip-path="url(#${id}s)">${path(SIDE_LOCK_SHADE, hairShade)}</g>
    ${path(BANGS, hair, hairLine)}
    <g clip-path="url(#${id}g)">${path(BANGS_SHADE, hairShade)}${path(HAIR_SHINE, hairLight)}
      <path d="M50.6,26 C49.6,38 49.8,48 50.4,55.6 M58.6,22 C58,36 58,48 58.4,57.4 M66.8,22 C66.6,36 66.6,46 66.8,54.8 M74.6,24 C74.8,38 74.8,48 74.6,56.2 M43,32 C41.8,42 42,50 43,56.4 M82.4,30 C82.8,40 82.8,48 82.4,53.4" ${stroke(hairShade, 0.8)}/>
      <path d="M62.6,58 C62.6,64 62.6,68 62.6,72 M46.6,60 C46.6,64 46.6,67 46.6,69.6" ${stroke(hairLight, 0.7)} opacity="0.55"/>
    </g>
    ${browSvg}
    ${sweatSvg}
  </g>
</svg>`;
}

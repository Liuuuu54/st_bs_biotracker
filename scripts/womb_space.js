// 三维子宫空间（1.7.2）：每排七格（A～G，2-3-2）、每排最多五胎，全宫唯一骨盆入口 H。
// 1.7.3 中央骨盆入口：H 位于中央深度 pelvicZ = (R − 1) / 2（R 为宫腔排数），各排 F、G 都能直接申请。
// 纯资料模组：不碰 DOM、不依赖 tools.js。胎儿只存 row（前排 0 往后递增）与 lane（层内横向格位），
// 高度沿用 descentStage；A～G 由高度与 lane 推得。器官不存排号，接触时才投影到七格平面。
//
//    A   B       −3  宫顶      side −1 / +1
//  C   D   E     −2  宫中      side −2 / 0 / +2
//    F   G       −1  子宫低位  side −1 / +1
//      H          0  骨盆入口  side 0（全宫一个，位于中央深度）
//
// 入盆与产道里的胎儿保留原排 row 与原低位格 lane（F 或 G），供退出复归与娩出递补；
// H、产道不占 A～G 也不占每排五胎名额。仍在 H（0）时原格保留为退回位置，别人不能占。
//
// 排内相邻：同层左右、跨层位置重叠（A、F 接 C、D；B、G 接 D、E；F、G 接 H）。
// H 只接它原排的 F、G（下降路径不增加一般接触），跨排只接前后相邻排的同一格（H 不跨排）。
// 同囊／同殼的连通另外允许相邻排的同格或平面相邻一格（斜接），斜接只用来判组内连通，不扩大一般推挤、抢食或敲器官的距离。

export const ROW_CAPACITY = 5;

export const WOMB_CELLS = Object.freeze({
  A: Object.freeze({ level: -3, lane: 0, side: -1 }),
  B: Object.freeze({ level: -3, lane: 1, side: 1 }),
  C: Object.freeze({ level: -2, lane: 0, side: -2 }),
  D: Object.freeze({ level: -2, lane: 1, side: 0 }),
  E: Object.freeze({ level: -2, lane: 2, side: 2 }),
  F: Object.freeze({ level: -1, lane: 0, side: -1 }),
  G: Object.freeze({ level: -1, lane: 1, side: 1 }),
  H: Object.freeze({ level: 0, lane: 0, side: 0 }),
});

export const LEVEL_CELLS = Object.freeze({
  [-3]: Object.freeze(['A', 'B']),
  [-2]: Object.freeze(['C', 'D', 'E']),
  [-1]: Object.freeze(['F', 'G']),
  0: Object.freeze(['H']),
});

const PLANE_ADJ = Object.freeze({
  A: ['B', 'C', 'D'],
  B: ['A', 'D', 'E'],
  C: ['D', 'A', 'F'],
  D: ['C', 'E', 'A', 'B', 'F', 'G'],
  E: ['D', 'B', 'G'],
  F: ['G', 'C', 'D', 'H'],
  G: ['F', 'D', 'E', 'H'],
  H: ['F', 'G'],
});

const UTERINE_LEVELS = Object.freeze([-3, -2, -1]);
/** 有空位时找格子的层顺序：原层优先，接着宫中、低位、宫顶 */
const LEVEL_FALLBACK = Object.freeze({ [-3]: [-3, -2, -1], [-2]: [-2, -1, -3], [-1]: [-1, -2, -3] });

const isInt = (value) => Number.isInteger(value);
const embryoOrder = (a, b) => (Number(a?.embryoId) || 0) - (Number(b?.embryoId) || 0);

export function getDescentLevel(fetus) {
  const value = Math.round(Number(fetus?.descentStage));
  return Number.isFinite(value) ? Math.max(-3, Math.min(3, value)) : -2;
}

/** 已入盆或在产道：位置由产程管，不占七格与每排名额（row、lane 保留原排原格） */
export function isPastInlet(fetus) {
  return getDescentLevel(fetus) >= 0;
}

/** 已进产道（≥1）：不再计入宫腔深度，也不再参与宫内互动 */
export function isInBirthCanal(fetus) {
  return getDescentLevel(fetus) >= 1;
}

/** 入盆胎儿的原低位格（F 或 G）：退出时回到这里；旧档没有原格时退回 F */
export function getInletOriginCell(fetus) {
  const lane = Number(fetus?.lane);
  return LEVEL_CELLS[-1][isInt(lane) && lane >= 0 && lane < 2 ? lane : 0];
}

/** 停在 H（0）的胎儿保留着原格：回传 `row:cell`，其余回传空字串 */
function reservedKeyOf(fetus) {
  return getDescentLevel(fetus) === 0 ? `${getFetusRow(fetus)}:${getInletOriginCell(fetus)}` : '';
}

export function getFetusRow(fetus) {
  const row = Number(fetus?.row);
  return isInt(row) && row >= 0 ? row : 0;
}

export function hasWombSlot(fetus) {
  return isInt(Number(fetus?.row)) && Number(fetus.row) >= 0 && isInt(Number(fetus?.lane)) && Number(fetus.lane) >= 0;
}

/** 这一胎所在的格（A～H）；入盆与产道一律记 H */
export function getFetusCell(fetus) {
  const level = getDescentLevel(fetus);
  if (level >= 0) return 'H';
  const cells = LEVEL_CELLS[level];
  const lane = Number(fetus?.lane);
  return cells[isInt(lane) && lane >= 0 && lane < cells.length ? lane : Math.floor((cells.length - 1) / 2)];
}

export function getCellSide(cell) {
  return WOMB_CELLS[cell]?.side ?? 0;
}

/** 这一胎投影到 §4 的左右（−2..+2） */
export function getFetusSide(fetus) {
  return getCellSide(getFetusCell(fetus));
}

export function arePlaneAdjacent(a, b) {
  return Boolean(PLANE_ADJ[a]?.includes(b));
}

/** 平面最短步数（七格＋H 的相邻图）；共生核的距离用它 */
export function getPlaneDistance(a, b) {
  if (a === b) return 0;
  const seen = new Set([a]);
  let frontier = [a];
  for (let step = 1; frontier.length; step += 1) {
    const next = [];
    for (const cell of frontier) {
      for (const other of PLANE_ADJ[cell] || []) {
        if (other === b) return step;
        if (!seen.has(other)) {
          seen.add(other);
          next.push(other);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

/**
 * 一般三维相邻：同排七格相邻，或相邻排同一格（H 不跨排）。产道里（≥1）的不再参与宫内互动。
 * H 只有一个：两胎同卡 H（互锁）一定相邻；H 与低位只接入盆者原排的 F、G。
 */
export function areFetusesAdjacent(a, b) {
  if (!a || !b || a === b) return false;
  if (getDescentLevel(a) >= 1 || getDescentLevel(b) >= 1) return false;
  const [ra, rb] = [getFetusRow(a), getFetusRow(b)];
  const [ca, cb] = [getFetusCell(a), getFetusCell(b)];
  if (ca === 'H' && cb === 'H') return true;
  if (ra === rb) return arePlaneAdjacent(ca, cb);
  return Math.abs(ra - rb) === 1 && ca === cb && ca !== 'H';
}

/** 同囊／同殼的组内连通：多允许相邻排的平面相邻一格（斜接） */
export function areSacLinked(a, b) {
  if (areFetusesAdjacent(a, b)) return true;
  const [ra, rb] = [getFetusRow(a), getFetusRow(b)];
  const [ca, cb] = [getFetusCell(a), getFetusCell(b)];
  if (Math.abs(ra - rb) !== 1 || ca === 'H' || cb === 'H') return false;
  return ca === cb || arePlaneAdjacent(ca, cb);
}

export function isGroupConnected(members) {
  if (members.length <= 1) return true;
  const seen = new Set([members[0]]);
  const queue = [members[0]];
  while (queue.length) {
    const current = queue.shift();
    for (const other of members) {
      if (!seen.has(other) && areSacLinked(current, other)) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
  return seen.size === members.length;
}

/** 三维相邻的胎儿（occupants 由呼叫端先滤掉待着床与包在宿主体内的） */
export function getWombNeighbors(occupants, fetus) {
  if (!occupants.includes(fetus)) return [];
  return occupants.filter((other) => areFetusesAdjacent(fetus, other));
}

/** 最深仍有胎儿的排号（只有一排时 0）；进了产道的不再计入宫腔深度 */
export function getDeepestRow(occupants) {
  return occupants.reduce((max, fetus) => (isInBirthCanal(fetus) ? max : Math.max(max, getFetusRow(fetus))), 0);
}

export function countRows(occupants) {
  return occupants.some((fetus) => !isInBirthCanal(fetus)) ? getDeepestRow(occupants) + 1 : 0;
}

// ── 中央骨盆入口（1.7.3）─────────────────────────────

/** 宫腔排数 R：只数还在宫腔（低于入口）的胎儿；宫腔已空回传 0 */
export function getCavityRowCount(occupants) {
  const inside = (Array.isArray(occupants) ? occupants : []).filter((fetus) => !isPastInlet(fetus));
  return inside.length ? inside.reduce((max, fetus) => Math.max(max, getFetusRow(fetus)), 0) + 1 : 0;
}

/** 入口深度 pelvicZ = (R − 1) / 2：一至五排依序 0、0.5、1、1.5、2；允许半格 */
export function getPelvicZ(rowCount) {
  const rows = Math.max(1, Math.floor(Number(rowCount) || 0));
  return (rows - 1) / 2;
}

export const INLET_DEPTH_COEFF = 0.35;

/** 深度倍率 D = 1 / (1 + 0.35 × |Z − pelvicZ|)；单排为 1 */
export function getInletDepthFactor(row, pelvicZ) {
  const gap = Math.abs((Number(row) || 0) - (Number(pelvicZ) || 0));
  return 1 / (1 + INLET_DEPTH_COEFF * gap);
}

/** 器官位置投影到七格平面：取同高度、左右最接近的格（可能落在两格之间） */
export function projectOrganCells(position) {
  const height = Math.max(-3, Math.min(0, Math.round(Number(position?.height) || 0)));
  const side = Math.max(-2, Math.min(2, Math.round(Number(position?.side) || 0)));
  const cells = LEVEL_CELLS[height];
  const best = Math.min(...cells.map((cell) => Math.abs(getCellSide(cell) - side)));
  return cells.filter((cell) => Math.abs(getCellSide(cell) - side) === best);
}

/**
 * 动作者能不能直接碰到这块贴壁器官（§7.2.1）：前壁只限 Z0、后壁只限最深排；再看平面上是否同格或相邻。
 * 只有一排时两壁都碰得到。腔内（游离不定型）与卵黄的可及性由呼叫端判。
 */
export function canReachWallOrgan(occupants, fetus, position) {
  if (!position || !occupants.includes(fetus)) return false;
  const row = getFetusRow(fetus);
  if (position.face === 'anterior' && row !== 0) return false;
  if (position.face === 'posterior' && row !== getDeepestRow(occupants)) return false;
  const cell = getFetusCell(fetus);
  return projectOrganCells(position).some((target) => target === cell || arePlaneAdjacent(cell, target));
}

/** 共生核：只看平面距离，各排共用同一个投影（1.7.4）；回传最短步数 */
export function getPlaneDistanceToOrgan(fetus, position) {
  const cell = getFetusCell(fetus);
  return Math.min(...projectOrganCells(position).map((target) => getPlaneDistance(cell, target)));
}

// ── 指派格位 ─────────────────────────────────────────

function slotKey(row, cell) {
  return `${row}:${cell}`;
}

function setSlot(fetus, row, cell) {
  const info = WOMB_CELLS[cell];
  fetus.row = row;
  if (cell === 'H') {
    fetus.lane = 0;
    return;
  }
  fetus.lane = info.lane;
  fetus.descentStage = info.level;
}

/** 一层里还空着的格，照偏好排序：先接近 near（同组已放的成员），再居中，最后偏左 */
function freeCellsAt(taken, row, level, near = []) {
  const cells = LEVEL_CELLS[level].filter((cell) => !taken.has(slotKey(row, cell)));
  const score = (cell) => [
    near.length ? (near.some((other) => other === cell || arePlaneAdjacent(other, cell)) ? 0 : 1) : 0,
    Math.abs(getCellSide(cell)),
    getCellSide(cell),
  ];
  return cells.sort((a, b) => {
    const [sa, sb] = [score(a), score(b)];
    return sa[0] - sb[0] || sa[1] - sb[1] || sa[2] - sb[2];
  });
}

/**
 * 维持格位不变量（就地修改，可重复呼叫）：每格一胎、每排最多五胎；入盆以后保留原排原格、不占名额。
 * - 已有合法格位的照旧（冲突时 embryoId 小的保留），重画、读档、阵列反序都不改位置。
 * - 第一次（全部没有格位）当成旧档迁移：已入盆与 pinned（先露、前驱领头）先放 Z0，
 *   再照原阵列顺序、原高度逐排排；同囊／同殼的成员相邻摆放。
 * - 之后新来的（新着床、孕中孕破囊）照 embryoId 找第一排还有空位的格子。
 * pinned 是要优先留在 Z0 的胎儿集合。回传是否有改动。
 */
export function reconcileWombSlots(occupants, { pinned = new Set(), sacOf = () => 0 } = {}) {
  if (!Array.isArray(occupants) || occupants.length === 0) return false;
  const before = occupants.map((fetus) => `${fetus.row}:${fetus.lane}:${fetus.descentStage}`).join('|');
  const legacy = occupants.every((fetus) => !hasWombSlot(fetus));
  const taken = new Map();
  const counts = new Map();
  const count = (row) => counts.get(row) || 0;
  const occupy = (fetus, row, cell) => {
    setSlot(fetus, row, cell);
    if (cell !== 'H') taken.set(slotKey(row, cell), fetus);
    counts.set(row, count(row) + 1);
  };
  const placed = new Set();

  // 1.7.3：入盆以后（含互锁、产道）保留原排原格，不占七格与每排名额；旧档缺原排时沿用旧制 Z0
  const inletFetuses = [...occupants].sort(embryoOrder).filter(isPastInlet);
  for (const fetus of inletFetuses) {
    if (!hasWombSlot(fetus)) {
      fetus.row = 0;
      fetus.lane = 0;
    }
    placed.add(fetus);
  }

  if (!legacy) {
    for (const fetus of [...occupants].sort(embryoOrder)) {
      if (placed.has(fetus) || !hasWombSlot(fetus)) continue;
      const row = getFetusRow(fetus);
      const cell = getFetusCell(fetus);
      if (taken.has(slotKey(row, cell)) || count(row) >= ROW_CAPACITY) continue;
      occupy(fetus, row, cell);
      placed.add(fetus);
    }
  }

  // 停在 H 的胎儿保留原低位格当退回位置，补新来的胎儿时不摆进去；原格已有人就不保留
  // （不挤走别人、也不改留别格），退出时再找空格。旧档迁移没有可靠的原格，这一轮不保留，其余胎儿照旧制摆
  const reserved = new Set();
  if (!legacy) {
    for (const fetus of inletFetuses) {
      if (getDescentLevel(fetus) !== 0) continue;
      const key = slotKey(getFetusRow(fetus), getInletOriginCell(fetus));
      if (taken.has(key)) continue;
      taken.set(key, fetus);
      reserved.add(key);
    }
  }

  // 还没放的：旧档照原阵列顺序（pinned 先），新来的照 embryoId；同组成员接着放
  const rest = occupants.filter((fetus) => !placed.has(fetus));
  if (rest.length === 0) return before !== occupants.map((fetus) => `${fetus.row}:${fetus.lane}:${fetus.descentStage}`).join('|');
  const ordered = legacy
    ? [...rest.filter((fetus) => pinned.has(fetus)), ...rest.filter((fetus) => !pinned.has(fetus))]
    : [...rest].sort(embryoOrder);
  const queue = [];
  const queued = new Set();
  for (const fetus of ordered) {
    if (queued.has(fetus)) continue;
    const sac = sacOf(fetus);
    const group = sac ? ordered.filter((other) => sacOf(other) === sac) : [fetus];
    for (const member of group) {
      queued.add(member);
      queue.push(member);
    }
  }

  for (const fetus of queue) {
    const sac = sacOf(fetus);
    const mates = sac ? occupants.filter((other) => other !== fetus && placed.has(other) && sacOf(other) === sac) : [];
    const level = Math.min(-1, getDescentLevel(fetus));
    const mateRows = [...new Set(mates.map(getFetusRow))];
    const rowOrder = [];
    for (const row of mateRows) for (const r of [row, row + 1, row - 1]) if (r >= 0 && !rowOrder.includes(r)) rowOrder.push(r);
    for (let r = 0; rowOrder.length < mateRows.length * 3 + occupants.length + 1; r += 1) if (!rowOrder.includes(r)) rowOrder.push(r);
    let done = false;
    for (const row of rowOrder) {
      if (count(row) >= ROW_CAPACITY) continue;
      const near = mates.filter((mate) => Math.abs(getFetusRow(mate) - row) <= 1).map(getFetusCell);
      for (const lv of LEVEL_FALLBACK[level]) {
        const free = freeCellsAt(taken, row, lv, near);
        if (!free.length) continue;
        occupy(fetus, row, free[0]);
        placed.add(fetus);
        done = true;
        break;
      }
      if (done) break;
    }
  }

  // 旧档迁移：同一排、同一层的几胎照原阵列顺序由左到右摆（不必落在先算出的格子上）
  if (legacy) {
    const rows = new Map();
    for (const fetus of occupants) {
      if (isPastInlet(fetus)) continue;
      const key = `${getFetusRow(fetus)}:${getDescentLevel(fetus)}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(fetus);
    }
    for (const group of rows.values()) {
      const level = getDescentLevel(group[0]);
      const row = getFetusRow(group[0]);
      const open = LEVEL_CELLS[level].filter((cell) => !reserved.has(slotKey(row, cell)));
      const cells = open.length >= group.length ? open : LEVEL_CELLS[level];
      // 一胎居中（宫中 D）；多胎照原阵列顺序连续摆，原本左右相邻的迁移后仍相邻；入盆者保留的原格不摆
      const spread = group.length === 1 ? [cells[Math.floor((cells.length - 1) / 2)]] : cells.slice(0, group.length);
      const inOrder = [...group].sort((a, b) => occupants.indexOf(a) - occupants.indexOf(b));
      inOrder.forEach((fetus, i) => setSlot(fetus, getFetusRow(fetus), spread[i]));
    }
  }
  return before !== occupants.map((fetus) => `${fetus.row}:${fetus.lane}:${fetus.descentStage}`).join('|');
}

/** 这格有没有人：宫内胎儿本人，或停在 H 的胎儿保留的原格 */
function isCellHeld(occupants, row, cell, ignore = []) {
  const key = slotKey(row, cell);
  return occupants.some((other) => !ignore.includes(other) && (isPastInlet(other)
    ? reservedKeyOf(other) === key
    : getFetusRow(other) === row && getFetusCell(other) === cell));
}

/** 这一排这一层还有没有空格（不算 self 自己占的）；入口 H 由入盆竞争把关，不看排 */
export function hasFreeCell(occupants, row, level, self = null) {
  if (level >= 0) return true;
  return LEVEL_CELLS[level].some((cell) => !isCellHeld(occupants, row, cell, [self]));
}

/** 胎儿换层后补一个同排空格（照偏好）；没空格回传 false，不改 */
export function assignLaneAtLevel(occupants, fetus, level, { group = null } = {}) {
  if (level >= 0) {
    // 入盆、产道：保留原排原格（退出复归与递补用），只改高度
    fetus.descentStage = level;
    return true;
  }
  const row = getFetusRow(fetus);
  const taken = new Map();
  for (const other of occupants) {
    if (other === fetus) continue;
    if (!isPastInlet(other) && getFetusRow(other) === row) taken.set(slotKey(row, getFetusCell(other)), other);
    else if (reservedKeyOf(other).startsWith(`${row}:`)) taken.set(reservedKeyOf(other), other);
  }
  const free = freeCellsAt(taken, row, level, [getFetusCell(fetus)]);
  if (!free.length) return false;
  // 同囊（柔性）：落脚格要让整组仍连通，挑不到就不动
  if (group && group.length > 1) {
    const saved = snapshot(fetus);
    for (const cell of free) {
      setSlot(fetus, row, cell);
      if (isGroupConnected(group)) return true;
    }
    restore(fetus, saved);
    return false;
  }
  setSlot(fetus, row, free[0]);
  return true;
}

// ── 交换（先试排，再一起生效）─────────────────────────

/** 成员的完整格位 */
function snapshot(fetus) {
  return { row: fetus.row, lane: fetus.lane, descentStage: fetus.descentStage };
}

function restore(fetus, saved) {
  fetus.row = saved.row;
  fetus.lane = saved.lane;
  fetus.descentStage = saved.descentStage;
}

function validateLayout(occupants, { rigid = [], soft = [], shapes = new Map() } = {}) {
  const counts = new Map();
  // 停在 H 的胎儿保留的原格算有人：交换不能换进去
  const seen = new Set(occupants.map(reservedKeyOf).filter(Boolean));
  for (const fetus of occupants) {
    if (isPastInlet(fetus)) continue; // H、产道不占七格与每排名额
    const row = getFetusRow(fetus);
    counts.set(row, (counts.get(row) || 0) + 1);
    if ((counts.get(row) || 0) > ROW_CAPACITY) return 'row is full';
    const key = slotKey(row, getFetusCell(fetus));
    if (seen.has(key)) return 'cell clash';
    seen.add(key);
  }
  for (const group of [...rigid, ...soft]) if (!isGroupConnected(group)) return 'group split';
  for (const group of rigid) {
    const shape = shapes.get(group);
    if (shape && relativeShape(group) !== shape) return 'shell shape changed';
  }
  return '';
}

/** 同殼的相对形状（平移不变、各成员身分不计）：用来拒绝只动其中一胎的变形 */
function relativeShape(group) {
  const cells = group.map((fetus) => ({ row: getFetusRow(fetus), cell: getFetusCell(fetus) }));
  const minRow = Math.min(...cells.map((item) => item.row));
  return cells.map((item) => `${item.row - minRow}:${item.cell}`).sort().join(',');
}

/**
 * 两胎交换位置（推挤、跨排交换共用）。
 * - 同排相邻：对调格位。
 * - 相邻排同一格：一进一退（后排必须和前一排对应格的胎交换，空格不能直接前移）。
 * - 同殼（rigid）：整颗平移或翻转、保留形状；殼内两胎互换前后只能整颗翻转。同囊（soft）：交换后整组仍须连通。
 * 已入盆、互锁、产道与 locked 里的胎不能被换走。任何一组不通过就整笔取消，回传 { ok, reason }。
 * shellOf(fetus) 回传同殼成员（含自己），sacOf 回传同囊成员（含自己）。
 */
export function trySwapFetuses(occupants, a, b, { shellOf = (f) => [f], sacOf = (f) => [f], locked = new Set() } = {}) {
  if (!a || !b || a === b || !occupants.includes(a) || !occupants.includes(b)) return { ok: false, reason: 'missing fetus' };
  const movable = (fetus) => !isPastInlet(fetus) && !locked.has(fetus) && !fetus.inletIntruder;
  const shellA = shellOf(a);
  const shellB = shellOf(b);
  const sameShell = shellA.length > 1 && shellA.includes(b);
  const rowGap = Math.abs(getFetusRow(a) - getFetusRow(b));
  if (!areFetusesAdjacent(a, b) && !sameShell) return { ok: false, reason: 'not adjacent' };
  if (rowGap > 1) return { ok: false, reason: 'more than one row apart' };
  const moving = new Map();
  if (sameShell) {
    // 殼内两胎换前后：整颗翻转（格子集合不变，只是两胎对调）
    moving.set(a, { row: b.row, lane: b.lane, descentStage: b.descentStage });
    moving.set(b, { row: a.row, lane: a.lane, descentStage: a.descentStage });
  } else if (shellA.length > 1 || shellB.length > 1) {
    if (rowGap !== 1) return { ok: false, reason: 'a shell only moves as a whole across rows' };
    const [shell, other] = shellA.length > 1 ? [shellA, b] : [shellB, a];
    const delta = getFetusRow(other) - getFetusRow(shell === shellA ? a : b);
    const partners = new Map();
    for (const member of shell) {
      const row = getFetusRow(member) + delta;
      const cell = getFetusCell(member);
      const occupant = occupants.find((fetus) => !shell.includes(fetus) && !isPastInlet(fetus) && getFetusRow(fetus) === row && getFetusCell(fetus) === cell);
      moving.set(member, { row, lane: member.lane, descentStage: member.descentStage });
      if (occupant) {
        if (shellOf(occupant).length > 1) return { ok: false, reason: 'shells cannot swap with another shell' };
        partners.set(occupant, { row: getFetusRow(member), lane: occupant.lane, descentStage: occupant.descentStage, cell });
      } else if (!shell.some((mate) => getFetusRow(mate) === row && getFetusCell(mate) === cell)) {
        return { ok: false, reason: 'no partner to swap with in that row' };
      }
    }
    // 跨排各方向的胎数必须相等：殼往后移几格，就要有同样多的胎往前补
    const back = [...moving.keys()].filter((fetus) => moving.get(fetus).row !== getFetusRow(fetus)).length;
    if (back !== partners.size) return { ok: false, reason: 'cross-row counts do not balance' };
    for (const [partner, slot] of partners) moving.set(partner, slot);
  } else {
    moving.set(a, { row: b.row, lane: b.lane, descentStage: b.descentStage });
    moving.set(b, { row: a.row, lane: a.lane, descentStage: a.descentStage });
  }
  for (const fetus of moving.keys()) if (!movable(fetus)) return { ok: false, reason: 'a locked fetus cannot be moved' };
  const saved = new Map([...moving.keys()].map((fetus) => [fetus, snapshot(fetus)]));
  const rigid = [...new Set([...moving.keys()].map((fetus) => shellOf(fetus)).filter((group) => group.length > 1))];
  const soft = [...new Set([...moving.keys()].map((fetus) => sacOf(fetus)).filter((group) => group.length > 1))];
  const shapes = new Map(rigid.map((group) => [group, relativeShape(group)]));
  for (const [fetus, slot] of moving) {
    fetus.row = slot.row;
    fetus.lane = slot.lane;
    fetus.descentStage = slot.descentStage;
  }
  const reason = validateLayout(occupants, { rigid: rigid.filter((group) => !sameShell || !group.includes(a)), soft, shapes });
  if (reason) {
    for (const [fetus, slot] of saved) restore(fetus, slot);
    return { ok: false, reason };
  }
  return { ok: true, moved: [...moving.keys()] };
}

// ── 娩出遞补 ─────────────────────────────────────────

/**
 * 只有胎儿真正娩出才释出名额：由 Z1 补 Z0、Z2 补 Z1……依序向后，一次每胎最多前移一排，
 * 优先保留原格与高度；同殼整颗平移，补不进去就留空缺；不继承 H 或先露权。回传有没有移动。
 */
export function promoteAfterDelivery(occupants, { shellOf = (f) => [f], sacOf = (f) => [f], locked = new Set() } = {}) {
  let moved = false;
  const done = new Set();
  const maxRow = getDeepestRow(occupants);
  for (let row = 1; row <= maxRow; row += 1) {
    const front = row - 1;
    // 1.7.3：H、产道不占名额；停在 H 的胎儿保留的原格不能被递补占走
    const countOf = (r) => occupants.filter((fetus) => !isPastInlet(fetus) && getFetusRow(fetus) === r).length;
    const freeAt = (r, cell, ignore = []) => !isCellHeld(occupants, r, cell, ignore);
    const candidates = occupants.filter((fetus) => getFetusRow(fetus) === row && !done.has(fetus) && !isPastInlet(fetus) && !locked.has(fetus))
      .sort((x, y) => getDescentLevel(y) - getDescentLevel(x) || embryoOrder(x, y));
    for (const fetus of candidates) {
      if (done.has(fetus)) continue;
      const shell = shellOf(fetus);
      if (shell.length > 1) {
        // 整颗蛋往前一排：每个成员的新格都要空着（或是自己殼内让出的）
        if (shell.some((member) => done.has(member) || locked.has(member))) continue;
        const entering = shell.filter((member) => getFetusRow(member) === row).length;
        if (countOf(front) + entering > ROW_CAPACITY) continue;
        if (!shell.every((member) => freeAt(getFetusRow(member) - 1, getFetusCell(member), shell))) continue;
        for (const member of shell) {
          member.row = getFetusRow(member) - 1;
          done.add(member);
        }
        moved = true;
        continue;
      }
      if (countOf(front) >= ROW_CAPACITY) break;
      const saved = snapshot(fetus);
      const cell = getFetusCell(fetus);
      let target = freeAt(front, cell) ? cell : null;
      if (!target) {
        for (const level of LEVEL_FALLBACK[getDescentLevel(fetus)] || UTERINE_LEVELS) {
          target = LEVEL_CELLS[level].find((c) => freeAt(front, c)) || null;
          if (target) break;
        }
      }
      if (!target) continue;
      setSlot(fetus, front, target);
      const sac = sacOf(fetus);
      if (sac.length > 1 && !isGroupConnected(sac)) {
        restore(fetus, saved);
        continue;
      }
      done.add(fetus);
      moved = true;
    }
  }
  return moved;
}

// ── 多胎抢入盆（§1.7.2 多胎搶入盆）────────────────────

export const INLET_PRESENTATION_FACTOR = Object.freeze({ head: 1.15, breech: 1, egg: 1, amorphous: 1, oblique: 0.85, transverse: 0.7 });
export const INLET_LEAD_BONUS = 1.15;
export const INLET_WIN_MIN = 0.15;
export const INLET_WIN_MAX = 0.85;
export const INLET_TIE_MAX = 0.45;

const clampTo = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * 入盆竞争力 E = W × 活动倍率 × V × P × B × D（单位＝独立胎、同囊各自、同殼整颗）。
 * depth 为深度倍率 D（见 getInletDepthFactor），单排或省略时为 1。
 */
export function getInletStrength({ weight = 1, activity = 1, health = 50, presentation = 'head', isLead = false, depth = 1 } = {}) {
  const W = clampTo(Math.sqrt(Math.max(0, Number(weight) || 0)), 0.6, 1.8);
  const V = clampTo((Number(health) || 0) / 40, 0.25, 1);
  const P = INLET_PRESENTATION_FACTOR[presentation] ?? 1;
  const B = isLead ? INLET_LEAD_BONUS : 1;
  const D = Number.isFinite(Number(depth)) && Number(depth) > 0 ? Number(depth) : 1;
  return W * (Number(activity) || 1) * V * P * B * D;
}

/** 单位 1 的胜率与僵持机率；u 为宫压比，prodromal 只有产兆前驱允许僵持 */
export function getInletOdds(e1, e2, { u = 0, prodromal = false } = {}) {
  const ratio = clampTo(Number(u) || 0, 0, 1);
  const gamma = 1 + 0.8 * ratio;
  const a = Math.max(1e-9, e1) ** gamma;
  const b = Math.max(1e-9, e2) ** gamma;
  const win = clampTo(a / (a + b), INLET_WIN_MIN, INLET_WIN_MAX);
  const close = Math.min(e1, e2) / Math.max(e1, e2, 1e-9);
  const tie = prodromal ? clampTo(INLET_TIE_MAX * close * close * (1 - 0.6 * ratio), 0, INLET_TIE_MAX) : 0;
  return { win, tie, gamma, close };
}

/** 结算一轮：回传 { tie, winner: 0 | 1, ...odds }；random 由呼叫端给决定性种子，重算不重掷 */
export function resolveInletContest(e1, e2, { u = 0, prodromal = false, random = Math.random } = {}) {
  const odds = getInletOdds(e1, e2, { u, prodromal });
  if (random() < odds.tie) return { ...odds, tie: true, winner: null, pTie: odds.tie };
  return { ...odds, pTie: odds.tie, tie: false, winner: random() < odds.win ? 0 : 1 };
}

// ── 多方同轮（1.7.3 中央入口）────────────────────────
// 三个以上单位同轮：各自 E^γ / Σ E^γ 一次抽出胜者，不逐对淘汰；15%～85% 限幅用于两者竞争，多方只套单一单位 85% 上限。
// 僵持只看竞争力最高的两个单位（同分等机率选），只有这一对记推挤、整轮最多扣一次母体活力。
// 呼叫端把单位照稳定的身分（例如最小 embryoId）排好再传入；机率与单位顺序无关，顺序只决定乱数对应到谁。

const SAME_STRENGTH = (a, b) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));

/** 竞争力最高的两个单位的所有可能组合（同分时可能不止一组）：回传 [[i, j], ...]，i、j 照传入顺序 */
function getTopPairs(strengths) {
  const order = strengths.map((value, index) => ({ value, index })).sort((a, b) => b.value - a.value || a.index - b.index);
  const top = order[0].value;
  const firsts = order.filter((item) => SAME_STRENGTH(item.value, top));
  if (firsts.length >= 2) {
    const pairs = [];
    for (let i = 0; i < firsts.length; i += 1) for (let j = i + 1; j < firsts.length; j += 1) pairs.push([firsts[i].index, firsts[j].index]);
    return pairs;
  }
  const second = order[1].value;
  return order.filter((item) => item !== firsts[0] && SAME_STRENGTH(item.value, second)).map((item) => [firsts[0].index, item.index]);
}

/**
 * 一轮入盆的机率（不掷骰）：probs 为各单位胜率（总和为 1），tie 为僵持机率，pairs 为可能记僵持的最高两单位。
 * 一个单位：必胜；两个单位：沿用 getInletOdds（含 15%～85% 限幅）；三个以上：E^γ / Σ E^γ，单一单位最多 85%。
 */
export function getInletRoundOdds(strengths, { u = 0, prodromal = false } = {}) {
  const list = (Array.isArray(strengths) ? strengths : []).map((value) => Math.max(1e-9, Number(value) || 0));
  if (list.length === 0) return { probs: [], tie: 0, pairs: [], gamma: 1 };
  if (list.length === 1) return { probs: [1], tie: 0, pairs: [], gamma: 1 + 0.8 * clampTo(Number(u) || 0, 0, 1) };
  if (list.length === 2) {
    const odds = getInletOdds(list[0], list[1], { u, prodromal });
    return { probs: [odds.win, 1 - odds.win], tie: odds.tie, pairs: [[0, 1]], gamma: odds.gamma };
  }
  const gamma = 1 + 0.8 * clampTo(Number(u) || 0, 0, 1);
  const powered = list.map((value) => value ** gamma);
  const total = powered.reduce((sum, value) => sum + value, 0);
  const pairs = getTopPairs(list);
  const [i, j] = pairs[0];
  const tie = getInletOdds(list[i], list[j], { u, prodromal }).tie;
  return { probs: capInletWinShare(powered.map((value) => value / total)), tie, pairs, gamma };
}

/**
 * 多方的单一单位上限（2026-12-14 定案）：任一单位胜率最多 85%，超出部分按其余单位原比例分回，总和仍为 1。
 * 与两方限幅衔接：加入弱势第三方不会让最强者的胜率超过两方时的上限。多方不设 15% 下限。
 */
function capInletWinShare(probs) {
  const top = probs.indexOf(Math.max(...probs));
  if (probs[top] <= INLET_WIN_MAX) return probs;
  const rest = 1 - probs[top];
  const share = 1 - INLET_WIN_MAX;
  return probs.map((p, i) => (i === top ? INLET_WIN_MAX : (rest > 0 ? p * (share / rest) : share / (probs.length - 1))));
}

/**
 * 结算一轮（任意单位数）：回传 { tie, winner（索引或 null）, pair（记僵持的两单位索引）, probs, pTie }。
 * 两个单位时乱数用法与 resolveInletContest 完全相同（先掷僵持、再掷胜负），单排旧结果不变。
 * 三个以上：同分要选最高两单位时才多掷一次，接着掷僵持，最后依累积机率抽出唯一胜者。
 */
export function resolveInletRound(strengths, { u = 0, prodromal = false, random = Math.random } = {}) {
  const odds = getInletRoundOdds(strengths, { u, prodromal });
  const n = odds.probs.length;
  if (n === 0) return { ...odds, tie: false, winner: null, pair: null, pTie: 0 };
  if (n === 1) return { ...odds, tie: false, winner: 0, pair: null, pTie: 0 };
  let pair = odds.pairs[0];
  if (n > 2 && odds.pairs.length > 1) pair = odds.pairs[Math.min(odds.pairs.length - 1, Math.floor(random() * odds.pairs.length))];
  if (random() < odds.tie) return { ...odds, tie: true, winner: null, pair, pTie: odds.tie };
  const roll = random();
  if (n === 2) return { ...odds, tie: false, winner: roll < odds.probs[0] ? 0 : 1, pair, pTie: odds.tie };
  let acc = 0;
  let winner = n - 1;
  for (let index = 0; index < n; index += 1) {
    acc += odds.probs[index];
    if (roll < acc) {
      winner = index;
      break;
    }
  }
  return { ...odds, tie: false, winner, pair, pTie: odds.tie };
}

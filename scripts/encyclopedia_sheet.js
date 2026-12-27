// 百科资料卡（物种与衍生）的 HTML：给人看的排版，不是提示词。数值与白话句子来自 rules.js 的 buildRaceEncyclopediaView。
import { buildGrowthChartSvg } from './growth_chart.js';
import { buildRaceEncyclopediaView, getEmbryoTypeReferenceText } from './prompts/rules.js';
import { raceIconSvg } from './race_icons.js';
import { METABOLISM_TYPES, OUTLET_LAYOUT_LABELS, getBaseRaceName, getRaceCanalTexture, getRaceDisplayName, getRaceOutletOptions, getRacePhysiologyProfile, getRaceSwordSuggestion } from './race_config.js';
import { describeOutletLook } from './outlet_look.js';
import { describeSwordTraits } from './sires.js';
import { getPouchDefault } from './belly_pouch.js';
import { getRaceDiapauseMode } from './diapause.js';
import * as eggApi from './egg_incubation.js';

// v1.8.2 核心合入前只读桥接：egg_incubation.js 汇出 getThermalSexRule 后自动改走正式入口。
const PRE_MERGE_TSD_FALLBACK = Object.freeze({
  龟族: { mode: 'egg', cool: 30, hot: -30 },
  冢雉族: { mode: 'egg', cool: 30, hot: -30 },
  怪爬虫类: { mode: 'egg', cool: -30, hot: -30 },
  蜥蜴人: { mode: 'egg', cool: -30, hot: -30 },
  鳄族: { mode: 'egg', cool: -30, hot: -30 },
  怪鱼类: { mode: 'egg', cool: -30, hot: 30 },
  渊蛟族: { mode: 'womb', cool: -30, hot: -30 },
  避役族: { mode: 'womb', cool: -30, hot: -30 },
  鱼人: { mode: 'womb', cool: 0, hot: 30 },
  人鱼: { mode: 'womb', cool: 0, hot: 30 },
  鲛人: { mode: 'womb', cool: 0, hot: 30 },
  蝾螈族: { mode: 'womb', cool: 0, hot: 30 },
  蛙族: { mode: 'womb', cool: 0, hot: 30 },
  河童: { mode: 'womb', cool: 0, hot: 30 },
  本耶普: { mode: 'womb', cool: -15, hot: 0 },
  宝石人: { mode: 'womb', cool: 15, hot: -15 },
});

function resolveThermalSexRule(race) {
  if (typeof eggApi.getThermalSexRule === 'function') return eggApi.getThermalSexRule(race);
  const base = getBaseRaceName(race);
  return PRE_MERGE_TSD_FALLBACK[base] || null;
}

function formatThermalSexRow(rule) {
  if (!rule) return null;
  const place = rule.mode === 'womb' ? '孕中期子宫内感温' : '孵蛋中段感温';
  const dir = (val) => (val > 0 ? `偏雄 +${Math.round(val)}%` : val < 0 ? `偏雌 ${Math.round(val)}%` : '无偏移');
  return {
    label: '感温性别',
    value: rule.mode === 'womb' ? '胎内感温（TSD）' : '蛋内感温（TSD）',
    note: `${place}决定性别：偏冷 ${dir(Number(rule.cool) || 0)}，偏热 ${dir(Number(rule.hot) || 0)}；感温结束前性别尚未决定。`,
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 一行白话的说明；多行的（Flux 描述：总述、[平衡]、[正极]、[负极]）逐行分开，方括号标签做成粗体小标，
 * 免得整段挤成一堵字墙
 */
function renderNoteHtml(note) {
  const lines = String(note || '').split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length <= 1) return `<small class="bs-bt-sheet-note">${escapeHtml(lines[0] || '')}</small>`;
  return `<small class="bs-bt-sheet-note bs-bt-sheet-note--lines">${lines.map((line) => {
    const tagged = line.match(/^\[([^\]]{1,8})\]\s*(.*)$/);
    return tagged
      ? `<span class="bs-bt-sheet-note-line"><b class="bs-bt-sheet-note-tag">${escapeHtml(tagged[1])}</b>${escapeHtml(tagged[2])}</span>`
      : `<span class="bs-bt-sheet-note-line">${escapeHtml(line)}</span>`;
  }).join('')}</small>`;
}

/** 百科资料卡：标题列（图示、名称、标签）、短敘述、分组的「栏名／数值／一行白话」，另可附折叠段落 */
export function renderSheetHtml({ title, icon = '', tags = [], introduction = '', sections = [], extra = '' }) {
  const rowHtml = (row) => `
      <div class="bs-bt-sheet-row">
        <span class="bs-bt-sheet-label">${escapeHtml(row.label)}</span>
        <span class="bs-bt-sheet-value">${escapeHtml(row.value)}</span>
        ${row.note ? renderNoteHtml(row.note) : ''}
        ${row.chartHtml || ''}
      </div>`;
  return `
    <div class="bs-bt-sheet-head">
      ${icon ? `<span class="bs-bt-sheet-icon" aria-hidden="true">${icon}</span>` : ''}
      <div class="bs-bt-sheet-heading">
        <div class="bs-bt-sheet-title">${escapeHtml(title)}</div>
        <div class="bs-bt-sheet-tags">${tags.map((tag) => `<span class="bs-bt-sheet-tag">${escapeHtml(tag)}</span>`).join('')}</div>
      </div>
    </div>
    ${introduction ? `<p class="bs-bt-sheet-intro">${escapeHtml(introduction)}</p>` : ''}
    ${sections.map((section) => `
    <details class="bs-bt-track-section bs-bt-sheet-section bs-bt-sheet-fold">
      <summary class="bs-bt-track-section-title">${escapeHtml(section.title)}</summary>
      ${section.rows.map(rowHtml).join('')}
    </details>`).join('')}
    ${extra}`;
}

// 外口布局写成百科的说法（这一族本来长什么样，不讲系统怎么用）
const LAYOUT_LORE = Object.freeze({
  separate: '阴道、尿道与肛门各自分开，与人类相同。',
  urogenital: '尿生殖共道：尿道与阴道共用一个非管状外口（无独立可见尿道口，体内可有尿道），肛门另外分开。',
  cloaca: '泄殖腔：排泄与生殖共用一个外口，没有独立的肛门。',
  tube: '产道末端延伸成一根管，交配与生产都经过管口；肛门另外分开。',
});
const VARIANT_LORE = Object.freeze({
  separate: '下身化为人形的个体，外口与人类一样分开。',
  urogenital: '保留兽类下半身或偏兽生理结构的个体，尿道与阴道可共用一个非管状外口、肛门独立。',
  cloaca: '以鸟、爬虫、虫或异星真身示人时，外口是泄殖腔。',
  tube: '带产卵管或管状末端的个体，产道末端是一根管。',
});
/** 百科全称对照（键名简短、百科标题保留完整称呼） */
const ENCYCLOPEDIA_FULL_NAMES = Object.freeze({
  伊斯族: '伊斯之伟大种族',
});
/** 1.7.6 通用变速的百科叙事范例（仅供参考，不写死专属触发门槛或切换时程） */
export const SPEED_STATE_LORE_EXAMPLES = Object.freeze({
  飞棍: {
    title: '节律变速范例（参考）',
    rows: [
      { label: '母星强磁场', value: '预设步调（×1）', note: '高速自转母星的强磁场环境：依种族本底运作，孕期与需求节奏极促。' },
      { label: '太空低磁／失磁', value: '参考：孕速 ×0.1～0.3／需求 ×0.3～0.5', note: '远离母星进入低磁或失磁境域时，生物钟失锁、代谢与孕速双双放缓；实际倍率由剧情与通用变速状态决定，不写死固定阈值。' },
      { label: '磁环稳频／恢复', value: '参考：需求 ×0.7～1', note: '重返磁场或启用模拟磁环时节律回稳，常伴随主观时间错位感。' },
    ],
  },
  蜂鸟: {
    title: '节律变速范例（参考）',
    rows: [
      { label: '日间活跃', value: '预设步调（×1）', note: '维持高代谢种族本底，日间须频密摄取高糖花蜜与热能。' },
      { label: '夜间／低能蛰伏', value: '参考：需求 ×0.15～0.3／孕速 ×0.4～0.7', note: '能量见底或入夜寒冷时可沉入低温低心率蛰伏节流；仅作剧情参考，不得仅因入夜强制触发。' },
      { label: '晨起复温', value: '参考：需求 ×1.2～1.5', note: '苏醒复温期短暂耗能回升，补充温热花蜜后回到常规节律。' },
    ],
  },
});

/**
 * 生殖器（1.6.0）：这一族的外口、外观、产道、雄性的剑与育儿袋，照外阴分页与子宫剖面用的同一份种族表写成百科的说法。
 */
export function buildGenitalSection(race) {
  const options = getRaceOutletOptions(race);
  const layout = options[0];
  const variants = options.slice(1).map((value) => VARIANT_LORE[value]).filter(Boolean);
  const look = describeOutletLook({ race });
  const texture = getRaceCanalTexture(race);
  const sword = describeSwordTraits(getRaceSwordSuggestion(race));
  const thermalRow = formatThermalSexRow(resolveThermalSexRule(race));
  const rows = [
    { label: '外口', value: OUTLET_LAYOUT_LABELS[layout], note: [LAYOUT_LORE[layout], ...variants].join('') },
    ...(look ? [{ label: '外观', value: `${look}。` }] : []),
    { label: '产道', value: texture ? texture.replace(/（.*）$/, '') : '血肉', note: texture ? `内壁是${texture.replace(/^[^（]*（|）$/g, '')}，不是湿热的肉壁。` : '内壁是柔软的肉褶。' },
    { label: '雄性', value: sword ? `${sword}。` : '与人类相仿。' },
    ...(getPouchDefault(race) === 'on' ? [{
      label: '育儿袋',
      value: '有',
      note: getBaseRaceName(race) === '海马族'
        ? '雄性下腹有一道育儿袋口，受精卵与幼体在袋里发育成长，到能离袋为止。'
        : '下腹有一道袋口，幼体出生后在袋里长大，到能离袋为止。',
    }] : []),
    ...(thermalRow ? [thermalRow] : []),
  ];
  return { title: '生殖器', rows };
}

/**
 * 标签（1.6.0 起多几个）：一眼要知道的身体特征。跟人类一样的不标（恒温、分离开口、无乏情、男女各半、人类体型）。
 */
export function buildRaceTraitTags(race) {
  const profile = getRacePhysiologyProfile(race) || {};
  const tags = [];
  const layout = getRaceOutletOptions(race)[0];
  if (layout === 'urogenital') tags.push('尿生殖共道');
  else if (layout === 'cloaca') tags.push('泄殖腔');
  else if (layout === 'tube') tags.push('管状外口');
  if (getPouchDefault(race) === 'on') tags.push('育儿袋');
  const texture = getRaceCanalTexture(race);
  if (texture) tags.push(`${texture.replace(/（.*）$/, '')}产道`);
  const metabolism = METABOLISM_TYPES[profile.metabolismType];
  if (metabolism && profile.metabolismType !== 'warm') tags.push(metabolism.label);
  if (profile.aquatic) tags.push('水栖');
  if (profile.solitary) tags.push('独居');
  if (Number(profile.spermStorageDays) > 0) tags.push('储精');
  if (getRaceDiapauseMode(race)) tags.push('沉睡之种');
  if (Number(profile.dormancyDays) > 0) tags.push(Number(profile.seasonCycles) > 1 ? '繁殖季' : '有乏情');
  if (profile.genderRatio === null) tags.push('雌雄同体');
  else if (profile.genderRatio === -1) tags.push('无性');
  else if (Number(profile.genderRatio) === 0) tags.push('全雌');
  else if (Number(profile.genderRatio) === 100) tags.push('全雄');
  if (resolveThermalSexRule(race)) tags.push('感温性别');
  const size = Number(profile.bodySize);
  if (profile.bodySize === null || profile.bodySize === undefined) tags.push('体型可变');
  else if (Number.isFinite(size) && size >= 5.5) tags.push('大型');
  else if (Number.isFinite(size) && size <= 3) tags.push('小型');
  return tags;
}

/** 物种资料卡；生长型那一栏附胎量曲线，胚型的长篇设定收在折叠段落 */
export function renderRaceSheetHtml(race) {
  const view = buildRaceEncyclopediaView(race);
  if (!view) return `<p class="bs-bt-sheet-intro">${escapeHtml(race)}：暂无资料。</p>`;
  const lore = getEmbryoTypeReferenceText(view.embryoType).split('\n').filter(Boolean);
  const loreHtml = lore.length > 0 ? `
    <details class="bs-bt-track-section bs-bt-sheet-section bs-bt-sheet-fold bs-bt-sheet-lore">
      <summary class="bs-bt-track-section-title">胚型设定：${escapeHtml(view.embryoType)}</summary>
      ${lore.slice(1).map((line) => `<p>${escapeHtml(line.replace(/^-/, ''))}</p>`).join('')}
    </details>` : '';
  const displayName = getRaceDisplayName(race);
  const fullName = ENCYCLOPEDIA_FULL_NAMES[race];
  const speedExample = SPEED_STATE_LORE_EXAMPLES[race];
  return renderSheetHtml({
    title: displayName !== race ? `${displayName}（原：${race}）` : fullName ? `${race}（${fullName}）` : race,
    icon: raceIconSvg({ race }),
    tags: [...view.tags, ...buildRaceTraitTags(race)],
    introduction: view.introduction,
    sections: view.sections.map((section) => ({
      ...section,
      rows: section.rows.map((row) => (row.chart === 'growth'
        ? { ...row, chartHtml: `<div class="bs-bt-sheet-chart">${buildGrowthChartSvg(view.growthShape)}<small class="bs-bt-sheet-note">实线是这一族，虚线是人类型；横线是足月的胎量。</small></div>` }
        : row)),
    })).concat([buildGenitalSection(race), ...(speedExample ? [speedExample] : [])]),
    extra: loreHtml,
  });
}

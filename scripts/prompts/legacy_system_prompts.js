// 旧版原厂追踪系统提示的指纹（1.7.6）：设定里会存着整份提示，更新扩充后不会自己换新。
// 只有整份与某一版原厂文字完全相同才换成新版；改过一个字就算使用者自己的，不动。
// 每次改 DEFAULT_SYSTEM_PROMPT 并发布后，把被取代的那一版加进来。

/** 指纹是「字数:杂凑」（cyrb53）：只用来认已知的原厂文字，不必把每一版全文都带着 */
export function fingerprintSystemPrompt(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}:${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

const LEGACY_SYSTEM_PROMPT_FINGERPRINTS = new Set([
  '830:1sxebrqdwpr', // 2026-04-12 起
  '877:1vfy13knixf', // 2026-05-13 起
  '906:hoaqgf6zwo', // 2026-05-17 起
  '906:1311yxhcgfi', // 2026-05-24 起
  '1092:sx5twztl6g', // 2026-05-27 起
  '1235:jeu69ejscu', // 2026-07-19 起
  '1544:1veyej7izlt', // 2026-07-27 起
  '1604:2af3wryzetr', // 2026-08-16 起
  '1604:z81lqzj82d', // 2026-09-13 起
  '1623:oa0aoml6hg', // 2026-09-19 起
  '1590:uberpba06e', // 2026-09-24 起
  '1636:hsahtn2h87', // 2026-09-25 起
  '1672:2dp1ypdb6ra', // 2026-09-26 起
  '1779:1fq2rpzyos7', // 2026-10-02 起
  '1857:1vm4intg0a9', // 2026-10-03 起
  '1632:fsc1oqmqgc', // 2026-11-07 起
  '1830:2dl6xeiasmx', // 2026-11-07 起
  '1816:sn41d1b5e1', // 2026-11-07 起
  '1643:ulo98aw4qi', // 2026-11-21 起
  '1695:g3t951hm3w', // 2026-11-23 起
  '1694:1p75wjsje5i', // 2026-11-26 起
  '1795:1y7zc2rq9on', // 2026-12-04 起
  '1819:14b0o32efa1', // 2026-12-06 起
  '1904:izz7317bgu', // 2026-12-18 起
  '2465:1puttnryi58', // 1.7.6 起
  '2475:17jb5wvl6wy', // 1.8.2
]);
const LEGACY_LENGTHS = new Set([...LEGACY_SYSTEM_PROMPT_FINGERPRINTS].map((entry) => Number(entry.split(':')[0])));

/** 整份就是某一版旧原厂提示（只容许头尾空白与换行符号不同） */
export function isLegacySystemPrompt(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n').trim();
  // 设定读取很频繁：字数对不上就不必算
  return LEGACY_LENGTHS.has(text.length) && LEGACY_SYSTEM_PROMPT_FINGERPRINTS.has(fingerprintSystemPrompt(text));
}

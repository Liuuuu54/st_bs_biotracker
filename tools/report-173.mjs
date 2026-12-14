// node tools/report-173.mjs main.json pair.json conversion.json old.json docs/v173-calibration.md
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [main, pair, conv, old] = process.argv.slice(2,6).map(path => JSON.parse(readFileSync(path,'utf8')));
const levels = { abusive:'虐孕', neglect:'疏忽', unaware:'未察覺', normal:'一般', attentive:'用心', devoted:'悉心安胎' };
const types = ['胎生','卵胎生','卵生','胎转卵生','不定型'];
const atLabor = r => /产兆前驱|产程/.test(r.stage) && r.remaining === r.rows.length;
const rows = (runs,g,c) => runs.filter(r=>r.group===g && r.care===c);
const mean = (list,field,n=2) => {
  const v = list.map(typeof field==='string' ? f=>f[field] : field).filter(Number.isFinite);
  return v.length ? (v.reduce((a,b)=>a+b,0)/v.length).toFixed(n) : '—';
};
const count = (a,fn) => a.filter(fn).length;
const lines = ['# 1.7.3 六檔安胎全孕程校準','',
  '本輪保留六檔倍率、50% 供養下限及第 196 日截止。第 98 日改用角色種子和胎囊成員識別碼抽籤，避免其他行為提前消耗亂數而改判。既有分歧沿用存檔。','',
  '## 方法與樣本',''];
function table(title, note, head, data) {
  lines.push('## '+title,'',note,'','| '+head.join(' | ')+' |','|---'+'|---:'.repeat(head.length-1)+'|',
    ...data.map(a=>'| '+a.join(' | ')+' |'),'');
}
const six = fn => Object.entries(levels).map(([c,label])=>[label,...fn(c)]);
const natural = (g,c) => rows(main,g,c).filter(atLabor).flatMap(r=>r.rows);
const fixed = (g,c,routine=true,drug=false) => rows(pair,g,c).filter(r=>r.step===7 && r.routine===routine && r.drug===drug).flatMap(r=>r.rows);
const average = (a,k) => mean(a,k,1);
const labels = { '胎转卵生':'胎轉卵生', mixed5:'混合五胎', mixed10:'混合十胎', milk5:'卵胎生五胎', milk5eggs:'卵胎生五胎有伴生卵', placenta5:'胎生五胎' };
const n = rows(main,'胎生','normal').length;
const m = rows(conv,'胎转卵生','normal').length;
const k = rows(old,'胎生','normal').length;
assert.ok(n && m && k && pair.every(r=>r.rows.every(f=>f.day===252)));
assert.ok(main.every(r=>/产兆前驱|产程|产后恢复/.test(r.stage)));
lines.push('從有效孕日 1 起算，初始健康 50、相對胎重 1、母體代謝免疫。人類母胎、正常窩數 1 為主組。除另列物種外，只換胚型，保留人類生長型。固定角色、器官和行為的隨機種子，配對比較六檔。','',
  '自然組 '+main.length+' 次，每格 '+n+' 組種子，開例行事件、無藥。按週界推進，第 196 有效孕日起改為每個故事日觀察。採首次觀察到前驅或產程、全窩仍在場的樣本。'+count(main,atLabor)+' 次符合。提早離場或已有成員離場的樣本不混入均值，不能從這些均值推算活產率。終點是發動觀察值，未追蹤產後。','',
  '固定組 '+pair.length+' 次，保護妊娠至第 252 日，分別比較例行事件與普通保胎藥的開關。每格 '+k+' 組種子，前兩組另跑逐日推進。舊版用 3b47161 的同條件 '+old.length+' 次。胎轉卵另擴到每檔 '+m+' 組，包含自然組的前 '+n+' 組。','');
table('單胎發動時的健康與相對胎重','每格為健康／胎重。樣本數依表頭順序。','檔位 胎生 卵胎生 卵生 胎轉卵生 不定型 樣本數'.split(' '),six(c=>{
 const groups=types.map(t=>natural(t,c));
 return [...groups.map(a=>average(a,'health')+'／'+mean(a,'weight',3)),groups.map(a=>a.length).join('／')];
}));
table('一般卵生','以 0.78 為卵黃目標。M 是成熟度，I 是完整度。早熟組採仙鶴，實際孕速也會影響可觸發的行為次數。','檔位 人類存量 達標數 M I 仙鶴存量 達標數'.split(' '),six(c=>{
 const a=natural('卵生',c), b=natural('early',c);
 const hit=v=>count(v,f=>f.reserve>=0.78-1e-9)+'/'+v.length;
 return [mean(a,'reserve',4),hit(a),mean(a,'maturity',3),mean(a,'integrity',3),mean(b,'reserve',4),hit(b)];
}));
table('胎轉卵單胎','人類以全部起始樣本作轉卵率分母，未達第 98 日者仍在分母內。轉卵日只平均成功者。白澤採兩段型，按自身有效孕日追蹤。','檔位 到達98日 候選數 成功數 成功率 轉卵日 白澤成功數'.split(' '),six(c=>{
 const a=rows(conv,'胎转卵生',c).flatMap(r=>r.rows);
 const b=rows(main,'valley',c).flatMap(r=>r.rows);
 return [count(a,f=>f.h98!=null), count(a,f=>f.candidate),count(a,f=>f.convert),mean(a,f=>f.convert?100:0,1)+'%',mean(a,'convert'),count(b,f=>f.convert)+'/'+b.length];
}));
for(const [g,title] of [['mixed5','人類五胎'],['mixed10','人類十胎'],['litter5','正常窩數 4.538 的五胎']]) {
 table(title+'混合妊娠','每五胎各含一種胚型。大窩母體採觸手怪，胎兒仍用人類。轉卵數以所有起始胎轉卵胎兒為分母，其餘欄僅計全窩在場者。','檔位 窩數 發動日 卵黃存量 轉卵數 核健康98日 核健康196日 核健康發動時'.split(' '),six(c=>{
  const runs=rows(main,g,c), a=runs.filter(atLabor), f=a.flatMap(r=>r.rows);
  const core=f.filter(x=>x.type==='不定型'), b=runs.flatMap(r=>r.rows).filter(x=>x.type==='胎转卵生');
  return [a.length,average(a,r=>r.rows[0].day),mean(f.filter(x=>x.type==='卵生'),'reserve',3),count(b,x=>x.convert)+'/'+b.length,...['h98','h196','health'].map(key=>average(core,key))];
 }));
}
table('卵胎生補食','五胎各自起始 0 或 3 顆伴生卵，平均食用量按每胎剩餘量推算。單胎孵出日為首次觀察日，早於第 196 日的記錄可能有數日誤差。','檔位 單胎孵出日 五胎健康 無卵發動日 有卵健康 有卵發動日 食用量'.split(' '),six(c=>{
 const a=natural('milk5',c), b=natural('milk5eggs',c);
 return [average(natural('卵胎生',c),'hatch'),average(a,'health'),average(a,'day'),average(b,'health'),average(b,'day'),mean(b,f=>3-f.left)];
}));
table('事件與用藥對照','第 252 日單胎。停事件時量卵黃沉積。開事件時列無藥／普通保胎藥的完整度。','檔位 關事件卵黃 開事件卵黃 蛋殼完整度 共生核完整度'.split(' '),six(c=>{
 const integrity=g=>[false,true].map(d=>mean(fixed(g,c,true,d),'integrity',4)).join('／');
 return [mean(fixed('卵生',c,false),'reserve',4),mean(fixed('卵生',c),'reserve',4),integrity('卵生'),integrity('不定型')];
}));
table('與 1.7.2 的配對差異','第 252 日、開事件、無藥。每格為新版減舊版的平均健康／胎重。','檔位 胎生單胎 胎生五胎 卵胎生單胎 卵胎生五胎'.split(' '),six(c=>['胎生','placenta5','卵胎生','milk5'].map(g=>{
 const a=fixed(g,c), b=rows(old,g,c).flatMap(r=>r.rows);
 assert.equal(a.length,b.length);
 return ['health','weight'].map(field=>(mean(a,field,8)-mean(b,field,8)).toFixed(4)).join('／');
})));
table('關閉例行事件後的單胎對照','第 252 日、無藥，平均健康／胎重。關閉例行事件也會關閉自主敲擊和手足事件。','檔位 胎生 卵胎生 卵生 胎轉卵生 不定型'.split(' '),six(c=>types.map(t=>{
 const a=fixed(t,c,false);
 return mean(a,'health',2)+'／'+mean(a,'weight',3);
})));
const id=r=>[r.group,r.care,r.seed,r.routine,r.drug].join('/');
const fast=new Map(pair.filter(r=>r.step===7).map(r=>[id(r),r]));
table('逐日與快進的差異','第 252 日，每組列出逐胎最大絕對差。分歧數按轉卵結果不同的胎兒計算，日期差只比較兩邊都成功者。','情境 配對窩數 健康 胎重 卵黃 分歧數 轉卵日差'.split(' '),[...types,'mixed5','mixed10','milk5','milk5eggs','placenta5'].map(g=>{
 const a=pair.filter(r=>r.group===g&&r.step===1);
 const v=a.flatMap(r=>r.rows.map(f=>[f,fast.get(id(r)).rows.find(x=>x.id===f.id)]));
 const max=k=>Math.max(0,...v.filter(([x,y])=>x[k]!=null&&y[k]!=null).map(([x,y])=>Math.abs(x[k]-y[k]))).toFixed(4);
 return [labels[g] ?? g,a.length,max('health'),max('weight'),max('reserve'),count(v,([x,y])=>!!x.convert!==!!y.convert),max('convert')];
}));
lines.push('## 重跑方式','',
  '在專案根目錄用 Node.js 22 執行。舊版對照需將同一份 calibrate-173.mjs 複製到 3b47161 的獨立工作樹 tools 目錄，從目前目錄執行其 old 模式，輸出 old.json。下列命令中 legacy 指向該工作樹。','',
  '```sh',
  'node --experimental-default-type=module tools/calibrate-173.mjs main 32 main.json',
  'node --experimental-default-type=module tools/calibrate-173.mjs pair 4 pair.json',
  'node --experimental-default-type=module tools/calibrate-173.mjs conversion 128 conversion.json',
  'node --experimental-default-type=module legacy/tools/calibrate-173.mjs old 4 old.json',
  'node tools/report-173.mjs main.json pair.json conversion.json old.json docs/v173-calibration.md',
  '```','');
writeFileSync(process.argv[6],lines.join('\n'));

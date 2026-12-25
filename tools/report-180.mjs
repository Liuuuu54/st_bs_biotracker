import fs from 'node:fs';
import assert from 'node:assert/strict';
import {OVIPAROUS_RACES,getBuiltinRacePhysiologyProfile} from '../scripts/race_config.js';
import {V26_EGG_SPEEDS as old} from '../scripts/state_migration.js';
const rows=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const races=[...OVIPAROUS_RACES];
assert.equal(races.length,41);
const seen=new Set();
for(const row of rows){
 const {race,speed,i,care,result}=row;
 assert(races.includes(race));
 assert(speed===old[race]||speed===getBuiltinRacePhysiologyProfile(race).gestationSpeciesSpeed);
 assert.equal(care,i%3===2?'abusive':'normal');
 assert.notEqual(result,'timeout');
 const key=[race,speed,i].join('/');
 assert(!seen.has(key),key);
 seen.add(key);
}
for(const {race,i} of rows){
 for(const speed of [old[race],getBuiltinRacePhysiologyProfile(race).gestationSpeciesSpeed]){
  assert(seen.has([race,speed,i].join('/')));
 }
}
const fmt=x=>Number(x.toFixed(2));
const pct=(a,b)=>b?fmt(100*a/b)+'%':'—';
import {hatchOutcome} from './hatch-outcome-180.mjs';
function summary(data,bag=false,damage=0){
 const eggs=data.filter(x=>!x.result);
 const n=eggs.length;
 const {normal,early,saved,failed}=eggs.reduce((s,e)=>{s[hatchOutcome(e,bag?0.7:1,damage)]++;return s},{normal:0,early:0,saved:0,failed:0});
 return [n,normal,early,saved,failed,pct(early,n),pct(saved+failed,n),pct(failed,n)];
}
const group=(mode,care)=>rows.filter(x=>(mode==='原' ? x.speed===old[x.race]:x.speed!==old[x.race])&&x.care===care);
console.log('# 1.8.0 卵生孕期與孵化試算\n');
const baseline=group('新','normal');
const stressed=summary(baseline,false,0.6);
const pouch=summary(baseline,true,0.6);
console.log('共 '+rows.length+' 次妊娠，涵蓋 '+races.length+' 族。新孕期一般照護下，'+summary(baseline)[0]+' 顆待孵蛋中有 '+summary(baseline)[1]+' 顆足期。額外扣殼 60 個百分點後，巢孵有 '+stressed[2]+' 顆直接早孵、'+stressed[3]+' 顆救回、'+stressed[4]+' 顆失敗。全程袋孵有 '+pouch[2]+' 顆直接早孵、'+pouch[4]+' 顆失敗。\n');
console.log('孕速加倍，內建卵生族的標準孕期減半。舊存檔正在進行的妊娠保留原速。新混血仍按血統比例加權天數，各半時採孕期較長一方的胚型，部分組合因此改變，例如人類與深潛者。\n');
console.log('袋孵的耗膜係數為 0.7（2026-12-25 定案）。殼幾乎全碎時整段耗膜約 105%，袋孵能大幅延後失守，但不保證撐到足期。\n');
console.log('同族單胎、無伴生卵，從第 34 等效天開始，用引擎推至自然娩出。起始健康 50，開啟日常事件、免除代謝，原版與新版固定相同的事件種子、器官種子與妊娠識別碼。一般與最差照護分列，最差照護是壓力測試。只對進入待孵清單的蛋套用孵化草案。\n');
console.log('早孵指破膜當下能直接存活。需保育含救回及失敗，假設都用滿可用的 12 個百分點保育額度。重傷情境在產下時額外扣殼完整度 60 個百分點，最低 0，不另傷膜。每列分母是待孵蛋數，兩種孵法共用同一批蛋。\n');
console.log('|孕期|照護|情境|妊娠|待孵|足期|直接早孵|救回|失敗|早孵率|需保育率|失敗率|\n|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for(const mode of ['原','新'])for(const care of ['normal','abusive']){
 const data=group(mode,care);
 for(const damage of [0,0.6])for(const bag of [false,true]){
  console.log('|'+[mode,care==='normal'?'一般':'最差',(damage?'重傷':'原狀')+(bag?'袋':'巢'),data.length,...summary(data,bag,damage)].join('|')+'|');
 }
}
console.log('\n## 各族比較\n\n孕期是 280 ÷ 孕速的標準天數。日常欄為一般照護原狀巢孵，重傷為同一批蛋的對照。各欄依序為直接早孵／救回／失敗的顆數。\n');
console.log('|族別|原天數|新天數|原待孵|原日常|新待孵|新日常|新重傷巢孵|新重傷袋孵|\n|---|---:|---:|---:|---|---:|---|---|---|');
const counts=(...args)=>summary(...args).slice(2,5).join('／');
for(const race of races){
 const [a,b]=['原','新'].map(mode=>group(mode,'normal').filter(x=>x.race===race));
 assert(a.length&&a.length===b.length);
 console.log('|'+[race,fmt(280/old[race]),fmt(280/b[0].speed),summary(a)[0],counts(a),summary(b)[0],counts(b),counts(b,false,.6),counts(b,true,.6)].join('|')+'|');
}
console.log('\n未進待孵清單的樣本共 '+rows.filter(x=>x.result).length+' 次。各族等量取樣，無法代表玩家族群比例、多胎或受孕至著床的損失。試算不代表已啟用孵化失敗。');


console.log('\n## 新孕期下的殼傷敏感度\n');
console.log('固定一般照護樣本，僅改變產下後額外扣除的殼完整度。重傷測試的頻率不能直接換算成劇情裡受傷的機率。\n');
console.log('|額外扣除百分點|巢孵早孵率|巢孵需保育率|巢孵失敗率|袋孵早孵率|袋孵需保育率|袋孵失敗率|\n|---:|---:|---:|---:|---:|---:|---:|');
for(const loss of [0,20,40,45,50,55,60,65,70]){
 const data=group('新','normal');
 console.log('|'+[loss,...summary(data,false,loss/100).slice(-3),...summary(data,true,loss/100).slice(-3)].join('|')+'|');
}
console.log('\n## 各族最差照護與預估總時長\n');
console.log('原狀巢孵，各欄均以顆數或天數表示。未進入待孵清單不算孵化失敗。每族樣本少，個別差異僅供找出待覆測的案例。天數以標準孕期加上四捨五入後的 56 × 恢復係數估算，未計入提前發動、產程、個體差或保育。全程袋孵的預估孵化天數除以 1.5。\n');
console.log('|族別|舊待孵|舊早孵／救回／失敗|新待孵|新早孵／救回／失敗|孵期|新巢孵總天數|新袋孵總天數|\n|---|---:|---|---:|---|---:|---:|---:|');
for(const race of races){
 const [a,b]=['原','新'].map(mode=>group(mode,'abusive').filter(x=>x.race===race));
 assert(a.length&&a.length===b.length);
 const profile=getBuiltinRacePhysiologyProfile(race);
 const hatch=Math.round(56*profile.recoveryCoefficient);
 const g=280/profile.gestationSpeciesSpeed;
 console.log('|'+[race,summary(a)[0],counts(a),summary(b)[0],counts(b),hatch,fmt(g+hatch),fmt(g+hatch/1.5)].join('|')+'|');
}
console.log('\n## 重現方式\n');
console.log('在專案根目錄執行下列兩行。每族每組 24 次，16 次一般、8 次最差。兩組均使用晚期保殼補丁，舊組僅還原 1.7.6 孕速。模擬從統一的孕齡開始，著床改動另由回歸測試驗證。\n');
console.log('~~~powershell\nnode tools/calibrate-180.mjs 24 > plan/egg180-paired.json\nnode tools/report-180.mjs plan/egg180-paired.json > docs/v180-egg-calibration.md\n~~~');

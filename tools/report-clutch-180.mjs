import fs from 'node:fs';
import assert from 'node:assert/strict';
import {OVIPAROUS_RACES, getBuiltinRacePhysiologyProfile as bio} from '../scripts/race_config.js';
import {hatchOutcome} from './hatch-outcome-180.mjs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const races = [...OVIPAROUS_RACES];
const single = read(process.argv[2]).filter(x => x.speed === bio(x.race).gestationSpeciesSpeed)
  .map(x => ({...x, size:1, companions:false, initial:0, eggs:x.result ? [] :
    [{I:x.I, A:x.A, members:[{id:1,H:x.H,Y:x.Y,left:0}]}]}));
const multi = read(process.argv[3]);
const n = Math.max(...multi.map(x => x.i)) + 1;
const paired = single.filter(x => x.i < n).concat(multi);
const supports = race => bio(race).companionEggsMean > 0;
const coefficients = [1, 0.5, 0.7, 0.8];
const fmt = (x, d) => d ? Number((x*100/d).toFixed(2))+'%' : '—';
const log = console.log;
const line = cells => log('|'+cells.join('|')+'|');
const header = cells => { line(cells); line(cells.map(()=> '---')); };
const key = x => [x.race,x.size,x.companions,x.i].join('/');
const index = new Map(paired.map(x => [key(x),x]));
assert.equal(index.size, paired.length);
for (const race of races) for (const size of [1,2,4]) for (let i=0;i<n;i++) {
  for (const companions of supports(race) ? [true,false] : [false]) {
    const row = index.get(key({race,size,i,companions}));
    assert(row && row.result !== 'timeout', JSON.stringify(row));
    assert.equal(row.care,i%3===2?'abusive':'normal');
    assert.equal(row.initial>0,companions);
    const ids = row.eggs.flatMap(e => e.members.map(m => m.id));
    assert.equal(new Set(ids).size,ids.length);
    assert(ids.length<=size);
  }
}
function measure(rows,k,damage) {
  let nests=0, nestFail=0, nestRisk=0, count=0, eggs=0, left=0, eggFail=0, eggLoss=0;
  const totals = {normal:0,early:0,saved:0,failed:0};
  for (const row of rows) {
    if (!row.eggs.length) continue;
    nests++;
    let fail=false, risk=false;
    for (const egg of row.eggs) {
      eggs++;
      let losses=0;
      for (const member of egg.members) {
        count++;
        left+=member.left;
        const result=hatchOutcome({...egg,...member},k,damage);
        totals[result]++;
        losses+=Number(result==='failed');
        fail ||= result==='failed';
        risk ||= ['saved','failed'].includes(result);
      }
      eggFail+=Number(losses>0);
      eggLoss+=Number(losses===egg.members.length);
    }
    nestFail+=Number(fail);
    nestRisk+=Number(risk);
  }
  return {...totals,nests,nestFail,nestRisk,count,eggs,left,eggFail,eggLoss};
}
function cols(rows,k,d) {
  const x=measure(rows,k,d);
  return [x.nests,x.count,x.early,x.saved,x.failed,fmt(x.early,x.count),fmt(x.saved+x.failed,x.count),
    fmt(x.failed,x.count),fmt(x.nestRisk,x.nests),fmt(x.nestFail,x.nests)];
}
const labels=['有蛋窩數','待孵成員','早孵','救回','失敗','早孵率','需保育率','失敗率','一窩需保育','一窩有失敗'];
log('# 1.8.0 袋孵耗膜係數、胎數與伴生卵\n');
log('袋孵速度固定 1.5 倍。這裡調的是每單位發育進度消耗的膜耐久，係數越高，保護越弱。1 代表巢孵。各係數重算同一批蛋，假設可使用 12 個百分點的保育額度。\n');
log('早孵指破膜時已能獨立存活。需保育含救回及失敗。窩風險表示至少一位成員符合條件，分母只計產下待孵蛋的窩。殼傷以產下時額外扣除的完整度百分點表示，最低扣到零，不另傷膜。一窩內每顆都受到相同額外損傷，這是壓力測試。\n');
log('同殼成員共用殼膜失守點，健康與卵黃各自判定。下表以實體蛋計，部分失敗或全部失敗都計入「有失敗」，只有所有成員都失敗才計入「全失敗」。後續表格另按成員與窩統計。\n');
log('## 一般照護且全窩額外扣殼 60 個百分點\n');
header(['胎數','族群','係數','實體蛋','有失敗的蛋','全失敗的蛋','有失敗比例','全失敗比例','窩失敗比例']);
for(const size of [2,4])for(const mode of ['全族無','配對無','配對有'])for(const k of coefficients){
  const subset=paired.filter(r=>r.size===size&&r.care==='normal'&&(mode==='全族無'||supports(r.race))&&r.companions===(mode==='配對有'));
  const m=measure(subset,k,.6);
  line([size,mode,k,m.eggs,m.eggFail,m.eggLoss,fmt(m.eggFail,m.eggs),fmt(m.eggLoss,m.eggs),fmt(m.nestFail,m.nests)]);
}
log('\n## 單胎基準（全 41 族）\n');
header(['照護','殼傷','係數',...labels]);
for(const care of ['normal','abusive'])for(const d of [0,0.6,0.7])for(const k of coefficients)
  line([care==='normal'?'一般':'最差',Math.round(100*d),k,...cols(single.filter(x=>x.care===care),k,d)]);
log('\n## 胎數與伴生卵對照\n');
log('每族每組 '+n+' 窩，固定相同編號的種子。全 41 族測無伴生卵；另限可產伴生卵的 '+races.filter(supports).length+' 族做配對。每個胚胎按該族 rollCompanionEggCount 抽取，預設劑量 20。伴生卵不當作可孵後代。由第 34 等效天開始，套用同族、代謝免疫、日常事件開啟的妊娠模擬，雙胎與四胎為指定胎數，可能超出該族常態。\n');
const groups=[];
for(const size of [1,2,4])for(const mode of ['全族無','配對無','配對有']){
  const rows=paired.filter(x=>x.size===size&&(mode==='全族無'||supports(x.race))&&x.companions===(mode==='配對有'));
  groups.push({size,mode,rows});
}
header(['照護','胎數','伴生卵','妊娠','有蛋窩數','待孵蛋','待孵成員','初始伴生卵','待孵成員攜帶的伴生卵']);
for(const care of ['normal','abusive']) for(const g of groups){
  const rows=g.rows.filter(x=>x.care===care);
  const x=measure(rows,1,0);
  line([care==='normal'?'一般':'最差',g.size,g.mode,rows.length,x.nests,x.eggs,x.count,rows.reduce((a,r)=>a+r.initial,0),x.left]);
}
for(const care of ['normal','abusive'])for(const d of [0,.6]){
  log('\n### '+(care==='normal'?'一般':'最差')+'照護，'+(d?'額外扣殼 60 個百分點':'無額外傷害')+'\n');
  header(['胎數','伴生卵','係數',...labels]);
  for(const g of groups)for(const k of coefficients)
    line([g.size,g.mode,k,...cols(g.rows.filter(x=>x.care===care),k,d)]);
}
log('\n## 重跑\n');
log('單胎沿用前次新孕期樣本。新增 '+multi.length+' 次妊娠。單胎完整基準含每族 24 次，對照表只取前 '+n+' 次，勿將兩張表重複相加。各組等量配置，不能推估實際遊戲發生率。\n');
log('~~~powershell\nnode tools/calibrate-180.mjs 24 > plan/egg180-paired.json\nnode tools/calibrate-180.mjs '+n+' 41 --clutch > plan/egg180-clutch.json\nnode tools/report-clutch-180.mjs plan/egg180-paired.json plan/egg180-clutch.json > docs/v180-clutch.md\n~~~');

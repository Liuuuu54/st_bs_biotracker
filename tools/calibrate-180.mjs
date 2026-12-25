// node tools/calibrate-180.mjs 24 > sample.json (PowerShell 7)
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads';
import {enablePooledConception} from '../scripts/pooled_reproduction.js';
import {createEmptyChatState} from '../scripts/state.js';
import {applyToolCall,setRoutineFetalEventsEnabled} from '../scripts/tools.js';
import {createSeededRandom,reconcileNourishment} from '../scripts/nourishment.js';
import {rollCompanionEggCount,getBuiltinRacePhysiologyProfile,getRacePhysiologyProfile,OVIPAROUS_RACES,setRacePhysiologyOverrides} from '../scripts/race_config.js';
import assert from 'node:assert/strict';

import {V26_EGG_SPEEDS as original} from '../scripts/state_migration.js';
function run(race,speed,care,i,size=1,companions=false){
  const key='egg180-'+race+'-'+i;
  Math.random=createSeededRandom(key);
  setRoutineFetalEventsEnabled(true);
  setRacePhysiologyOverrides({[race]:{gestationSpeciesSpeed:speed}});
  const bio=getRacePhysiologyProfile(race);
  assert.equal(bio.gestationSpeciesSpeed,speed);
  const chat=createEmptyChatState();
  const fetus={embryoType:'卵生',embryoId:1,fusionCheckedWith:[],tags:[],fathers:'父',race,fatherRace:race,
    gender:'女',weight:1,tendencyAngle:0,affinity:0,amnionDurability:100,health:50,conceivedAtDays:0,companionEggCount:0};
  const roll=createSeededRandom(key+'-companions');
  const fetuses=Array.from({length:size},(_,j)=>({...structuredClone(fetus),embryoId:j+1,
    companionEggCount:companions?rollCompanionEggCount(race,roll):0}));
  const initial=fetuses.reduce((sum,f)=>sum+f.companionEggCount,0);
  const delivered=new Map();
  chat.characters.A={name:'A',initialized:true,profile:{
    base:{race,stage:'胚前期',days:34/speed,isHere:true,age:26,vitality:100,vitalityLevel:4,psyStress:0,psyStressLevel:4,uterinePressure:0,eggs:0,sperms:[]},
    bio:{...bio},pregnant:{pregnancyKey:key,pregnantDays:34/speed,effectivePregnantDays:34,fetusesCount:size,fetalEnergyDrain:0,prenatalCare:care,fetuses},
    experience:{},immune:{metabolism:true},metabolism:{},cooldown:{},skills:[],talents:[],children:[],notify:{}
  }};
  const P=()=>chat.characters.A.profile;
  enablePooledConception(P().base,0,{seed:key});
  reconcileNourishment(P(),{random:createSeededRandom(key+'-org')});
  let time=0;
  for(let j=0;j<180;j++){
    const p=P(), stage=p.base.stage;
    const e=p.hatchingEggs?.[0],m=e?.members[0];
    const row={race,speed,care,i,time,stage};
    if(workerData.clutch){
      // A delivery may span several ticks. A shell with multiple members still counts once.
      for(const egg of p.hatchingEggs||[]){
        const ids=egg.members.map(m=>m.embryoId).sort((a,b)=>a-b).join(',');
        delivered.set(ids,{I:egg.shellIntegrity,A:egg.amnionDurability/100,
          members:egg.members.map(m=>({id:m.embryoId,H:m.health,Y:m.reserve,left:m.birthCompanionEggCount??0}))});
      }
      if(!p.pregnant?.fetuses?.length)return {...row,size,companions,initial,eggs:[...delivered.values()],direct:p.children.length};
    }else if(e)return {...row,I:e.shellIntegrity,A:e.amnionDurability/100,H:m.health,Y:m.reserve,d:m.ownDays};
    if(!p.pregnant?.fetuses?.length)return {...row,result:p.children.length?'direct':'loss'};
    if(j===1)assert.equal(p.bio.gestationSpeciesSpeed,speed);
    const d=p.pregnant.effectivePregnantDays;
    const hour=/产程|产兆/.test(stage)?12:Math.max(1,Math.floor(24*Math.min(21,Math.max(3, (259-d)/speed))));
    const result=applyToolCall(chat,{name:'bsPassedTime',arguments:{day:Math.floor(hour/24),hour:hour%24}});
    if(!result.applied)throw Error(result.message);
    time+=hour/24;
  }
  return {race,speed,care,i,size,companions,initial,eggs:[...delivered.values()],result:'timeout',stage:P().base.stage};
}
if(!isMainThread){
 const out=[];
 for(const race of workerData.races){
  if(workerData.clutch){
   const bio=getBuiltinRacePhysiologyProfile(race);
   for(const size of [1,2,4])for(const companions of [false,true]){
    if(size===1&&!companions||companions&&!bio.companionEggsMean)continue;
    for(let i=0;i<workerData.n;i++)out.push(run(race,bio.gestationSpeciesSpeed,i%3===2?'abusive':'normal',i,size,companions));
   }
   continue;
  }
  const old=original[race];
  for(const speed of [old,getBuiltinRacePhysiologyProfile(race).gestationSpeciesSpeed]){
   for(let i=0;i<workerData.n;i++)out.push(run(race,speed,i%3===2?'abusive':'normal',i));
  }
 }
 parentPort.postMessage(out);
}else{
 const n=Number(process.argv[2]||3), races=[...OVIPAROUS_RACES].slice(0,Number(process.argv[3]||41));
 const groups=Array.from({length:Math.min(8,races.length)},()=>[]);
 races.sort((a,b)=>original[a]-original[b]).forEach((r,i)=>groups[i%groups.length].push(r));
 const rows=await Promise.all(groups.map(races=>new Promise((resolve,reject)=>{
   const w=new Worker(new URL(import.meta.url),{workerData:{races,n,clutch:process.argv.includes('--clutch')}});
   w.once('message',resolve);w.once('error',reject);
 })));
 console.log(JSON.stringify(rows.flat()));
}

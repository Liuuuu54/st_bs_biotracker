import test from 'node:test';
import assert from 'node:assert/strict';
import {OVIPAROUS_RACES,canonicalizeRaceName,getBuiltinRacePhysiologyProfile,setRacePhysiologyOverrides} from '../scripts/race_config.js';
import {calculatePregnancyPhysiology} from '../scripts/maternal_body.js';
import {migrateCharacters} from '../scripts/state_migration.js';
import * as state from '../scripts/state.js';

import {V26_EGG_SPEEDS as speeds} from '../scripts/state_migration.js';
const speed=fetuses=>calculatePregnancyPhysiology({race:'人类'},fetuses,{breedTolerance:1,birthDifficulty:1}).gestationSpeciesSpeed;

test('41 卵生族新孕期减半，旧孕期与楼层快照保留原速',()=>{
  // 1.8.0、1.8.2 新增的族直接给定孕速，没有旧值可比；旧表照旧名写，用现在的正式名比
  const added=['蚊族','足具虫族','蚯蚓族','冢雉族'].map(canonicalizeRaceName);
  const later=['树妖','蝗魔','长生民','鳄族','鲎族'];
  // 1.8.2 修格斯与伊斯族交换胚型，两族另在 embryo_swap_182 验
  const swapped=['修格斯','伊斯族'];
  assert.deepEqual([...OVIPAROUS_RACES].filter((race)=>!later.includes(race)&&!swapped.includes(race)).sort(),[...Object.keys(speeds).filter((race)=>!swapped.includes(race)).map(canonicalizeRaceName),...added].sort());
  const ctx={chatId:'v180',chat:[],extensionSettings:{},saveSettingsDebounced(){}};
  const settings=state.getSettings(ctx);
  const chat=state.createEmptyChatState();
  chat.schemaVersion=26;
  for(const [race,old] of Object.entries(speeds)){
    const c=state.createDefaultFemaleState(race);
    c.profile.base.race=race;
    c.profile.base.stage='孕晚期';
    c.profile.pregnant.fetuses=[{race,embryoType:'卵生',embryoId:1}];
    c.profile.pregnant.effectivePregnantDays=221;
    chat.characters[race]=c;
    if(swapped.includes(race))continue;
    assert.equal(getBuiltinRacePhysiologyProfile(race).gestationSpeciesSpeed,old*2);
    assert.equal(speed([{race}]),old*2);
  }
  state.recordChatStateSnapshot(ctx,chat,{reason:'legacy'});
  settings.chatStates.v180=chat;
  const migrated=state.getChatState(ctx,settings);
  const restored=state.createEmptyChatState();
  state.restoreChatStateFromSnapshot(restored,migrated.snapshots.at(-1));
  for(const item of [migrated,restored])for(const [race,old] of Object.entries(speeds)){
    const g=item.characters[race].profile.pregnant;
    assert.equal(g.effectivePregnantDays,221);
    assert.ok(Math.abs(speed(g.fetuses)-old)<1e-10,race);
  }
});

test('混血按旧天数加权，多胎取最慢，覆写与胎生不冻结',()=>{
  const f=[{race:'人类x龟族',bloodline:{人类:0.5,龟族:0.5}},{race:'人类'},{race:'鸟族'}];
  try{
    setRacePhysiologyOverrides({'鸟族':{gestationSpeciesSpeed:3}});
    migrateCharacters({A:{profile:{pregnant:{fetuses:f}}}},26);
    assert.equal(f[1].legacyEggSpeed,undefined);
    assert.equal(f[2].legacyEggSpeed,undefined);
    assert.ok(Math.abs(280/speed(f)-364)<1e-8);
    assert.equal(speed([f[2]]),3);
  }finally{setRacePhysiologyOverrides({});}
});

import {applyToolCall,getStageLimit} from '../scripts/tools.js';
import {calculateImplantationDays} from '../scripts/calculator.js';
import {enablePooledConception} from '../scripts/pooled_reproduction.js';

test('41 族同族著床均在胚前期，未集中在第 34 日',()=>{
  for(const race of OVIPAROUS_RACES){
    const chat=state.createEmptyChatState();
    const c=state.createDefaultFemaleState('A');
    c.initialized=true;
    chat.characters.A=c;
    const p=c.profile;
    Object.assign(p.bio,getBuiltinRacePhysiologyProfile(race));
    const cycle=['卵泡期','排卵期','黄体期','月经期'].reduce((total,s)=>total+getStageLimit(p,s),0);
    Object.assign(p.base,{race,age:24,stage:'排卵期',days:0,eggs:0,fertilizationDays:calculateImplantationDays(cycle)-0.5/1440});
    p.pregnant.fetuses=[{embryoId:1,race,fathers:'甲',gender:'女',embryoType:'卵生',weight:1,tendencyAngle:0,affinity:0,pendingImplantation:true}];
    p.pregnant.fetusesCount=1;
    enablePooledConception(p.base,0,{seed:'embryonic-clamp'});
    const result=applyToolCall(chat,{name:'bsPassedTime',arguments:{minute:1}});
    assert.ok(result.applied,result.message);
    const current=chat.characters.A.profile;
    assert.equal(current.base.stage,'胚前期',race);
    const age=current.pregnant.effectivePregnantDays;
    assert.ok(age>0&&age<34,race+' '+age);
  }
});

const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,`${m||''} ${a} != ${b}`);
const mother=(race,speed,fetuses=[],runtime)=>({profile:{base:{race},bio:{gestationSpeciesSpeed:speed,birthDifficulty:0.3,breedTolerance:1.8},pregnant:{fetuses}},...(runtime?{runtime}:{})});

test('母体旧孕速换成新值，进行中的这一胎不动，手动值与非卵生不动',()=>{
  const A=mother('龟族',0.625), B=mother('龟族',0.9), C=mother('人类',1);
  const D=mother('龟族',0.625,[{race:'龟族',pendingImplantation:true}]);
  const E=mother('龟族',1,[{race:'人类'}],{originalPregnancyBio:{gestationSpeciesSpeed:0.625,birthDifficulty:0.3,breedTolerance:1.8}});
  const F=mother('人类x龟族',2/(1+1/0.625));
  migrateCharacters({A,B,C,D,E,F},26);
  near(A.profile.bio.gestationSpeciesSpeed,1.25);
  near(B.profile.bio.gestationSpeciesSpeed,0.9);
  near(C.profile.bio.gestationSpeciesSpeed,1);
  near(D.profile.bio.gestationSpeciesSpeed,0.625);
  near(D.profile.pregnant.fetuses[0].legacyEggSpeed,0.625);
  near(D.runtime.originalPregnancyBio.gestationSpeciesSpeed,1.25);
  near(E.profile.bio.gestationSpeciesSpeed,1);
  near(E.runtime.originalPregnancyBio.gestationSpeciesSpeed,1.25);
  near(F.profile.bio.gestationSpeciesSpeed,2/(1+1/1.25));
  const once=JSON.stringify({A,D,E,F});
  migrateCharacters({A,D,E,F},27);
  assert.equal(JSON.stringify({A,D,E,F}),once);
});

import {calculateDerivedInheritanceProgress} from '../scripts/calculator.js';
import {buildTrackerPayload,buildMainFlowPrompt} from '../scripts/tracker.js';

test('旧孕程的衍生遗传照原速，冻结孕速不进提示词',()=>{
  const args={motherDerivedType:'媚魔',fetusRace:'龟族',passedDays:10};
  const now=calculateDerivedInheritanceProgress(args);
  near(calculateDerivedInheritanceProgress({...args,legacyEggSpeed:0.625}),now/2);
  assert.ok(now!==0);
  const ctx={chatId:'leak180',chat:[{is_user:false,name:'A',mes:'她醒了。'}],extensionSettings:{},saveSettingsDebounced(){}};
  const settings=state.getSettings(ctx);
  const c=state.createDefaultFemaleState('A');
  c.initialized=true;
  c.profile.base.race='龟族';
  c.profile.base.stage='孕中期';
  Object.assign(c.profile.pregnant,{effectivePregnantDays:120,pregnantDays:192,fetusesCount:1,fetuses:[{race:'龟族',embryoType:'卵生',embryoId:1,gender:'女',fathers:'甲',weight:1,legacyEggSpeed:0.625}]});
  const chat=state.createEmptyChatState();
  chat.characters.A=c;
  settings.chatStates.leak180=chat;
  const text=JSON.stringify(buildTrackerPayload(ctx,settings))+buildMainFlowPrompt(ctx,settings);
  assert.ok(text.includes('龟族'));
  assert.ok(!text.includes('legacyEggSpeed'));
});

// 1.7.6 叙事视角（gm / character）、主线防旁路泄露、新工具提示同步与心情页认知渲染的专向测试。
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_SYSTEM_PROMPT,
  TRACKER_VARIABLE_GUIDE_PROMPT,
  buildMainFlowCueBlock,
  buildMainFlowStatePrompt,
  buildRecordNotesSystemPrompt,
  buildTrackerSystemPrompt,
  projectNarrativeState,
} from '../scripts/prompts/rules.js';
import {
  filterDirectorCuesForPerspective,
  normalizeNarrativePerspective,
} from '../scripts/prompts/narrative_perspective.js';
import { renderBeliefOverview, renderLastExamCard } from '../scripts/cognition_view.js';

function createRichTripletFixture() {
  return {
    narrative_density: 'balanced',
    narrative_perspective: 'gm',
    realistic_world: false,
    visible_pregnancy_physiology: {
      艾拉: '有效孕速 1.4x，三胎负荷极重，卓尔混血难产偏高',
    },
    registered_sires: [
      { name: '莱昂', isHere: true, race: '人类', descriptions: { 仪态: '温和' } },
      { name: '神秘魔尊', isHere: false, race: '卓尔', derivedType: '不死', descriptions: { 仪态: '阴冷' } },
    ],
    recent_operation_results: [
      { name: 'bsAddSperm', female: '艾拉', applied: true, message: 'deposit settled; condom broke with 神秘魔尊' },
    ],
    narrative_cues: [
      '刚刚发生：艾拉腹中老三踢了一下，第3胎胎囊有些发紧',
      '刚刚发生：艾拉破水了',
      '伴孕：莱昂因隐秘孕者贝拉起了反胃反应',
      '需求：艾拉尿意到高',
    ],
    existing_state: {
      艾拉: {
        name: '艾拉',
        initialized: true,
        profile: {
          base: {
            isHere: true,
            stage: '孕中期',
            days: 120,
            age: 24,
            race: '人类',
            vitality: '充沛',
            psyStress: '平稳',
            libido: '低',
            uterinePressure: '平静',
            eggs: 2,
            sperms: [{ male: '神秘魔尊', race: '卓尔', derivedType: '不死', value: 25 }],
            transforming: { target: '血族', remainingHours: 12 },
          },
          belief: {
            pregnancyBelief: 'convinced',
            gestationDays: 95,
            fetusCount: 1,
            dueDate: '深秋初雪前后',
            reproductionType: '普通胎生',
            pregnancyHealth: '自觉安稳',
            special: '她以为只有一胎',
            stale: true,
            fetuses: [
              { id: 'b-1', embryoId: 101, gender: '女', race: '人类', father: '莱昂', health: '良好', alive: true, gestationDays: 95 },
            ],
          },
          lastExam: {
            female: '艾拉',
            time: '旅途第十二日',
            checkup: '乡下产婆触诊后说胎位正、像是单胎女孩，约三个多月。',
            truth: '实为三胎（含两胎隐匿卓尔血脉），遗传父方为神秘魔尊，且第2/3胎为胎转卵生。',
          },
          cognitionRecords: [
            { id: 1, time: '旅途第十二日', method: 'prenatal', content: '听产婆说怀了一胎女孩，心里认定是莱昂的孩子。', pin: true },
          ],
          cognitionEarlier: '此前 2 次感知纪录；要点：一度怀疑只是吃坏肚子。',
          cognitionSummary: { total: 2, notes: '内部原始摘要对象不应直接露出' },
          physiology: {
            pace: '妊娠 ×1.5',
            states: [{ name: '深渊秘咒', reason: '神秘魔尊暗中种下的催产诅咒', gestation: 1.5 }],
          },
          pregnant: {
            pregnantDays: 120,
            effectivePregnantDays: 120,
            bellySize: 6.5,
            burden: '行动略沉',
            prenatalCare: 'attentive',
            fetalMovementFelt: true,
            movementCue: '第1胎安静，第3胎踢向右侧',
            symptoms: ['轻微反胃', '孕期光环（仅她自己觉察安稳）'],
            fetusesCount: 3,
            fetuses: [
              {
                embryoId: 101, fathers: '神秘魔尊', selectedFather: '莱昂',
                paternityClaims: [{ time: '旅途第十二日', content: '对莱昂笑称怀了他的女儿' }],
                gender: '女', race: '人类x卓尔', fatherRace: '卓尔', fatherDerivedType: '不死',
                embryoType: '胎生', weight: 1.0, tendencyAngle: 0, positionText: '宫中',
                tags: ['chimera'],
              },
              {
                embryoId: 102, fathers: '神秘魔尊', selectedFather: null,
                gender: '男', race: '卓尔', fatherRace: '卓尔', fatherDerivedType: '不死',
                embryoType: '胎转卵生', weight: 1.1, tendencyAngle: 180, positionText: '宫中',
                tags: ['surrogacy'],
              },
              {
                embryoId: 103, fathers: '神秘魔尊', selectedFather: null,
                gender: '女', race: '卓尔', fatherRace: '卓尔', fatherDerivedType: '不死',
                embryoType: '胎转卵生', weight: 1.0, tendencyAngle: 90, positionText: '子宫低位',
                tags: ['identical'],
              },
            ],
          },
          children: [
            {
              name: '小安', gender: '女', age: 2, race: '人类',
              fathers: '神秘魔尊', selectedFather: '莱昂',
              paternityClaims: [{ time: '两年前', content: '对外称是莱昂之女' }],
              tags: ['ovumFusion'],
            },
          ],
          diary: [
            { time: '旅途第十二日', content: '今天产婆说是个乖巧的女儿，真想早点告诉莱昂。' },
          ],
          lastCondomResult: '上次避孕套破裂',
        },
      },
      贝拉: {
        name: '贝拉',
        offscreen: true,
        initialized: true,
        profile: {
          base: { isHere: false, stage: '孕早期', days: 45, age: 22, race: '精灵' },
          belief: { pregnancyBelief: 'suspected', special: '贝拉离场时的私密怀疑' },
          cognitionRecords: [{ id: 9, time: '昨日', method: 'perception', content: '贝拉私密认知：觉得经期迟了' }],
          cognitionEarlier: '贝拉未授权认知摘要：曾偷偷买过验孕药草',
          lastExam: { time: '昨日', checkup: '贝拉私下找巫医看过', truth: '贝拉真孕双胎' },
          diary: [{ time: '昨日', content: '贝拉绝密日记：绝对不能让任何人知道。' }],
          pregnant: { pregnantDays: 45, fetusesCount: 2, fetuses: [] },
        },
      },
    },
  };
}

test('normalizeNarrativePerspective defaults to gm and accepts character', () => {
  assert.equal(normalizeNarrativePerspective(undefined), 'gm');
  assert.equal(normalizeNarrativePerspective(''), 'gm');
  assert.equal(normalizeNarrativePerspective('invalid'), 'gm');
  assert.equal(normalizeNarrativePerspective('gm'), 'gm');
  assert.equal(normalizeNarrativePerspective('character'), 'character');
});

test('character perspective eliminates all truth side-channel leaks for 1-believed vs 3-actual fetuses', () => {
  const fixture = createRichTripletFixture();
  const snapshotBefore = JSON.stringify(fixture);

  const prompt = buildMainFlowStatePrompt({ ...fixture, narrative_perspective: 'character' });
  const cueBlock = buildMainFlowCueBlock(fixture.narrative_cues, '', {
    perspective: 'character',
    offscreenNames: ['贝拉'],
  });

  // 确认未篡改输入对象
  assert.equal(JSON.stringify(fixture), snapshotBefore, 'projection must be pure and never mutate trackedState');

  // 主线状态绝不可泄露真实父方、隐藏胎数、真实胚型、隐藏标签、秘密步调、检查真相、操作结果、离场私有认知
  for (const forbidden of [
    '神秘魔尊',
    '卓尔',
    '不死',
    '胎转卵生',
    'chimera',
    'surrogacy',
    'ovumFusion',
    '实为三胎',
    '乡下产婆触诊后说胎位正',
    '"lastExam"',
    '深渊秘咒',
    '催产诅咒',
    'embryoId',
    'fetusesCount',
    '上轮已结算的生殖操作结果',
    'condom broke',
    '上次避孕套破裂',
    '孕期光环',
    '第3胎',
    '本轮出现的特殊胎儿来历',
    '妊娠共通规则',
    '有效孕速 1.4x',
    '贝拉私密认知',
    '贝拉未授权认知摘要',
    '贝拉绝密日记',
    '贝拉真孕双胎',
    '贝拉离场时的私密怀疑',
  ]) {
    assert.equal(prompt.includes(forbidden), false, `character prompt leaked forbidden token: ${forbidden}`);
  }

  // 主观认知与可感知体感仍完整保留（不直接送 lastExam，检查得知内容由本人 belief 与 cognitionRecords 表达）
  assert.match(prompt, /\[叙事视角：角色视角（主观防剧透）\]/);
  assert.match(prompt, /莱昂/);
  assert.match(prompt, /听产婆说怀了一胎女孩/);
  assert.match(prompt, /perceivedBody/);
  assert.match(prompt, /"bellySize":6\.5/);
  assert.match(prompt, /轻微反胃/);

  // 深度 1 导演提示词同样过滤隐藏胎序与离场伴孕点名，保留可感知事件
  assert.equal(cueBlock.includes('老三'), false, 'cue block must drop hidden fetus ordinal');
  assert.equal(cueBlock.includes('第3胎胎囊'), false, 'cue block must drop hidden fetus sac');
  assert.equal(cueBlock.includes('贝拉'), false, 'cue block must scrub offscreen couvade source name');
  assert.match(cueBlock, /刚刚发生：艾拉破水了/);
  assert.match(cueBlock, /需求：艾拉尿意到高/);
  assert.match(cueBlock, /伴孕：莱昂/);
});

test('gm perspective preserves objective facts while clearly separating 4 knowledge layers', () => {
  const fixture = createRichTripletFixture();
  const prompt = buildMainFlowStatePrompt({ ...fixture, narrative_perspective: 'gm' });

  assert.match(prompt, /\[叙事视角：全知 GM（严格分层防越权知情）\]/);
  assert.match(prompt, /【GM 客观真相】/);
  assert.match(prompt, /【角色私有认知】/);
  assert.match(prompt, /【公开说法】/);
  assert.match(prompt, /【他人知情与有向伴侣范围】/);
  assert.match(prompt, /lastExam\.truth 仅为 GM 对照，绝不代表施检者、角色本人或任何旁人知道真相/);
  assert.match(prompt, /神秘魔尊/);
  assert.match(prompt, /实为三胎/);
  assert.match(prompt, /乡下产婆触诊后说胎位正/);
  assert.match(prompt, /莱昂/);
  // 主观胎儿清单中的内部关联 embryoId 不直接暴露
  const gmProjected = projectNarrativeState(fixture.existing_state, [], { perspective: 'gm' });
  assert.equal('embryoId' in gmProjected['艾拉'].profile.belief.fetuses[0], false, 'belief.fetuses internal embryoId should be stripped from mainline prompt');
});

test('unaware pregnancy and pseudopregnancy never leak truth in character mode and never hard-assert real pregnancy in gm mode', () => {
  const payload = {
    narrative_density: 'balanced',
    existing_state: {
      未察觉者: {
        name: '未察觉者',
        profile: {
          base: { isHere: true, stage: '孕中期', days: 110, race: '人类' },
          belief: { pregnancyBelief: 'unaware' },
          pregnant: {
            pregnantDays: 110,
            bellySize: 2.5,
            fetalMovementFelt: true,
            movementCue: '第1胎轻轻一顶',
            fetusesCount: 1,
            fetuses: [{ embryoId: 1, fathers: '甲', embryoType: '胎生' }],
          },
          descriptions: {
            normalDescription: { 神态: '如常' },
            pregnantDescription: { 孕肚: '小腹微鼓' },
          },
        },
      },
      小梅: {
        name: '小梅',
        profile: {
          base: { isHere: true, stage: '假孕期', days: 20, race: '人类' },
          belief: { pregnancyBelief: 'convinced', gestationDays: 60, fetusCount: 1 },
          pregnant: {
            pregnantDays: 20,
            bellySize: 1.5,
            symptoms: ['晨吐感', '假孕胀腹'],
            fetusesCount: 0,
            fetuses: [],
          },
        },
      },
    },
  };

  const charPrompt = buildMainFlowStatePrompt({ ...payload, narrative_perspective: 'character' });
  const charStateSection = charPrompt.slice(charPrompt.indexOf('[当前已注册角色状态]'));
  assert.equal(charStateSection.includes('孕中期'), false, 'must not leak unperceived true pregnancy stage');
  assert.equal(charStateSection.includes('假孕期'), false, 'must not leak pseudopregnancy stage');
  assert.equal(charStateSection.includes('假孕'), false, 'must not leak pseudopregnancy symptom keyword in state JSON');
  assert.equal(charStateSection.includes('fetalMovementFelt'), false, 'unaware character must not receive fetalMovementFelt');
  assert.match(charStateSection, /abdominalStirring/, 'unaware movement becomes neutral abdominal sensation');
  assert.match(charStateSection, /"stage":"主观孕期"/, 'convinced pseudopregnancy shows neutral subjective stage');

  const gmPrompt = buildMainFlowStatePrompt({ ...payload, narrative_perspective: 'gm' });
  assert.match(gmPrompt, /假孕期绝不可硬写成真孕/);
  assert.match(gmPrompt, /不得在角色未察觉或未被拆穿前主动替她点破/);

  const cues = filterDirectorCuesForPerspective([
    '刚刚发生：小梅其实没怀，只是假孕',
    '伴孕：甲因假孕起了晨吐',
    '需求：小梅困意到满',
  ], 'character');
  assert.deepEqual(cues, ['需求：小梅困意到满']);
});

test('perspective switching and snapshot rollback stay consistent without state drift', () => {
  const baseFixture = createRichTripletFixture();
  const gmBefore = buildMainFlowStatePrompt({ ...baseFixture, narrative_perspective: 'gm' });
  const charMid = buildMainFlowStatePrompt({ ...baseFixture, narrative_perspective: 'character' });
  const gmAfter = buildMainFlowStatePrompt({ ...baseFixture, narrative_perspective: 'gm' });

  assert.equal(gmAfter, gmBefore, 'switching gm -> character -> gm must reproduce identical prompt');
  assert.notEqual(charMid, gmBefore);

  // 模拟快照回滚：检查前快照 -> 写入检查与认知 -> 回滚至快照
  const preExamState = structuredClone(baseFixture);
  delete preExamState.existing_state['艾拉'].profile.lastExam;
  preExamState.existing_state['艾拉'].profile.belief = { pregnancyBelief: 'suspected' };
  const snap = JSON.stringify(preExamState);

  const mutated = JSON.parse(snap);
  mutated.existing_state['艾拉'].profile.lastExam = {
    time: '今日',
    checkup: '医师怀疑双胎',
    truth: '实为三胎',
  };
  mutated.existing_state['艾拉'].profile.belief = { pregnancyBelief: 'convinced', fetusCount: 2, special: '相信怀了双胎' };
  const mutatedChar = buildMainFlowStatePrompt({ ...mutated, narrative_perspective: 'character' });
  assert.match(mutatedChar, /相信怀了双胎/);
  assert.equal(mutatedChar.includes('医师怀疑双胎'), false, 'character mode never sends lastExam.checkup directly');
  assert.match(buildMainFlowStatePrompt({ ...mutated, narrative_perspective: 'gm' }), /医师怀疑双胎/);

  const rolledBack = JSON.parse(snap);
  const afterRollbackChar = buildMainFlowStatePrompt({ ...rolledBack, narrative_perspective: 'character' });
  const afterRollbackGm = buildMainFlowStatePrompt({ ...rolledBack, narrative_perspective: 'gm' });
  assert.equal(afterRollbackChar.includes('相信怀了双胎'), false, 'rollback clears belief update from character prompt');
  assert.equal(afterRollbackGm.includes('医师怀疑双胎'), false, 'rollback clears checkup from gm prompt');
  assert.equal(afterRollbackGm.includes('实为三胎'), false, 'rollback clears truth from gm prompt');
  assert.match(afterRollbackChar, /"pregnancyBelief":"suspected"/);
});

test('character mode completely omits lastExam: unconscious secret exam to spouse leaks nothing, informed case relies strictly on belief', () => {
  // 案例 1：甲昏睡中，医师只私下告诉丙秘诊三胎，未告知甲；甲 belief.pregnancyBelief = unaware
  const secretExamPayload = {
    narrative_density: 'balanced',
    existing_state: {
      甲: {
        name: '甲',
        profile: {
          base: { isHere: true, stage: '孕中期', days: 112, race: '人类' },
          belief: { pregnancyBelief: 'unaware' },
          lastExam: {
            female: '甲',
            time: '旅途第十五日',
            checkup: '甲昏睡中，医师检查后只私下告诉丙秘诊三胎，未告知甲。',
            truth: 'GM三胎，实际孕龄112天。',
          },
          cognitionRecords: [],
          pregnant: {
            pregnantDays: 112,
            bellySize: 3.5,
            fetusesCount: 3,
            fetuses: [
              { embryoId: 1, fathers: '丙', embryoType: '胎生' },
              { embryoId: 2, fathers: '丙', embryoType: '胎生' },
              { embryoId: 3, fathers: '丙', embryoType: '胎生' },
            ],
          },
        },
      },
    },
  };

  const secretCharPrompt = buildMainFlowStatePrompt({ ...secretExamPayload, narrative_perspective: 'character' });
  const secretCharState = secretCharPrompt.slice(secretCharPrompt.indexOf('[当前已注册角色状态]'));
  for (const leaked of ['"lastExam"', '秘诊三胎', '只私下告诉丙', 'GM三胎', '旅途第十五日', '甲昏睡中']) {
    assert.equal(secretCharState.includes(leaked), false, `unconscious secret exam leaked into character state: ${leaked}`);
  }
  assert.match(secretCharState, /"pregnancyBelief":"unaware"/);

  // GM 视角仍完整保留 checkup 与 truth 两字串
  const secretGmPrompt = buildMainFlowStatePrompt({ ...secretExamPayload, narrative_perspective: 'gm' });
  assert.match(secretGmPrompt, /甲昏睡中，医师检查后只私下告诉丙秘诊三胎，未告知甲。/);
  assert.match(secretGmPrompt, /GM三胎，实际孕龄112天。/);

  // 案例 2：已告知甲时，角色视角仍不送 lastExam，只依本人 belief 与 cognitionRecords 表达所知（避免 checkup 中未告知细节外泄）
  const informedPayload = {
    narrative_density: 'balanced',
    existing_state: {
      甲: {
        name: '甲',
        profile: {
          base: { isHere: true, stage: '孕中期', days: 112, race: '人类' },
          belief: {
            pregnancyBelief: 'convinced',
            fetusCount: 1,
            gestationDays: 90,
            special: '医师口头告知怀了一胎，甲深信不疑',
          },
          lastExam: {
            female: '甲',
            time: '旅途第十六日',
            checkup: '医师当面只说怀了一胎，却在病历夹页暗注疑有隐胎未敢声张。',
            truth: 'GM三胎，实际孕龄112天。',
          },
          cognitionRecords: [
            { id: 10, time: '旅途第十六日', method: 'prenatal', content: '听医师说怀了一胎约三个月。', pin: true },
          ],
          pregnant: {
            pregnantDays: 112,
            bellySize: 4.0,
            fetusesCount: 3,
            fetuses: [
              { embryoId: 1, fathers: '丙', embryoType: '胎生' },
              { embryoId: 2, fathers: '丙', embryoType: '胎生' },
              { embryoId: 3, fathers: '丙', embryoType: '胎生' },
            ],
          },
        },
      },
    },
  };

  const informedCharPrompt = buildMainFlowStatePrompt({ ...informedPayload, narrative_perspective: 'character' });
  const informedCharState = informedCharPrompt.slice(informedCharPrompt.indexOf('[当前已注册角色状态]'));
  assert.equal(informedCharState.includes('"lastExam"'), false, 'character mode must omit lastExam even when informed');
  assert.equal(informedCharState.includes('疑有隐胎未敢声张'), false, 'unshared checkup detail must not leak');
  assert.equal(informedCharState.includes('GM三胎'), false, 'truth must not leak');
  assert.match(informedCharState, /医师口头告知怀了一胎，甲深信不疑/);
  assert.match(informedCharState, /听医师说怀了一胎约三个月/);

  const informedGmPrompt = buildMainFlowStatePrompt({ ...informedPayload, narrative_perspective: 'gm' });
  assert.match(informedGmPrompt, /疑有隐胎未敢声张/);
  assert.match(informedGmPrompt, /GM三胎，实际孕龄112天。/);
});

test('tracker system prompt and variable guide sync with 2026-12-24 tool boundaries', () => {
  const fullPrompt = buildTrackerSystemPrompt(DEFAULT_SYSTEM_PROMPT, null, {
    existing_state: {},
    realistic_world: false,
  });

  assert.match(fullPrompt, /bsReproductiveExam/);
  assert.match(fullPrompt, /bsPhysiology/);
  assert.match(fullPrompt, /target=policy/);
  assert.match(fullPrompt, /eggTransition/);
  assert.match(fullPrompt, /treatment/);
  assert.match(fullPrompt, /只需传 female、routineId、content/);
  assert.match(fullPrompt, /profile\.belief/);
  assert.match(fullPrompt, /profile\.lastExam/);
  assert.match(fullPrompt, /跨周期永久滚动/);
  assert.doesNotMatch(TRACKER_VARIABLE_GUIDE_PROMPT, /用 bsRecordExperience 的 action=physiology/);
  assert.doesNotMatch(TRACKER_VARIABLE_GUIDE_PROMPT, /那条认知（bsRecordExperience 的 cognition）一定要附 prenatalCare/);

  const notesPrompt = buildRecordNotesSystemPrompt();
  assert.match(notesPrompt, /跨周期永久滚动/);
  assert.match(notesPrompt, /不要从真相或检查对照更正成事实/);
  assert.match(notesPrompt, /只读取同一角色的 cognition 段落/);
  assert.match(notesPrompt, /严禁根据胎儿事件（fetal_events）、出生记录（birth_logs）、GM 旁白或其他角色的记录/);
  assert.match(fullPrompt, /GM 旁白描写或离场角色的秘密，均不得作为本轮任何角色的知情证据/);
  assert.match(fullPrompt, /多角色与共用配偶防串写/);
  assert.match(fullPrompt, /严禁误写成丙本人的 pregnancyBelief/);
});

test('multi-carrier shared-spouse case: GM scoped pregnancy_companions vs character secrecy', () => {
  // 甲、乙两名卵方共用同为卵方的配偶丙；丙只得知甲的报告，乙离场且有秘密怀孕
  const payload = {
    narrative_density: 'balanced',
    pregnancy_companions: [
      { female: '甲', partner: '丙', knows: true, note: '丙听见诊所回报甲怀孕' },
      { female: '乙', partner: '丙', knows: '未记录' },
    ],
    existing_state: {
      甲: {
        name: '甲',
        profile: {
          base: { isHere: true, stage: '孕早期', days: 48, race: '人类' },
          belief: { pregnancyBelief: 'unaware' },
          pregnant: {
            pregnantDays: 48,
            fetusesCount: 2,
            fetuses: [
              { embryoId: 1, fathers: '丙', embryoType: '胎生' },
              { embryoId: 2, fathers: '外人丁', embryoType: '胎生' },
            ],
          },
        },
      },
      乙: {
        name: '乙',
        offscreen: true,
        profile: {
          base: { isHere: false, stage: '孕中期', days: 105, race: '精灵' },
          belief: { pregnancyBelief: 'convinced', special: '乙离场隐瞒怀孕' },
          cognitionRecords: [{ id: 2, time: '昨日', method: 'test', content: '乙偷偷测出双杠' }],
          cognitionEarlier: '乙未授权旧摘要：早已怀疑怀孕',
          diary: [{ time: '昨日', content: '乙私密日记：先瞒着丙。' }],
          pregnant: {
            pregnantDays: 105,
            fetusesCount: 1,
            fetuses: [{ embryoId: 3, fathers: '外人戊', embryoType: '胎生' }],
          },
        },
      },
      丙: {
        name: '丙',
        profile: {
          base: { isHere: true, stage: '卵泡期', days: 5, race: '人类' },
          belief: { pregnancyBelief: 'unaware', special: '丙自身未孕，只是甲的配偶' },
        },
      },
    },
  };

  // GM 模式：接收有向 pregnancy_companions，限定主体、禁止推论胎数/胎父、明示未知不等于不知
  const gmPrompt = buildMainFlowStatePrompt({ ...payload, narrative_perspective: 'gm' });
  assert.match(gmPrompt, /\[有向伴侣知情范围（GM 参考）\]/);
  assert.match(gmPrompt, /丙听见诊所回报甲怀孕/);
  assert.match(gmPrompt, /严禁跨角色迁移/);
  assert.match(gmPrompt, /不得推论其知晓胎数、真实胎父或真假孕真相/);
  assert.match(gmPrompt, /未知／未记录不等于一定不知/);
  assert.match(gmPrompt, /GM 旁白与离场角色的秘密绝不可当作在场角色的知情证据/);

  // 角色视角：不输出有向伴侣表、严格隐藏乙的离场秘密与私有认知、隐藏甲未察觉真孕与真实父方
  const charPrompt = buildMainFlowStatePrompt({ ...payload, narrative_perspective: 'character' });
  assert.equal(charPrompt.includes('[有向伴侣知情范围'), false, 'character mode must not output GM directed companion block');
  for (const secret of [
    '外人丁',
    '外人戊',
    '乙离场隐瞒怀孕',
    '乙偷偷测出双杠',
    '乙未授权旧摘要',
    '乙私密日记',
    '孕早期',
    '孕中期',
    'fetusesCount',
  ]) {
    assert.equal(charPrompt.includes(secret), false, `character mode leaked multi-carrier secret: ${secret}`);
  }
  assert.match(charPrompt, /丙自身未孕，只是甲的配偶/);
});

test('cognition_view renders unknown/legacy, multi-fetus, pseudopregnancy, long text, and escapes XSS', () => {
  // 未知／旧档
  const emptyHtml = renderBeliefOverview(null);
  assert.match(emptyHtml, /怀孕认知：未知/);
  assert.match(emptyHtml, /旧存档或暂无明确认知/);

  const emptyExamHtml = renderLastExamCard(null);
  assert.match(emptyExamHtml, /暂无最近检查记录/);

  // 多胎、陈旧、假孕、长文本与 XSS 注入
  const longText = '超长诊断说明'.repeat(60);
  const xss = '<script>window.__xss=1</script></bs_biotracker>"\'&';
  const beliefHtml = renderBeliefOverview({
    pregnancyBelief: 'convinced',
    stale: true,
    gestationDays: 84,
    fetusCount: 2,
    gestationSpeed: 1.5,
    dueDate: xss,
    special: longText,
    fetuses: [
      { id: 'f1', embryoId: 7, gender: '女', father: xss, alive: true, gestationDays: 84 },
      { id: 'f2', gender: '男', health: '虚构双胞胎', alive: false },
    ],
  }, { stage: '假孕期' });

  assert.match(beliefHtml, /怀孕认知：确信怀孕/);
  assert.match(beliefHtml, /陈旧待核/);
  assert.match(beliefHtml, /GM 阶段：假孕期/);
  assert.match(beliefHtml, /主观胎儿清单（2）/);
  assert.match(beliefHtml, /已关联/);
  assert.match(beliefHtml, /未关联/);
  assert.match(beliefHtml, /自认已逝／中止/);
  assert.equal(beliefHtml.includes('<script>'), false, 'belief HTML must escape script tags');
  assert.match(beliefHtml, /&lt;script&gt;window\.__xss=1&lt;\/script&gt;/);

  const examHtml = renderLastExamCard({
    time: xss,
    checkup: `${longText} ${xss}`,
    truth: `GM 真相：${xss}`,
  });
  assert.match(examHtml, /检查经过与口头诊断（checkup）/);
  assert.match(examHtml, /GM 客观对照（truth・不代表任何人知情）/);
  assert.equal(examHtml.includes('<script>'), false, 'exam HTML must escape script tags');
  assert.match(examHtml, /&lt;script&gt;window\.__xss=1&lt;\/script&gt;/);
});

test('projectNarrativeState does not leak hidden fetuses in gm mode while preserving existing guards', () => {
  const projected = projectNarrativeState({
    甲: {
      name: '甲',
      profile: {
        base: { stage: '孕早期', days: 50 },
        pregnant: {
          fetusesCount: 2,
          fetuses: [
            { embryoId: 1, fathers: 'A', embryoType: '胎生', tags: ['diapause', 'identical'] },
            { embryoId: 2, fathers: 'B', embryoType: '胎生', pendingImplantation: false, superfetationHidden: true },
          ],
        },
      },
    },
  }, [], { perspective: 'gm' });
  const fetuses = projected['甲'].profile.pregnant.fetuses;
  assert.equal(fetuses.length, 2);
  assert.deepEqual(fetuses[0].tags, ['identical'], 'diapause remains hidden in gm mode');
});

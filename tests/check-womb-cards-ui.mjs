// Local mock-host smoke check; requires Chrome and Node 22+, no live chat is touched.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-womb-cards-'));
const server = createServer((request, response) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (!path.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(path);
    // Observe the actual renderer during a switch without depending on animation timing.
    if (path.endsWith('uterus_render.js')) body = Buffer.from(body.toString().replace(
      'let cue = null;', 'let cue = null; window.activeWombCue = () => cue?.type ?? null;',
    ));
    if (path.endsWith('ui-harness.html')) body = Buffer.from(body.toString().replace("await import('/index.js');", `
      const first = chatState.characters.望舒;
      first.profile.pregnant.fetuses[0].talents = [{skillId:2,level:1,exp:20}];
      chatState.characters.乙 = {...structuredClone(first), name:'乙'};
      for (const name of ['蓄养','双黄','互锁','后排']) {
        const owner = {...structuredClone(first),name};
        const p = owner.profile;
        const type = name==='蓄养'?'胎转卵生':name==='互锁'?'胎生':'卵生';
        const lock = name==='互锁';
        p.base.stage = lock?'第一产程':name==='蓄养'?'孕中期':'孕晚期';
        p.immune.realisticLabor = true;
        const fetuses = [1,2].slice(0,name==='蓄养'?1:2).map((id,i)=>({
          embryoId:id,embryoType:type,weight:1,health:50,race:'人类',gender:'女',amnionDurability:100,
          nutrientId:id,row:name==='后排'?i+1:i,lane:0,sacId:type==='卵生'?1:null,
          descentStage:lock?0:-2,tendencyAngle:lock&&!i?180:0,inletIntruder:lock&&!!i
        }));
        const days = name==='蓄养'?158:265;
        p.pregnant = {pregnantDays:days,effectivePregnantDays:days,fetuses,fetusesCount:fetuses.length,
          presentingEmbryoId:lock?1:null,nutrients:fetuses.map(f=>({
            id:f.embryoId,kind:type==='卵生'?'yolk':'placenta',state:'active',embryoIds:[f.embryoId],
            integrity:1,efficiency:1,reserve:0.9,position:{face:type==='卵生'?'cavity':'anterior',side:f.embryoId===1?-2:2,height:-2}
          }))};
        chatState.characters[name]=owner;
      }
      const many = {...structuredClone(first),name:'多排'};
      many.profile.base.stage='第一产程';
      const group = Array.from({length:11},(_,i)=>({
        embryoId:i+1,embryoType:'胎生',race:'人类',weight:1,health:50,amnionDurability:100,
        row:Math.floor(i/5),lane:i%5<2?i%5:i%5-2,descentStage:i===10?0:i%5<2?-3:-2,
      }));
      many.profile.pregnant={pregnantDays:265,effectivePregnantDays:265,fetuses:group,fetusesCount:11,presentingEmbryoId:11};
      chatState.characters.多排=many;
      const mother = {...structuredClone(first), name:'待孵'};
      mother.profile.base.stage='产后恢复';
      mother.profile.base.days=7;
      mother.profile.bio={...mother.profile.bio,recoveryDays:28};
      mother.profile.pregnant={fetuses:[]};
      mother.profile.children=[];
      mother.profile.hatchingEggs=[
        {members:[{race:'鸟人',memory:['内部记忆']},{race:'鸟人'}],shellMaturity:0.6382},
        {members:[{embryoId:3,race:'龙族'}],settledAtMinute:0,incubatedDays:7,hatchDays:28},
        {members:[{race:'精灵'},{race:'海马族'}]},
        {members:[{embryoId:4,race:'龟族',health:50,reserve:0.78}],settledAtMinute:0,incubatedDays:0,hatchDays:100,shellIntegrity:0.1,membrane:1},
        {members:[{embryoId:5,race:'龟族',health:50,reserve:0.78},{embryoId:6,race:'龟族',health:0,reserve:0,rescue:{settledAt:0,gained:0}}],settledAtMinute:0,incubatedDays:70,hatchDays:100,shellIntegrity:0.01,membrane:0,breach:true},
      ];
      chatState.characters.待孵=mother;
      const mixed = {...structuredClone(mother),name:'混合产后'};
      mixed.profile.children=[{name:'小禾',gender:'女',age:0,race:'人类'}];
      mixed.profile.hatchingEggs=[mother.profile.hatchingEggs[0]];
      chatState.characters.混合产后=mixed;
      const listeners = new Map();
      ctx.event_types.CHAT_CHANGED = 'chat_changed';
      ctx.eventSource = {
        on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
        off(type, fn) { listeners.get(type)?.delete(fn); },
        removeListener(type, fn) { listeners.get(type)?.delete(fn); },
        once(type, fn) {
          const wrap = (...a) => { listeners.get(type)?.delete(wrap); return fn(...a); };
          this.on(type, wrap);
        },
      };
      ctx.extensionSettings.bs_biotracker.chatStates.other = structuredClone(chatState);
      const { getChatKey } = await import('/scripts/state.js');
      window.changeChat = () => { ctx.chatId = 'other'; };
      window.triggerStatusRefresh = async () => {
        for (const fn of [...(listeners.get('chat_changed') || [])]) await fn();
      };
      window.setHeaderTimeCase = (minutesPassed, clearCalendar = true) => {
        if (clearCalendar) ctx.extensionSettings.bs_biotracker.calendar = null;
        ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)].minutesPassed = minutesPassed;
      };
      window.setLongPregnantDays = (name, effectiveDays, elapsedDays) => {
        const p = ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)].characters[name]?.profile?.pregnant;
        if (p) { p.effectivePregnantDays = effectiveDays; p.pregnantDays = elapsedDays; }
      };
      await import('/index.js');`));
    response.setHeader('Content-Type', path.endsWith('.html') ? 'text/html;charset=utf-8' : path.endsWith('.css') ? 'text/css' : 'text/javascript;charset=utf-8');
    response.end(body);
  } catch { response.writeHead(404); response.end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir='+artifacts, '--no-first-run', '--disable-background-networking', 'about:blank'], {windowsHide:true,stdio:'ignore'});
let ws, sequence = 0;
const pending = new Map(), errors = [];
const call = (method,params={}) => new Promise((resolve,reject) => {
  const id=++sequence; pending.set(id,{resolve,reject}); ws.send(JSON.stringify({id,method,params}));
  setTimeout(()=>{if(pending.delete(id))reject(Error('Timeout: '+method))},15000).unref();
});
async function evaluate(expression) {
  const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
try {
  let port;for(let i=0;i<100;i++){try{port=readFileSync(join(artifacts,'DevToolsActivePort'),'utf8').split('\n')[0];break}catch{}await sleep(100)}
  if(!port)throw Error('Chrome did not start');
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
  ws.addEventListener('message',event=>{const message=JSON.parse(event.data);if(pending.has(message.id)){const task=pending.get(message.id);pending.delete(message.id);message.error?task.reject(Error(JSON.stringify(message.error))):task.resolve(message.result)}else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text)});
  await call('Runtime.enable');await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1400,height:1000,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/tests/ui-harness.html`});
  for(let i=0;i<150;i++){if(await evaluate("!!document.querySelector('[data-nav-view=\"track-list\"]')"))break;await sleep(100)}
  for(let i=0;i<100;i++){if(await evaluate("document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width>0"))break;await sleep(100)}
  if(!await evaluate("document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width>0"))throw Error('Panel did not open');

  await evaluate(`
    window.selectMother = name => {
      document.querySelector('[data-nav-view="track-list"]').click();
      [...document.querySelectorAll('.bs-bt-track-character-button')].find(b=>b.querySelector('.bs-bt-track-character-name').textContent===name).click();
      document.querySelector('[data-track-tab="pregnancy"]').click();
    };
    window.readCards = () => {
      const panel = document.querySelector('#bs-bt-womb-cards');
      return [!panel.hidden,panel.scrollTop,panel.querySelector('details[data-womb-fetus]').open,panel.querySelector('details[data-womb-talents]').open];
    };
    selectMother('小茉');
    document.querySelector('.bs-bt-view.is-active [data-womb-replay]').click();
    if (!window.activeWombCue()) throw Error('Expected an active replay before switching');
    selectMother('望舒');
    if (window.activeWombCue()) throw Error('Previous character replay survived switch');
    window.metrics = () => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const canvas = rect('[data-womb-host]');
      const view = rect('#bs-bt-viewport');
      const dialog = rect('.bs-bt-modal__dialog');
      const alertNode = document.querySelector('#bs-bt-view-track-char.is-active .bs-bt-womb-alert');
      const alertRect = alertNode?.getBoundingClientRect() || null;
      if(rect('#bs-bt-time').right > rect('#bs-bt-title').left-3) throw Error('Day overlaps title');
      return {
        left: dialog.left, right: innerWidth - dialog.right,
        top: canvas.top - view.top, bottom: view.bottom - canvas.bottom,
        gap: rect('.bs-bt-help-button').left - rect('#bs-bt-title').right,
        scrollTop: document.querySelector('#bs-bt-viewport').scrollTop,
        headerTime: document.querySelector('#bs-bt-time')?.textContent || '',
        alertText: alertNode?.textContent || '',
        alertTop: alertRect ? alertRect.top - view.top : null,
        alertBottom: alertRect ? view.bottom - alertRect.bottom : null,
        alertOverflow: alertNode ? alertNode.scrollWidth - alertNode.clientWidth : 0,
      };
    };
  `);
  await sleep(300);
  console.log(artifacts);
  const shot = async name => {
    const image = await call('Page.captureScreenshot',{format:'png'});
    writeFileSync(join(artifacts,name+'.png'),Buffer.from(image.data,'base64'));
  };
  for (const width of [1400,390,320,1280]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:false});
    await sleep(200);
    const m=await evaluate('metrics()');
    console.log(width,m);
    if(m.top<0 || m.bottom<0 || m.gap<4 || (width<=390 ? Math.abs(m.left-m.right)>1 : m.right!==24)) throw Error('Layout failed '+width);
    await shot('layout-'+width);
  }
  await evaluate(`
    const toggle = document.querySelector('[data-womb-cards-toggle]');
    toggle.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
    toggle.focus();
    if(document.querySelector('#bs-bt-themed-tip').hidden) throw Error('Tooltip was not exercised');
    toggle.click();
    if(!document.querySelector('#bs-bt-themed-tip').hidden) throw Error('Tooltip obscures cards');

    document.querySelector('[data-womb-fetus]').open = true;
    document.querySelector('[data-womb-talents]').open = true;
    document.querySelector('#bs-bt-womb-cards').scrollTop = 50;
  `);
  await sleep(200);
  const before = await evaluate('readCards()');
  if (!before.every(Boolean)) throw Error('Fixture failed: '+JSON.stringify(before));
  await evaluate(`selectMother('望舒')`);
  await sleep(100);
  const same = await evaluate('readCards()');
  if (String(same)!==String(before)) throw Error('Same owner lost state: '+JSON.stringify(same));
  await evaluate(`
    window.oldCard=document.querySelector('[data-womb-fetus]');
    window.oldPanel=document.querySelector('#bs-bt-womb-cards');
    document.querySelector('canvas.bs-bt-womb-thumb').click();
    selectMother('乙');
    oldCard.dispatchEvent(new Event('toggle'));
    oldPanel.dispatchEvent(new Event('scroll'));
  `);
  await sleep(250);
  for (const name of ['乙','望舒']) {
    await evaluate('selectMother('+JSON.stringify(name)+')');
    const next=await evaluate('readCards()');
    if(next.some(Boolean)) throw Error('Cross-owner carryover: '+JSON.stringify(next));
  }
  await evaluate(`
    document.querySelector('[data-womb-cards-toggle]').click();
    document.querySelector('[data-womb-fetus]').open = true;
    changeChat();
    selectMother('望舒');
  `);
  if ((await evaluate('readCards()')).some(Boolean)) throw Error('Same character carried state to another chat');
  const after = await evaluate('readCards()');
  await evaluate(`document.querySelector('[data-theme-option="iphone"]').click()`);
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  for(const [i,name] of ['蓄养','双黄','互锁','后排','多排'].entries()) {
    await evaluate('selectMother('+JSON.stringify(name)+')');
    await sleep(350);
    const m=await evaluate('metrics()');
    const labels=await evaluate(`[...document.querySelectorAll('[data-womb-fetus]')].map(el=>el.textContent.match(/同壳跨排→第.排|入口 H/g)).flat().filter(Boolean)`);
    console.log(name,m,labels);
    if(m.gap<4 || m.bottom<0 || m.top<0) throw Error('iPhone viewport failed');
    if(name==='后排' && !['同壳跨排→第2排','同壳跨排→第3排'].every(label=>labels.includes(label)))throw Error('Cross-row labels');
    if(name==='互锁' && labels.filter(t=>t==='入口 H').length!==2)throw Error('Missing inlet badge');
    if(name==='互锁') {
      if(m.alertText!=='1胎2胎互锁卡在入口' || m.alertTop<0 || m.alertBottom<4 || m.alertOverflow>1)
        throw Error('Twin lock alert clipped on iPhone 390: '+JSON.stringify(m));
    }
    if(name==='多排'){
      const badge=await evaluate(`document.querySelector('[data-womb-fetus="11"] .bs-bt-womb-row-badge')?.outerHTML`);
      if(!badge?.includes('入口 H') || !badge.includes('来自第3排')) throw Error('Z2 inlet label: '+badge);
    }
    await shot('case-'+i);
  }
  // RC-06: 窄屏互锁警语免手动卷动完整可见（iPhone/Retro、320/390/桌机、长天数标题、重绘不抢卷动、切角复位）
  await evaluate(`
    setHeaderTimeCase(359 * 1440 + 600, true);
    setLongPregnantDays('互锁', 1288, 644);
  `);
  for (const theme of ['iphone', 'retro']) {
    await evaluate(`document.querySelector('[data-theme-option="${theme}"]').click()`);
    await sleep(150);
    for (const [width, height, mobile] of [[320, 568, true], [320, 844, true], [390, 844, true], [1280, 900, false]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await sleep(120);
      await evaluate(`document.querySelector('#bs-bt-viewport').scrollTop = 0; selectMother('互锁');`);
      await sleep(250);
      const m = await evaluate('metrics()');
      console.log(`rc06-${theme}-${width}x${height}`, m);
      if (m.alertText !== '1胎2胎互锁卡在入口') throw Error(`Missing twin lock alert (${theme} ${width}x${height}): ${JSON.stringify(m)}`);
      if (m.alertTop < 0 || m.alertBottom < 4 || m.alertOverflow > 1) {
        throw Error(`Twin lock alert clipped (${theme} ${width}x${height}): ${JSON.stringify(m)}`);
      }
      if (m.gap < 4) throw Error(`Header gap too narrow (${theme} ${width}x${height}): ${JSON.stringify(m)}`);
      if (width <= 390 ? Math.abs(m.left - m.right) > 1 : m.right !== 24) {
        throw Error(`Dialog dock failed (${theme} ${width}x${height}): ${JSON.stringify(m)}`);
      }
      if (height >= 844 && (m.top < 0 || m.bottom < 0)) {
        throw Error(`Womb canvas clipped (${theme} ${width}x${height}): ${JSON.stringify(m)}`);
      }
      // 重绘不应抢走玩家手动阅读位置
      const scrollCheck = await evaluate(`(async () => {
        const vp = document.querySelector('#bs-bt-viewport');
        const target = Math.min(220, Math.max(40, vp.scrollHeight - vp.clientHeight));
        vp.scrollTop = target;
        const before = vp.scrollTop;
        await triggerStatusRefresh();
        await new Promise(r => setTimeout(r, 120));
        const afterRefresh = vp.scrollTop;
        window.dispatchEvent(new Event('resize'));
        await new Promise(r => setTimeout(r, 120));
        const afterResize = vp.scrollTop;
        return { before, afterRefresh, afterResize };
      })()`);
      if (Math.abs(scrollCheck.afterRefresh - scrollCheck.before) > 1 || Math.abs(scrollCheck.afterResize - scrollCheck.before) > 1) {
        throw Error(`Scroll stolen on redraw/resize (${theme} ${width}x${height}): ${JSON.stringify(scrollCheck)}`);
      }
      // 切角再切回互锁：必须重新自动定位到完整警语
      await evaluate(`selectMother('望舒')`);
      await sleep(180);
      await evaluate(`selectMother('互锁')`);
      await sleep(220);
      const afterSwitch = await evaluate('metrics()');
      if (afterSwitch.alertTop < 0 || afterSwitch.alertBottom < 4) {
        throw Error(`Twin lock alert not re-framed after character switch (${theme} ${width}x${height}): ${JSON.stringify(afterSwitch)}`);
      }
    }
  }
  await evaluate(`document.querySelector('[data-theme-option="iphone"]').click()`);
  for (const width of [390,320]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate(`
      setHeaderTimeCase(0, false); // 蛋的剩余天数看故事时钟，前面的案例把它拨走了
      selectMother('待孵');
      document.querySelector('[data-track-tab="experience"]').click();
      document.querySelector('.bs-bt-hatching-eggs').scrollIntoView({block:'center'});
    `);
    await sleep(200);
    const eggView=await evaluate(`(()=>{
      const section=document.querySelector('.bs-bt-hatching-eggs');
      return {text:section.textContent,rows:section.querySelectorAll('li').length,overflow:section.scrollWidth-section.clientWidth,
        interactive:!!section.querySelector('button,input,a'),summary:document.querySelector('.bs-bt-track-lineage-row').textContent};
    })()`);
    if(eggView.rows!==5 || eggView.overflow>1 || eggView.interactive || !eggView.summary.includes('尚未计入子女')
       || !['每枚各自孵化，到期破壳','约剩 21 天','尚未开始计时','5 枚 · 共 8 胎','天后失守，届时可提前破壳','5号待决定，保育约 10 天可离壳','6号保育中，保育额度也不够','同壳 2 胎','鸟人','龙族','精灵、海马族'].every(t=>eggView.text.includes(t))
       || /内部记忆|0.6382/.test(eggView.text))throw Error(JSON.stringify(eggView));
    await shot('eggs-'+width);
    await evaluate(`selectMother('混合产后');document.querySelector('[data-track-tab="experience"]').click()`);
    if(!await evaluate(`document.querySelector('.bs-bt-track-lineage-row').textContent.includes('共 1 名子女') &&
      document.querySelector('.bs-bt-hatching-eggs').textContent.includes('1 枚 · 共 2 胎')`)) throw Error('Eggs counted as born children');
    await evaluate(`selectMother('望舒');document.querySelector('[data-track-tab="experience"]').click()`);
    if(await evaluate("!!document.querySelector('.bs-bt-hatching-eggs')"))throw Error('Eggs shown for wrong owner');
  }
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log(JSON.stringify({before,same,chatSwitch:true,after,errors}));
} finally {
  if(ws){try{await call('Browser.close')}catch{}ws.close()}chrome.kill();server.close();
}

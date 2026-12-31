// 契约测试：注册页的草稿／进行中请求必须跨越「关掉小手机再打开」，并在换聊天时隔离；
// v1.8.3 §8 撤除 6×6 繁育推演入口与草稿。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const controller = await readFile(new URL('../index.js', import.meta.url), 'utf8');

test('opening the modal no longer wipes the register page unconditionally', () => {
  // 重置逻辑集中到 resetRegisterPageState，且只能由 syncRegisterPageOnOpen 在换聊天时调用
  assert.match(controller, /function resetRegisterPageState\(\)/);
  assert.equal((controller.match(/resetRegisterPageState\(\)/g) || []).length, 2);
  const sync = controller.match(/function syncRegisterPageOnOpen\(ctx\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(sync, /registerPageChatKey === chatKey/);
  assert.match(sync, /!isSameChat && !hasPendingRegistryOperations\(\)/);
  assert.match(sync, /restorePendingRegistryOperations\(\)/);

  // applySettingsToForm 不再直接清空草稿，且不再包含旧繁育推演草稿
  const applyForm = controller.match(/function applySettingsToForm\(ctx\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(applyForm, /syncRegisterPageOnOpen\(ctx\)/);
  assert.doesNotMatch(controller, /registryBreedingInferenceDraft|runRegistryBreedingInference|applyRegistryBreedingInference/);
});

test('every async register-page action is throttled and restorable (v1.8.3 4-tab register)', () => {
  for (const key of ['register', 'registerBundle', 'wardrobe', 'outfit', 'diary', 'skill']) {
    assert.match(controller, new RegExp(`isRegistryOperationPending\\('${key}'\\)`), `${key} 缺少重复触发保护`);
    assert.match(controller, new RegExp(`endRegistryOperation\\((?:'${key}'|opKey)\\)`), `${key} 未在结束时释放`);
  }
  assert.match(controller, /beginRegistryOperation\(opKey, busyMessage\)/);
  assert.match(controller, /endRegistryOperation\(opKey\)/);
  const restore = controller.match(/function restorePendingRegistryOperations\(\)[\s\S]*?\r?\n\}\r?\n/)?.[0] || '';
  assert.match(restore, /setButtonBusy\(document\.getElementById\(ui\.buttonId\), true, ui\.busyText\)/);
  assert.match(restore, /ui\.setStatus\(message\)/);
});

test('base.days validation matches the engine 0-based stage day', () => {
  // 引擎每次切换阶段都写 base.days = 0，界面再按「第 N+1 天」显示，
  // 所以完整变量的校验不能要求 >= 1，否则刚换排卵周期的角色改不了变量。
  assert.doesNotMatch(controller, /profile\.base\.days 必须大于等于 1/);
  assert.match(controller, /profile\.base\?\.days === 'number' && profile\.base\.days < 0/);
  assert.match(controller, /profile\.base\.days 不能是负数/);
});

// 本機測試：不用連 Dialogflow，直接模擬整個求籤流程
// 執行：npm test
const assert = require('assert');
const { handlers, throwJiao, lotNoFromText, parseChineseNumber } = require('./index');
const LOTS = require('./lots.json');

const session = 'projects/test/agent/sessions/demo';
let contexts = [];

function call(intent, queryText, parameters = {}) {
  const body = { session, queryResult: { queryText, parameters, intent: { displayName: intent }, outputContexts: contexts } };
  const res = handlers[intent](body);
  // 模擬 Dialogflow 更新 context
  for (const c of res.outputContexts) {
    contexts = contexts.filter(x => x.name !== c.name);
    if (c.lifespanCount > 0) contexts.push(c);
  }
  console.log(`\n> ${queryText}\n${res.fulfillmentText}`);
  return res;
}

// 中文數字解析
assert.strictEqual(parseChineseNumber('七'), 7);
assert.strictEqual(parseChineseNumber('十二'), 12);
assert.strictEqual(parseChineseNumber('四十五'), 45);
assert.strictEqual(parseChineseNumber('六十'), 60);
assert.strictEqual(lotNoFromText('解第7籤'), 7);
assert.strictEqual(lotNoFromText('幫我解第十六籤'), 16);

// 擲筊機率：聖筊約 50%
const n = 20000; let holy = 0;
for (let i = 0; i < n; i++) if (throwJiao() === '聖筊') holy++;
assert.ok(Math.abs(holy / n - 0.5) < 0.02, '聖筊機率應接近 1/2');

// 沒問事不能擲筊、沒聖筊不能抽籤
assert.match(call('02 擲筊', '擲筊').fulfillmentText, /先問事/);
assert.match(call('03 抽籤', '抽籤').fulfillmentText, /聖筊/);

// 完整流程
call('Default Welcome Intent', '你好');
call('01 問事', '最近桃花如何', { category: '感情', time_range: '最近' });
let r;
for (let i = 0; i < 20; i++) {
  r = call('02 擲筊', '擲筊');
  if (/聖筊」（一正一反）/.test(r.fulfillmentText)) break;
  if (/重新問/.test(r.fulfillmentText)) call('01 問事', '我想問感情', { category: '感情' });
}
r = call('03 抽籤', '抽籤');
const no = Number(r.fulfillmentText.match(/第 (\d+) 籤/)[1]);
assert.ok(LOTS.some(l => l.no === no));
r = call('04 解籤', `解第${no}籤`);
assert.match(r.fulfillmentText, /白話解釋/);
assert.match(r.fulfillmentText, /你問的感情/);

// 抽完籤要重新擲筊才能再抽
assert.match(call('03 抽籤', '抽籤').fulfillmentText, /聖筊/);
// 不存在的籤號
assert.match(call('04 解籤', '解第2籤').fulfillmentText, /還沒有第 2 籤/);
call('05 重新開始', '重新開始');

// 資料完整性
for (const l of LOTS) {
  assert.strictEqual(l.poem.length, 4);
  for (const k of ['感情', '學業', '事業', '健康', '財運']) assert.ok(l.advice[k], `${l.no} 缺 ${k}`);
}
console.log(`\n✅ 全部測試通過（共 ${LOTS.length} 支籤）`);

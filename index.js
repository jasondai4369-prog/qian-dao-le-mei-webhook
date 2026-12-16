// 籤到了沒：AI 解籤師 — Dialogflow ES webhook
// 流程：問事 → 擲筊（聖筊才能抽）→ 抽籤 → 解籤
const express = require('express');
const path = require('path');
const LOTS = require(path.join(__dirname, 'lots.json'));

const app = express();
app.use(express.json());

const MAX_TRIES = 3; // 連續 3 次沒擲到聖筊就請使用者重新問
const USE_LINE_QUICKREPLY = process.env.USE_LINE_QUICKREPLY === 'true';

// ---------- 工具函式 ----------
const ctxName = (session, name) => `${session}/contexts/${name}`;

function getCtx(body, name) {
  const list = body.queryResult.outputContexts || [];
  return list.find(c => c.name.endsWith(`/contexts/${name}`));
}

// 擲筊：兩片筊各自正反機率約 1/2
// 一正一反 = 聖筊(1/2)，兩平面朝上 = 笑筊(1/4)，兩凸面朝上 = 陰筊(1/4)
function throwJiao(rand = Math.random) {
  const a = rand() < 0.5;
  const b = rand() < 0.5;
  if (a !== b) return '聖筊';
  return a ? '笑筊' : '陰筊';
}

const CN_NUM = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 把「七」「十二」「四十五」「六十」轉成數字
function parseChineseNumber(s) {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (s.includes('十')) {
    const [t, o] = s.split('十');
    const tens = t === '' ? 1 : CN_NUM[t];
    const ones = o === '' ? 0 : CN_NUM[o];
    if (tens === undefined || ones === undefined) return null;
    return tens * 10 + ones;
  }
  return s.length === 1 && CN_NUM[s] !== undefined ? CN_NUM[s] : null;
}

// 從使用者原句抓籤號，例如「解第7籤」「解第十二籤」
function lotNoFromText(text) {
  const m = (text || '').match(/第\s*([0-9]+|[零〇一二兩三四五六七八九十]+)\s*[籤签首支]/);
  return m ? parseChineseNumber(m[1]) : null;
}

function formatPoem(lot) {
  return lot.poem.join('，') + '。';
}

function reply(text, contexts = [], quick = []) {
  const res = { fulfillmentText: text, outputContexts: contexts };
  if (USE_LINE_QUICKREPLY && quick.length) {
    res.fulfillmentMessages = [
      { text: { text: [text] } },
      {
        platform: 'LINE',
        payload: {
          line: {
            type: 'text',
            text,
            quickReply: {
              items: quick.map(q => ({ type: 'action', action: { type: 'message', label: q, text: q } }))
            }
          }
        }
      }
    ];
  }
  return res;
}

// ---------- 各 Intent 的處理 ----------
const handlers = {
  'Default Welcome Intent': (body) => reply(
    '歡迎來到「籤到了沒」🙏 我是 AI 解籤師。\n' +
    '求籤分四步：問事 → 擲筊 → 抽籤 → 解籤。\n' +
    '先告訴我你想問什麼，例如「我想問感情」或「最近學業如何」。',
    [], ['我想問感情', '我想問學業', '我想問事業', '我想問財運']
  ),

  '01 問事': (body) => {
    const s = body.session;
    const p = body.queryResult.parameters || {};
    const category = p.category || '';
    const time = p.time_range || '';
    if (!category) {
      return reply('你想問哪一方面呢？可以選：感情、學業、事業、健康、財運。',
        [], ['感情', '學業', '事業', '健康', '財運']);
    }
    const timeText = time ? `${time}的` : '';
    return reply(
      `好的，你想問${timeText}「${category}」。\n請在心裡默念你的姓名和問題，然後輸入「擲筊」，請神明同意出籤。`,
      [
        { name: ctxName(s, 'asked'), lifespanCount: 10, parameters: { category, time_range: time, tries: 0 } },
        { name: ctxName(s, 'thrown'), lifespanCount: 0 },
        { name: ctxName(s, 'drawn'), lifespanCount: 0 }
      ],
      ['擲筊']
    );
  },

  '02 擲筊': (body) => {
    const s = body.session;
    const asked = getCtx(body, 'asked');
    if (!asked) return reply('要先問事才能擲筊喔，請先說你想問什麼，例如「我想問感情」。');
    const params = asked.parameters || {};
    const tries = (Number(params.tries) || 0) + 1;
    const result = throwJiao();

    if (result === '聖筊') {
      return reply(
        `🥢 擲出「聖筊」（一正一反）！神明同意了。\n請輸入「抽籤」抽出你的籤。`,
        [
          { name: ctxName(s, 'asked'), lifespanCount: 10, parameters: { ...params, tries: 0 } },
          { name: ctxName(s, 'thrown'), lifespanCount: 3, parameters: { jiao: '聖筊' } }
        ],
        ['抽籤']
      );
    }

    const meaning = result === '笑筊'
      ? '「笑筊」（兩面朝上），代表神明笑而不答，可能問題不夠清楚。'
      : '「陰筊」（兩面朝下），代表神明不同意，或時機還沒到。';

    if (tries >= MAX_TRIES) {
      return reply(
        `🥢 擲出${meaning}\n已經連續 ${MAX_TRIES} 次沒有聖筊，建議換個方式重新問，例如說得更具體一點。請重新輸入你想問的事。`,
        [
          { name: ctxName(s, 'asked'), lifespanCount: 0 },
          { name: ctxName(s, 'thrown'), lifespanCount: 0 }
        ],
        ['我想問感情', '我想問學業', '我想問事業']
      );
    }
    return reply(
      `🥢 擲出${meaning}\n沒有聖筊不能抽籤，請再輸入一次「擲筊」（第 ${tries}/${MAX_TRIES} 次）。`,
      [
        { name: ctxName(s, 'asked'), lifespanCount: 10, parameters: { ...params, tries } },
        { name: ctxName(s, 'thrown'), lifespanCount: 0 }
      ],
      ['擲筊']
    );
  },

  '03 抽籤': (body) => {
    const s = body.session;
    const thrown = getCtx(body, 'thrown');
    if (!thrown || (thrown.parameters || {}).jiao !== '聖筊') {
      return reply('要先擲到「聖筊」才能抽籤喔，請輸入「擲筊」。', [], ['擲筊']);
    }
    const lot = LOTS[Math.floor(Math.random() * LOTS.length)];
    return reply(
      `🎋 你抽到第 ${lot.no} 籤（${lot.ganzhi}・${lot.level}）\n\n${lot.poem.join('\n')}\n\n輸入「解第${lot.no}籤」看白話解釋和典故。`,
      [
        { name: ctxName(s, 'thrown'), lifespanCount: 0 },
        { name: ctxName(s, 'drawn'), lifespanCount: 5, parameters: { lot_no: lot.no } }
      ],
      [`解第${lot.no}籤`]
    );
  },

  '04 解籤': (body) => {
    const s = body.session;
    const p = body.queryResult.parameters || {};
    const drawn = getCtx(body, 'drawn');
    const asked = getCtx(body, 'asked');
    const category = (asked && asked.parameters && asked.parameters.category) || '';

    const no = Number(p.lot_no) || lotNoFromText(body.queryResult.queryText) ||
      (drawn && Number(drawn.parameters.lot_no)) || null;
    if (!no) return reply('你想解第幾籤呢？例如輸入「解第7籤」。');

    const lot = LOTS.find(l => l.no === no);
    if (!lot) {
      const list = LOTS.map(l => l.no).join('、');
      return reply(`目前資料庫還沒有第 ${no} 籤，現有的籤號：${list}。`);
    }

    let text =
      `📜 第 ${lot.no} 籤（${lot.ganzhi}・${lot.level}）\n${formatPoem(lot)}\n\n` +
      `【白話解釋】\n${lot.plain}\n\n` +
      `【典故：${lot.story_title}】\n${lot.story}`;
    if (category && lot.advice[category]) {
      text += `\n\n【你問的${category}】\n${lot.advice[category]}`;
    }
    text += '\n\n籤詩只是參考，決定還是在你自己 🙏 想再問別的事，輸入「重新開始」。';

    return reply(text, [{ name: ctxName(s, 'drawn'), lifespanCount: 5, parameters: { lot_no: lot.no } }],
      ['重新開始']);
  },

  '05 重新開始': (body) => {
    const s = body.session;
    return reply('好的，我們重新來過。請告訴我你想問什麼？',
      ['asked', 'thrown', 'drawn'].map(n => ({ name: ctxName(s, n), lifespanCount: 0 })),
      ['我想問感情', '我想問學業', '我想問事業', '我想問財運']);
  }
};

app.post('/webhook', (req, res) => {
  try {
    const intent = req.body.queryResult.intent.displayName;
    const handler = handlers[intent];
    if (!handler) return res.json({ fulfillmentText: req.body.queryResult.fulfillmentText || '' });
    res.json(handler(req.body));
  } catch (err) {
    console.error(err);
    res.json({ fulfillmentText: '解籤師暫時忙不過來，請稍後再試一次 🙏' });
  }
});

app.get('/', (req, res) => res.send('籤到了沒 webhook is running'));

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Webhook listening on port ${port}`));
}

module.exports = { app, handlers, throwJiao, lotNoFromText, parseChineseNumber };

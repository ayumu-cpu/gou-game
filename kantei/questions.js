/* 質問データと推理エンジン（DOM に依存しない。node からもテストできる） */
(function (root) {
  'use strict';

  var RESULT_NAME = 'あべごうき';
  var TOTAL = 16; // 1回の鑑定で出す質問数

  var ANSWER_LABEL = {
    yes: 'はい', no: 'いいえ', idk: 'わからない', prob: 'たぶん そう', probnot: 'たぶん ちがう'
  };

  // tag: 次の質問えらびに使う（はい系なら同じ tag を深掘りして「絞り込んでいる」ように見せる）
  // react: その質問だけの特別なひとこと
  var QUESTIONS = [
    { id: 'real',    tag: 'base',   text: 'それは実在する人物ですか？',
      react: { yes: '実在…と。ふむ、範囲は地球に絞られた。', no: '架空、とな。…だが、架空にしては生活感がある。' } },
    { id: 'japan',   tag: 'base',   text: '日本に関係がありますか？',
      react: { yes: '日本。わしの勘が、ある県の方角を指しておる。', no: 'ほう。それにしては、ひらがなの気配が濃い。' } },
    { id: 'famous',  tag: 'base',   text: '有名ですか？',
      react: { yes: '有名人、か。…半径500mでは、たしかに。', no: '無名。いや、知る人ぞ知る、だな。' } },
    { id: 'male',    tag: 'base',   text: 'その人物は男性ですか？',
      react: { no: 'なるほど。…その答え、想定内だ。どちらでも想定内だ。' } },
    { id: 'bike',    tag: 'bike',   text: '自転車を黒く塗ったことがありますか？',
      react: { yes: '……！　（メモをとる手が震えている）', no: 'ふむ。「まだ」塗っていない、と。' , idk: '覚えていない、か。ペンキは記憶も塗りつぶす。' } },
    { id: 'paint',   tag: 'bike',   text: 'ペンキの匂いをかぐと、少し落ち着きますか？',
      react: { yes: 'やはり。点と点が、黒い線でつながってきた。' } },
    { id: 'return',  tag: 'bike',   text: '借りたものを返すとき、深めにおじぎしますか？',
      react: { yes: '礼儀正しい。…深い。おじぎも、謎も。' } },
    { id: 'band',    tag: 'music',  text: '吹奏楽部でしたか？',
      react: { yes: 'ブラスの響きが聞こえる…！　ドンピシャの予感。', no: '帰宅部…いや、心は吹奏楽部だったはずだ。' } },
    { id: 'drum',    tag: 'music',  text: '打楽器を担当していましたか？',
      react: { yes: 'スティックを持つ手。見えたぞ、手首のスナップが。' } },
    { id: 'tempo',   tag: 'music',  text: 'メトロノームなしで、だいたいテンポ120がとれますか？',
      react: { yes: '体内メトロノーム。これは決定的な手がかりだ。', no: 'ふむ。では119か121で生きているのだな。' } },
    { id: 'slip',    tag: 'slip',   text: '人の隙間をすり抜けるのが得意ですか？',
      react: { yes: '……来た。今のは、大きい。', no: 'すり抜けないのではない。すり抜けを悟られないのだ。' } },
    { id: 'crowd',   tag: 'slip',   text: '人混みに入ると、急に早歩きになりますか？',
      react: { yes: 'その歩幅、どこかで見た。駅の改札あたりで。' } },
    { id: 'gate',    tag: 'slip',   text: '改札でICカードをタッチするのが、一瞬だけ遅れがちですか？',
      react: { yes: 'ピンポーンの音が、わしの脳内でも鳴った。' } },
    { id: 'cat',     tag: 'life',   text: '猫に好かれやすいですか？',
      react: { yes: '猫は嘘をつかない。わしはつくが。', no: '猫に避けられる人物…いや、猫が照れているだけだ。' } },
    { id: 'conbini', tag: 'life',   text: '夜中にふらっとコンビニへ行きますか？',
      react: { yes: '深夜のコンビニ。目撃情報と一致する。（情報源：わし）' } },
    { id: 'umbrella',tag: 'life',   text: 'ビニール傘を、なくしがちですか？',
      react: { yes: '傘を失う者は、自由を得る。…メモしておこう。' } },
    { id: 'photo',   tag: 'life',   text: '集合写真では、なぜか端に立っていますか？',
      react: { yes: '端。だが物語の中心にいるタイプだ。' } },
    { id: 'ramen',   tag: 'life',   text: 'ラーメンは「かため」で頼みますか？',
      react: { yes: 'かため。意志もかたい。' , no: 'やわらかめ…ふむ、心がやさしいのだな。' } },
    { id: 'name5',   tag: 'name',   text: 'その人の名前をひらがなで書くと、ちょうど5文字ですか？',
      react: { yes: '5文字……！　（ヤマカンの指が5本、静かに折られた）', no: 'ふむ、では5文字の気分の日もある人物だ。' } },
    { id: 'nameA',   tag: 'name',   text: '名前が「あ」で始まりますか？',
      react: { yes: '「あ」。五十音の最初。つまり、すべての始まりだ。', no: '「あ」ではない…と思いこんでいるだけかもしれん。' } },
    { id: 'nameGo',  tag: 'name',   text: '名前に「ご」の音が入っていますか？',
      react: { yes: 'ご。ゴ。……もう、ほとんど言っているようなものだ。' } },
    { id: 'sorry',   tag: 'life',   text: 'あやまるとき、つい「すみませんでした！」と大きな声になりますか？',
      react: { yes: '声の大きな謝罪。誠実さの証。だいぶ見えてきた。' } },
    { id: 'black',   tag: 'bike',   text: '持ち物に、黒いものが多いですか？',
      react: { yes: '黒。黒。黒。わしの推理も、もはや真っ黒だ。' } },
    { id: 'final',   tag: 'final',  text: '最後の質問です。……その人のこと、ちょっと好きですか？',
      react: { yes: 'よろしい。答えは出た。', no: 'ツンデレ、と。答えは出た。', idk: '迷い。それもまた、答えだ。' } }
  ];

  var BY_ID = {};
  QUESTIONS.forEach(function (q) { BY_ID[q.id] = q; });

  // 回答の種類ごとのひとこと（特別なひとことがない質問で使う）
  var COMMENTS = {
    yes: ['なるほど、なるほど。', 'うむ。読めてきた。', 'その答えを待っていた。', 'メモメモ…（「ゴ」と書いて消した）'],
    no: ['ほう、否定するか。否定するほど怪しい。', 'いいえ、か。…それも想定のうちだ。', 'ふむ。逆に、確信が深まった。', 'なぜだろう。いいえを聞くたび、ある名前が浮かぶ。'],
    idk: ['わからない…正直でよろしい。わしにはわかっておるが。', '曖昧さ。それこそが手がかりだ。', 'わからない、と。では、わしが決めよう。'],
    prob: ['たぶん、か。わしの「たぶん」と一致した。', '控えめな肯定。好ましい。', 'うむ、ほぼ「はい」だな。わしの中では「はい」だ。'],
    probnot: ['たぶんちがう…つまり、ちがわない可能性がある。', '控えめな否定。つまり、肯定だ。', 'ふむ。迷いの中に、答えがある。']
  };

  var THINKING_LINES = [
    '全国の人物データベース（ノート1冊）を照合しています',
    '探偵の勘を、念のため2回くらい働かせています',
    '虫めがねのくもりを拭いています',
    '候補を1億2千万人から1人に絞っています（最初から1人です）',
    '回答の矛盾を、なかったことにしています'
  ];

  function pick(arr, rand) { return arr[Math.floor(rand() * arr.length) % arr.length]; }

  function isPositive(a) { return a === 'yes' || a === 'prob'; }

  // 鑑定1回ぶんの状態をつくる
  function createSession(rand) {
    rand = rand || Math.random;
    return { rand: rand, asked: [], answers: [], current: BY_ID.real, meter: 0, done: false };
  }

  // 次の質問を決める。最初の3問と最後の1問は固定、あいだは回答で「枝分かれ」して見える
  function chooseNext(s) {
    var n = s.asked.length; // すでに答えた数
    if (n >= TOTAL - 1) return BY_ID.final;
    var fixed = ['real', 'japan', 'famous'];
    if (n < fixed.length) return BY_ID[fixed[n]];

    var used = {};
    s.asked.forEach(function (q) { used[q.id] = true; });
    var pool = QUESTIONS.filter(function (q) { return !used[q.id] && q.tag !== 'final'; });

    var last = s.asked[n - 1];
    var lastAns = s.answers[n - 1];
    var sameTag = pool.filter(function (q) { return q.tag === last.tag; });
    var otherTag = pool.filter(function (q) { return q.tag !== last.tag; });
    // はい系 → 同じ話題を深掘り ／ それ以外 → 話題を変える
    var cand = isPositive(lastAns) && sameTag.length ? sameTag : (otherTag.length ? otherTag : pool);
    return pick(cand, s.rand);
  }

  // ゴウキ度は、どう答えても上がる（減ったように見せる回もあるが、最後は100%）
  function meterStep(s, a) {
    var gain = { yes: 9, prob: 8, no: 6, probnot: 7, idk: 5 }[a] || 5;
    var next = Math.min(97, s.meter + gain + Math.floor(s.rand() * 3));
    return next;
  }

  // 回答を受けとり、表示に必要なものを返す
  function answer(s, a) {
    if (s.done) throw new Error('session already finished');
    if (!ANSWER_LABEL[a]) throw new Error('unknown answer: ' + a);
    var q = s.current;
    s.asked.push(q);
    s.answers.push(a);
    s.meter = meterStep(s, a);

    var special = q.react && (q.react[a] || (isPositive(a) ? q.react.yes : null));
    var comment = special || pick(COMMENTS[a], s.rand);

    if (s.asked.length >= TOTAL) {
      s.done = true;
      s.meter = 100;
      s.current = null;
      return { done: true, comment: comment, result: result(s) };
    }
    s.current = chooseNext(s);
    return { done: false, comment: comment, next: s.current, meter: s.meter };
  }

  // 結果。どの経路でも名前は RESULT_NAME。説明だけが回答に合わせて変わる
  function result(s) {
    var lines = [];
    var templates = {
      yes: ['「{q}」に「はい」。これはもう、ゴウキの自己紹介である。', '「{q}」…はい。ゴウキ以外に、誰がいるというのか。',
            '「{q}」に「はい」。わしの手帳の「ゴウキ」のページと完全に一致。'],
      prob: ['「{q}」に「たぶん そう」。その「たぶん」に、ゴウキの奥ゆかしさが滲む。',
             '「{q}」に「たぶん そう」。ゴウキも同じ質問に、同じ顔で「たぶん」と言うはずだ。'],
      no: ['「{q}」に「いいえ」。ゴウキなら、きっとそう答える。', '「{q}」を否定。ゴウキは時に、自分自身すら否定する。',
           '「{q}」に「いいえ」。…そう、「いいえ」と言わせる力こそがゴウキなのだ。', '「{q}」に「いいえ」。否定が強いほど、ゴウキの影は濃くなる。'],
      probnot: ['「{q}」に「たぶん ちがう」。このはぐらかし方、ゴウキの手口と一致する。',
                '「{q}」に「たぶん ちがう」。ちがうと言い切れない。その優しさ、ゴウキ由来である。'],
      idk: ['「{q}」に「わからない」。ゴウキ本人も、たぶんわかっていない。', '「{q}」に「わからない」。謎が残る。謎といえば、ゴウキである。']
    };
    var usedTpl = {};
    function pickTpl(a) {
      var list = templates[a].filter(function (t) { return !usedTpl[t]; });
      if (!list.length) list = templates[a];
      var t = pick(list, s.rand);
      usedTpl[t] = true;
      return t;
    }
    // 質問を3つ選んで、こじつける
    var idx = [];
    var order = s.asked.map(function (_, i) { return i; }).filter(function (i) { return s.asked[i].tag !== 'final'; });
    while (idx.length < 3 && order.length) {
      var k = Math.floor(s.rand() * order.length) % order.length;
      idx.push(order.splice(k, 1)[0]);
    }
    idx.sort(function (x, y) { return x - y; });
    idx.forEach(function (i) {
      var q = s.asked[i];
      var a = s.answers[i];
      lines.push(pickTpl(a).replace('{q}', q.text.replace(/？$/, '')));
    });

    var counts = { yes: 0, no: 0, idk: 0, prob: 0, probnot: 0 };
    s.answers.forEach(function (a) { counts[a]++; });
    var contradiction = Math.min(99, Math.round(((counts.no + counts.probnot + counts.idk) / s.answers.length) * 100));
    lines.push(contradiction === 0
      ? '回答の矛盾率は 0%。この一貫性、ゴウキ以外には出せない。'
      : '回答の矛盾率は ' + contradiction + '%。しかし矛盾こそ、ゴウキという人間の深みである。');

    var verdict;
    if (counts.yes === s.answers.length) verdict = 'すべて「はい」。もはや鑑定するまでもなかった。';
    else if (counts.no === s.answers.length) verdict = 'すべて「いいえ」。ここまで否定される人物は、ゴウキしかいない。';
    else if (counts.idk === s.answers.length) verdict = 'すべて「わからない」。わからないものは、だいたいゴウキである。';
    else verdict = '以上の推理により、結論はひとつ。最初からひとつ。';

    return { name: RESULT_NAME, reasons: lines, verdict: verdict };
  }

  var api = {
    RESULT_NAME: RESULT_NAME, TOTAL: TOTAL, QUESTIONS: QUESTIONS, ANSWER_LABEL: ANSWER_LABEL,
    THINKING_LINES: THINKING_LINES, createSession: createSession, answer: answer, pick: pick
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Kantei = api;
})(typeof window !== 'undefined' ? window : globalThis);

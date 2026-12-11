/* 画面の切り替えと操作 */
(function () {
  'use strict';
  var K = window.Kantei;
  var $ = function (id) { return document.getElementById(id); };

  var screens = ['start', 'question', 'thinking', 'result'];
  var detective = $('detective');
  var comment = $('comment');
  var session = null;
  var busy = false;
  var wrongCount = 0;

  function show(name) {
    screens.forEach(function (s) { $('screen-' + s).classList.toggle('hidden', s !== name); });
  }

  function mood(m) {
    detective.dataset.mood = m;
    detective.classList.remove('bounce');
    void detective.offsetWidth; // アニメーションをやり直す
    detective.classList.add('bounce');
  }

  function say(text) {
    comment.textContent = text;
    var b = $('bubble');
    b.classList.remove('pop');
    void b.offsetWidth;
    b.classList.add('pop');
  }

  function renderQuestion() {
    var n = session.asked.length + 1;
    $('q-count').textContent = '質問 ' + n + ' / ' + K.TOTAL;
    $('question').textContent = session.current.text;
    var pct = Math.round((session.asked.length / K.TOTAL) * 100);
    $('progress-bar').style.width = pct + '%';
    $('progress').setAttribute('aria-valuenow', String(pct));
    $('meter-value').textContent = session.meter;
  }

  function start() {
    session = K.createSession();
    wrongCount = 0;
    $('btn-wrong').textContent = 'ちがう！';
    show('question');
    renderQuestion();
    mood('think');
    say('では、はじめよう。…正直に答えたまえ。どう答えても構わんがね。');
  }

  var MOOD_BY_ANSWER = { yes: 'smug', prob: 'smug', no: 'shock', probnot: 'think', idk: 'think' };

  function onAnswer(a) {
    if (busy || !session || session.done) return;
    var res = K.answer(session, a);
    say(res.comment);
    mood(MOOD_BY_ANSWER[a]);
    if (res.done) {
      busy = true;
      $('progress-bar').style.width = '100%';
      $('meter-value').textContent = '100';
      setTimeout(function () { thinking(res.result); }, 700);
      return;
    }
    renderQuestion();
    // 連打で読み飛ばさないよう、少しだけ間をあける
    busy = true;
    setTimeout(function () { busy = false; }, 250);
  }

  function thinking(result) {
    show('thinking');
    mood('think');
    say('……。（虫めがねを、あなたの心に当てている）');
    var lines = K.THINKING_LINES.slice();
    var i = 0;
    $('thinking-sub').textContent = lines[0];
    var timer = setInterval(function () {
      i++;
      if (i < 3) { $('thinking-sub').textContent = K.pick(lines, Math.random); return; }
      clearInterval(timer);
      showResult(result);
    }, 900);
  }

  function showResult(r) {
    $('result-name').textContent = r.name;
    var ul = $('reasons');
    ul.innerHTML = '';
    r.reasons.forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    });
    $('verdict').textContent = r.verdict;
    show('result');
    mood('smug');
    say('わかったぞ。……あべごうき、だな？');
    busy = false;
  }

  var WRONG_LINES = [
    'いいや、あべごうきだ。',
    'ちがわない。あべごうきだ。わしの勘がそう言っている。',
    '再鑑定の結果……あべごうきだ。',
    '何度押しても、あべごうきだ。ボタンも、たぶんそう言っている。',
    '……あなたが、あべごうきなのでは？'
  ];

  function onWrong() {
    var line = WRONG_LINES[Math.min(wrongCount, WRONG_LINES.length - 1)];
    wrongCount++;
    say(line);
    mood(wrongCount % 2 ? 'smug' : 'shock');
    var name = $('result-name');
    name.classList.remove('shake');
    void name.offsetWidth;
    name.classList.add('shake');
    if (wrongCount >= 3) $('btn-wrong').textContent = 'それでも ちがう！';
  }

  $('btn-start').addEventListener('click', start);
  $('btn-retry').addEventListener('click', start);
  $('btn-wrong').addEventListener('click', onWrong);
  $('answers').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-a]');
    if (btn) onAnswer(btn.dataset.a);
  });
  // キーボード：1〜5 で回答
  document.addEventListener('keydown', function (e) {
    if ($('screen-question').classList.contains('hidden')) return;
    var map = { '1': 'yes', '2': 'no', '3': 'idk', '4': 'prob', '5': 'probnot' };
    if (map[e.key]) onAnswer(map[e.key]);
  });
})();

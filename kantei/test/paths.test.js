// どの回答経路でも結果が「あべごうき」になることを確かめる
const K = require('../questions.js');
const A = ['yes', 'no', 'idk', 'prob', 'probnot'];
function rng(seed) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
let runs = 0, fail = 0;
function run(chooser, rand) {
  const s = K.createSession(rand);
  const ids = new Set();
  let r, i = 0;
  do {
    if (ids.has(s.current.id)) throw new Error('duplicate question ' + s.current.id);
    ids.add(s.current.id);
    r = K.answer(s, chooser(i++));
  } while (!r.done);
  runs++;
  if (i !== K.TOTAL || r.result.name !== 'あべごうき' || r.result.reasons.length < 2 || new Set(r.result.reasons).size !== r.result.reasons.length) { fail++; console.log('FAIL', i, r.result); }
}
for (const a of A) for (let seed = 1; seed <= 200; seed++) run(() => a, rng(seed));   // 全部同じ答え
for (let seed = 1; seed <= 20000; seed++) { const r = rng(seed * 7); run(() => A[Math.floor(r() * 5)], rng(seed)); } // ランダム
console.log(`questions in pool: ${K.QUESTIONS.length}, runs: ${runs}, failures: ${fail}`);
process.exit(fail ? 1 : 0);

'use strict';
// Run node --test drop-frame.test.cjs with drop-frame.html next to this file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, 'drop-frame.html'), 'utf8');
const source = html.match(/<script id="drop-frame-core">([\s\S]*?)<\/script>/)[1];
const df = vm.runInNewContext(source + '\nDropFrame');
const throws = (fn, message) => assert.throws(fn, new RegExp(message));
for (const [rate,nominal,drop] of [['29',30,2],['59',60,4]]) {
  const pad = n => String(n).padStart(2,'0');
  test(`${rate}: externally check every minute transition and its neighborhood`, () => {
    let count = 0;
    for (let minute = 0; minute < 1440; minute++) {
      const h = pad(Math.floor(minute/60)), m = pad(minute%60);
      const first = minute%10 === 0 ? 0 : drop;
      for (const [sec,ff,index] of [[0,first,count],[0,nominal-1,count+nominal-1-first],[1,0,count+nominal-first],[59,nominal-1,count+nominal*60-first-1]]) {
        const tc = `${h}:${m}:${pad(sec)};${pad(ff)}`;
        assert.equal(df.toFrame(rate,tc),index,tc);
        assert.equal(df.toTimecode(rate,index),tc,String(index));
      }
      if (first) for(let f=0;f<first;f++) throws(()=>df.toFrame(rate,`${h}:${m}:00;${pad(f)}`),'skipped');
      count += 60*nominal-first;
    }
    assert.equal(count-1,df.lastIndex(rate));
    throws(()=>df.toTimecode(rate,count),'whole frame');
  });
  test(`${rate}: validates malformed, reversed and out-of-day inputs`, () => {
    for (const tc of ['24:00:00;00','00:01:60;01','00:00:00:00',`00:00:00;${nominal}`]) throws(()=>df.toFrame(rate,tc),'Hours|Use');
    throws(()=>df.range(rate,'frames',99,12),'OUT must');
    for (const x of [-1,1.5,Infinity,NaN,'']) throws(()=>df.toTimecode(rate,x),'whole frame');
    assert.equal(df.range(rate,'frames',541,541).seconds,0);
  });
}
test('broadcast vectors and OUT-exclusive duration across dropped labels', () => {
  assert.equal(df.toTimecode('29',17982),'00:10:00;00');
  assert.equal(df.toTimecode('29',107892),'01:00:00;00');
  assert.equal(df.toTimecode('59',35964),'00:10:00;00');
  assert.equal(df.toTimecode('59',215784),'01:00:00;00');
  let x = df.range('29','tc','00:00:59;28','00:01:00;04');
  assert.equal(x.frames,4); assert.equal(x.seconds.toFixed(6),'0.133467');
  x = df.range('59','tc','00:00:59;58','00:01:00;06');
  assert.equal(x.frames,4); assert.equal(x.seconds.toFixed(6),'0.066733');
  throws(()=>df.range('24','frames',0,20),'Select');
});

for (const [rate, lastLabel, dayFrames, duration] of [
  ['29', '23:59:59;29', 2589408, '0.033367'],
  ['59', '23:59:59;59', 5178816, '0.016683'],
]) {
  test(`${rate}: exclusive OUT at end of day includes the final frame`, () => {
    const tc = df.range(rate, 'tc', lastLabel, '24:00:00;00');
    const idx = df.range(rate, 'frames', dayFrames - 1, dayFrames);
    assert.deepEqual(tc, idx);
    assert.equal(tc.finish, dayFrames);
    assert.equal(tc.endLabel, '24:00:00;00');
    assert.equal(tc.frames, 1);
    assert.equal(tc.seconds.toFixed(6), duration);
    assert.equal(df.range(rate, 'tc', '00:00:00;00', '24:00:00;00').frames, dayFrames);
  });
  test(`${rate}: end-of-day boundary is valid for OUT only`, () => {
    throws(() => df.range(rate, 'tc', '24:00:00;00', '24:00:00;00'), 'IN:');
    throws(() => df.range(rate, 'frames', dayFrames, dayFrames), 'IN:');
    throws(() => df.range(rate, 'tc', lastLabel, '24:00:00;01'), 'OUT:');
    throws(() => df.range(rate, 'frames', dayFrames - 1, dayFrames + 1), 'OUT:');
    throws(() => df.range(rate, 'tc', lastLabel, '00:00:00;00'), 'across midnight');
    throws(() => df.toFrame(rate, '24:00:00;00'), 'Hours');
    throws(() => df.toTimecode(rate, dayFrames), 'whole frame');
  });
}

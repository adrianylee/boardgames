import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('theme and mute buttons restore preferences and persist toggles without audio support',()=>{
 const saved=new Map([['decrypto-theme','light'],['decrypto-muted','true']]);
 const buttons={};
 for(const key of ['#sound-toggle','#theme-toggle'])buttons[key]={attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this[k]=fn}};
 const document={documentElement:{dataset:{}},querySelector:k=>buttons[k],addEventListener(){}};
 const context=vm.createContext({document,window:{},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}});
 vm.runInContext(readFileSync(new URL('../public/preferences.js',import.meta.url),'utf8'),context);
 assert.equal(document.documentElement.dataset.theme,'light');
 assert.equal(buttons['#sound-toggle'].attrs['aria-pressed'],'true');
 buttons['#theme-toggle'].click();buttons['#sound-toggle'].click();
 assert.equal(saved.get('decrypto-theme'),'dark');assert.equal(saved.get('decrypto-muted'),'false');
 assert.doesNotThrow(()=>context.window.decryptoCue('alert'));
});

test("the recorded clock plays for the final five seconds and mute cancels it", async () => {
  const buttons = {};
  for (const key of ["#sound-toggle", "#theme-toggle"]) {
    buttons[key] = { setAttribute() {}, addEventListener(type, fn) { this[type] = fn; } };
  }
  const handlers = {}, gains = [], sources = [], requests = [];
  const clockBuffer = { duration: 32 };
  const param = () => ({
    setValueAtTime(value) { this.value = value; },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  class AudioContext {
    state = "running";
    currentTime = 10;
    destination = {};
    createGain() {
      const gain = {
        gain: param(),
        connect() {},
        disconnect() { this.disconnected = true; },
      };
      gains.push(gain);
      return gain;
    }
    async decodeAudioData() { return clockBuffer; }
    createBufferSource() {
      const source = {
        connect() {},
        start(...args) { this.playback = args; },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
      };
      sources.push(source);
      return source;
    }
  }
  const window = { AudioContext };
  let now = 1000;
  const document = {
    hidden: true,
    documentElement: { dataset: {} },
    querySelector: (key) => buttons[key],
    addEventListener(type, fn) { handlers[type] = fn; },
  };
  const context = vm.createContext({
    window, document, performance: { now: () => now },
    async fetch(path) {
      requests.push(path);
      return { ok: true, async arrayBuffer() { return new ArrayBuffer(0); } };
    },
  });
  vm.runInContext(readFileSync(new URL("../public/preferences.js", import.meta.url), "utf8"), context);
  window.decryptoTimer(35000, 36000);
  assert.deepEqual(sources, []);
  handlers.pointerdown();
  await vm.runInContext("clockLoad", context);
  assert.deepEqual(requests, ["/ticking-clock.mp3"]);
  assert.deepEqual(sources[0].playback, [40, 0, 5]);
  assert.equal(sources[0].buffer, clockBuffer);
  assert.equal(sources[0].loop, false);
  now += 1000;
  window.decryptoTimer(34000, 36000);
  assert.equal(sources.length, 1);
  buttons["#sound-toggle"].click();
  assert.equal(gains[0].gain.value, 0);
  assert.equal(sources[0].stopped, true);
  assert.equal(sources[0].disconnected, true);
  window.decryptoTimer(3500, 36000);
  assert.equal(sources.length, 1);
  buttons["#sound-toggle"].click();
  assert.equal(gains[0].gain.value, 1);
  assert.deepEqual(sources[1].playback, [10, 1.5, 3.5]);
  assert.equal(requests.length, 1);
  window.decryptoTimer(0);
  assert.equal(sources[1].stopped, true);
  assert.equal(sources[1].disconnected, true);
});

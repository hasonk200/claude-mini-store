import './_tz.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroHTML } from '../js/views/hero.js';
import { readFileSync } from 'node:fs';

const params={headline:'一個標題', eyebrow:'ONTIME', line:'只供測試'};
const make=(state,hour=12,opts={})=>heroHTML({...params,now:new Date(2026,11,19,hour).getTime(),state,...opts});
const fragment=(a,cls)=>a.indexOf('class="'+cls+'"')!==-1;

test('通勤插畫：原有九個狀態和寬窄構圖沿用相同可操作標題，交通方向相反',()=>{
  for(const compact of [false,true]){
    for(const state of ['free','out','ride','arrive','work','break','off','ride2','sleep']){
      const svg=make(state,12,{compact});
      assert.ok(svg.includes('data-state="'+state+'"'));
      assert.ok(svg.includes('viewBox="0 0 '+(compact?640:1200)+' 300"'));
      assert.ok(svg.includes('aria-expanded="true"'));
      assert.ok(svg.includes('aria-label="'+params.headline+'"'));
      assert.ok(svg.includes(params.line));
      assert.equal(fragment(svg,'stop'),!['ride','ride2'].includes(state));
      assert.equal(fragment(svg,'pan pan-near is-back'),state==='ride2');
      assert.equal(fragment(svg,'belt-boxes'),state==='work');
      assert.equal(fragment(svg,'cup'),state==='break');
    }
  }
});

test('通勤插畫：四種天色、睡房及收起視圖，均沒有外部資源或資料依賴',()=>{
  for(const [hr,sky] of [[6,'dawn'],[12,'day'],[18,'dusk'],[23,'night']]){
    const f=make('free',hr), sleep=make('sleep',hr);
    assert.ok(f.includes('data-sky="'+sky+'"'));
    assert.equal(fragment(f,'win-person'),sky==='night');
    assert.equal(fragment(f,'pp is-idle'),sky!=='night');
    assert.equal(fragment(sleep,'zz'),true);
    assert.equal(fragment(sleep,'pp is-idle'),false);
    assert.ok(!f.match(/https?:|<image\b/));
    assert.ok(!make('free',hr,{collapsed:true}).includes('<svg'));
  }
  const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  assert.ok(sw.includes("'./js/views/commute-art.js'"),'new illustration module is cached for offline relaunch');
});


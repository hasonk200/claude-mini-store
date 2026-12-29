/* Readable, append-only agent view; all data decisions live in window.quota.
 * No localStorage writes, cloud calls, manual-mode handlers, or new-round controls here. */
(function () {
  'use strict';
  const tag = (name, cls, text) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  };
  const identify = (node, id) => {
    node.id = id;
    node.dataset.testid = id;
    return node;
  };
  const ref = (kind, id) => 'agent-' + kind + (id == null ? '' : '-' + encodeURIComponent(id));
  const button = (id, label, cls = '') => {
    const el = identify(tag('button', 'qa-button ' + cls, label), id);
    el.type = 'button';
    return el;
  };
  const option = (value, label) => Object.assign(tag('option', '', label), {value});
  const select = (id, options, label) => {
    const el = identify(tag('select', 'qa-select'), id);
    el.setAttribute('aria-label', label);
    for (const [value, text] of options) el.append(option(value, text));
    return el;
  };
  function field(id, name, control) {
    const block = tag('div', 'qa-field');
    const label = tag('label', '', name);
    label.htmlFor = id;
    block.append(label, control);
    return block;
  }
  const bound = (id, type, label) => {
    const el = identify(tag('input'), id);
    el.type = type;
    el.setAttribute('aria-label', label);
    el.autocomplete = 'off';
    return el;
  };
  const region = (id, cls, text) => identify(tag('p', cls, text), id);
  const getMessage = e => String(e?.message || e || '未能讀取結果').slice(0, 350);
  const percentage = n => (n === null || n === undefined) ? '不適用' : String(n) + '%';
  const syncText = {local:'已存本機', pending:'本機已存・等候同步', synced:'已同步', conflict:'同步有衝突・請持有人核對'};
  function asDate(value) {
    return value == null ? '—' : String(value);
  }
  function localClock(value) {
    if (value == null) return '—';
    const instant = new Date(value);
    return Number.isNaN(instant.valueOf()) ? '—' : instant.toLocaleString('zh-HK', {
      month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
    }) + ' ' + (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  }
  // Read-only presentation shared by both quota modes. No new storage or write API.
  const TORONTO='America/Toronto';
  function torontoTime(value, withSeconds = true) {
    if (!value || !Number.isFinite(Date.parse(value))) return '未有紀錄';
    const opts = {
      timeZone:TORONTO, year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', hourCycle:'h23',
      timeZoneName:'short'
    };
    if (withSeconds) opts.second = '2-digit';
    const parts = new Intl.DateTimeFormat('en-CA', opts).formatToParts(new Date(value));
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+(withSeconds?':'+p.second:'')+' '+p.timeZoneName;
  }
  function torontoShortClock(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone:TORONTO, month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', hourCycle:'h23',
      timeZoneName:'short'
    }).formatToParts(new Date(value));
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return p.month+'/'+p.day+' '+p.hour+':'+p.minute+' '+p.timeZoneName;
  }
  function latestObservation(receipts) {
    const stamps=(receipts||[]).map(r=>r?.observedAt).filter(v=>v&&Number.isFinite(Date.parse(v)));
    return stamps.reduce((last,v)=>!last||Date.parse(v)>Date.parse(last)?v:last,null);
  }
  function roundSummary(prefix) {
    const panel=tag('section','qa-round-card');
    panel.setAttribute('aria-label','本輪狀態及時間');
    const header=tag('div','qa-round-header');
    const left=tag('div','qa-round-left');
    const meta=tag('div','qa-round-meta');
    const phase=identify(tag('span','qa-round-phase','讀取中'),'qa-'+prefix+'-phase');
    const short=identify(tag('span','qa-round-short-tag','—'),'qa-'+prefix+'-short');
    meta.append(phase,short);
    const headline=identify(tag('h2','qa-round-headline','未開輪'),'qa-'+prefix+'-headline');
    left.append(meta,headline);
    const progressBox=tag('div','qa-round-progress-box');
    const count=identify(tag('b','qa-round-count','—'),prefix==='agent'?'agent-progress':'owner-progress');
    const progress=identify(tag('progress','qa-progress'),prefix==='agent'?'agent-progress-bar':'owner-progress-bar');
    progress.setAttribute('aria-label','今輪完成進度');progress.max=1;progress.value=0;
    progressBox.append(tag('span','qa-round-caption','今輪進度'),count,progress);
    header.append(left,progressBox);
    const times=tag('div','qa-round-times');
    const field=(label,id)=>{
      const box=tag('div','qa-round-time');
      const value=identify(tag('time','','—'),id);
      box.append(tag('span','qa-round-caption',label),value);
      return {box,value};
    };
    const opened=field('本輪開啟時間','qa-'+prefix+'-opened');
    const latest=field('最新已記錄讀數','qa-'+prefix+'-latest');
    times.append(opened.box,latest.box);
    const idLine=tag('div','qa-round-id-line');
    const id=identify(tag('code','qa-round-id','未有進行中嘅輪次'),prefix==='agent'?'agent-run-id':'owner-run-id');
    const copy=button(prefix+'-copy-run-id','複製 ID');
    copy.classList.add('qa-copy');copy.disabled=true;
    const copyStatus=tag('span','qa-copy-status','');copyStatus.setAttribute('role','status');
    idLine.append(tag('span','qa-round-caption','RUN ID'),id,copy,copyStatus);
    const note=tag('p','qa-round-note','時間以多倫多（America/Toronto）顯示；最新讀數指來源採集時間，唔係雲端同步時間。');
    panel.append(header,times,idLine,note);
    let current=null;
    copy.addEventListener('click',async()=>{
      if(!current)return;
      const value=current;
      try{await navigator.clipboard.writeText(value);copyStatus.textContent='已複製';}
      catch{
        const sel=window.getSelection();
        if(sel){const range=document.createRange();range.selectNodeContents(id);sel.removeAllRanges();sel.addRange(range);}
        copyStatus.textContent='請手動複製選取嘅 ID';
      }
    });
    function update(data,unavailable=false){
      const run=data?.runId||null,done=data?.completed??0,total=data?.total??0;
      const ended=Boolean(run&&(data?.complete||(total>0&&done===total)));
      const previous=current;current=run;
      if(previous!==current)copyStatus.textContent='';
      panel.dataset.phase=unavailable?'unknown':!run?'empty':ended?'complete':'pending';
      phase.textContent=unavailable?'未核實':!run?'未開輪':ended?'全部完成':'更新進行中';
      short.textContent=unavailable?'未核實':run?'#'+run.slice(-8).toUpperCase():'未有輪次';
      short.hidden=!run&&!unavailable;
      const openStamp=data?.createdAt;
      headline.textContent=unavailable?'未核實':!run?'未有進行中嘅輪次':(openStamp&&Number.isFinite(Date.parse(openStamp))?torontoTime(openStamp,false):'#'+run.slice(-8).toUpperCase());
      count.textContent=run?done+'/'+total:'—';
      progress.max=Math.max(1,total);progress.value=run?done:0;
      const showTime=(el,v)=>{el.textContent=run?torontoTime(v):'—';if(run&&v&&Number.isFinite(Date.parse(v)))el.dateTime=v;else el.removeAttribute('datetime');};
      showTime(opened.value,data?.createdAt);showTime(latest.value,latestObservation([...(data?.receipts||[]),data?.duetReceipt]));
      id.textContent=run|| (unavailable?'未核實':'未有進行中嘅輪次');
      copy.disabled=!run;return ended;
    }
    return {panel,update};
  }
  globalThis.QuotaRoundDisplay=Object.freeze({roundSummary,torontoTime,latestObservation});
  function weekLabel(record){
    const v=window.QuotaCore.weeklySchedule(record);
    return v?'星期'+'日一二三四五六'[v.weekDay]+(v.weekTime?' '+v.weekTime:''):'';
  }
  function describeReceipt(r, name) {
    return [
      'STATUS: SUCCESS','TRACKER: ' + name,
      ...(r.currency==='USD'?['DUET_USD: '+duetPair(r),'WEEKLY_USED_USD: '+(r.weeklyUsedUsd??'null'),'DAY_USED_USD: '+(r.dayUsedUsd??'null'),
        'DAY_RESET_AT: '+asDate(r.dayResetAt)]:['WEEKLY_USED: ' + percentage(r.weeklyUsed),'SHORT_USED: ' + percentage(r.shortUsed),
        'RESET_AT: ' + asDate(r.resetAt) + (r.resetAt ? '（'+localClock(r.resetAt)+'）' : '')]),
      ...(r.vendorFullResetAt?['VENDOR_FULL_RESET_AT: '+r.vendorFullResetAt,
        r.trackerId==='gpt-plus'?'WEEKLY_CYCLE: NEW_7_DAY_CYCLE':'WEEKLY_CYCLE: UNCHANGED']:[]),
      ...(weekLabel(r)?['WEEKLY_RESET: '+weekLabel(r)]:[]),
      'RECORD_ID: ' + (r.recordId || '—'),'OBSERVED_AT: ' + asDate(r.observedAt),
      'SYNC: ' + (syncText[r.syncState] || r.syncState || '未核實')
    ].join('\n');
  }
  const sources = [
    [/antigravity/i, '只讀 Gemini Models，唔好混入其他模型。', 'remaining'],
    [/chatgpt|gpt[ -]?plus/i, '核對每週、5 小時同重設時間。', 'remaining'],
    [/claude/i, '只讀「您的方案」，唔計 Duet 金額。', 'used'],
    [/gemini/i, '分清短期同每週兩個限制。', 'used'],
    [/muse/i, '免費方案已用；冇 5 小時額度。', 'used']
  ];
  function source(t) {
    return sources.find(([re]) => re.test(String(t.name) + ' ' + t.trackerId)) || [null,'照抄來源數值，核對已用或剩餘。','used'];
  }
  const scale = [['used','已用 %'],['remaining','剩餘 %']];
  const duetPair=v=>String(v.weeklyUsedUsd??'null')+'/'+String(v.dayUsedUsd??'null');
  const duetPct=(amount,cap)=>Number.isFinite(amount)&&Number.isFinite(cap)&&cap>0?amount/cap*100:null;
  const duetPctText=(amount,cap)=>{const n=duetPct(amount,cap);return n===null?'—':String(Number(n.toFixed(1)))+'%';};
  const duetUSD=(n)=>Number.isFinite(n)?'$'+n.toFixed(2):'—';
  const formatResult = ({trackerId, status, error, receipt, ...item}) => {
    const names = {submitted:'已記錄',replay:'DUPLICATE_SKIPPED（已有收據，冇新增）',conflict:'有衝突・冇覆蓋',invalid:'未提交',ready:'可提交'};
    const val = receipt || item;
    const units = [
      val.currency==='USD'&&['ready','submitted','replay'].includes(status)?'DUET_USD: '+duetPair(val):null,
      val.currency==='USD'&&val.weekLimitUsd!=null?'每週已用 '+duetPctText(val.weeklyUsedUsd,val.weekLimitUsd):null,
      val.currency==='USD'&&val.dayLimitUsd!=null?'24 小時已用 '+duetPctText(val.dayUsedUsd,val.dayLimitUsd):null,
      val.currency==='USD'&&val.dayResetAt?'24 小時重設 '+val.dayResetAt:null,
      weekLabel(val)?'每週重設 '+weekLabel(val):null,
      val.weeklyUsed != null ? '每週已用 ' + percentage(val.weeklyUsed) : null,
      val.shortUsed != null ? '短期已用 ' + percentage(val.shortUsed) : null,
      val.resetAt != null ? '重設 ' + val.resetAt : null,
      val.vendorFullResetAt && ['ready','submitted','replay'].includes(status) ? 'VENDOR_FULL_RESET_AT: '+val.vendorFullResetAt : null
    ].filter(Boolean).join('　');
    return [trackerId || '整批', (names[status] || status || '未核實'), error ? getMessage(error) : units].filter(Boolean).join(' · ');
  };
  const extractResults = result => Array.isArray(result?.results) ? result.results : [];
  const zeroResult = result => getMessage(result?.error || '未收到逐項結果，唔好當作成功；請先查收據。');
  function output(text, list, nature) {
    text.textContent = list;
    text.dataset.nature = nature || '';
  }
  function pctControl(t, kind, title) {
    const id = t.trackerId;
    const label = t.name + ' ' + title;
    const inp = bound(ref(kind,id),'number', label + ' 百分比');
    inp.min = '0'; inp.max = '100'; inp.step = 'any';
    inp.inputMode = 'decimal'; inp.placeholder = '0–100';
    const basis = select(ref(kind + '-basis',id), scale, label + ' 輸入單位');
    basis.value = source(t)[2];
    const group = tag('div','qa-field');
    const lbl = tag('label','',title);
    lbl.htmlFor = inp.id;
    const args = tag('div','qa-pair');
    args.append(inp,basis);
    group.append(lbl,args);
    return {group, inp, basis};
  }
  function card(t, index, runId, hooks) {
    const id = t.trackerId;
    const row = identify(tag('section','qa-row'),ref('row',id));
    row.setAttribute('aria-labelledby',ref('name',id));
    const info = tag('div','qa-item');
    const line = tag('div','qa-title-line');
    const ordinal = tag('span','qa-ordinal',String(index + 1).padStart(2,'0'));
    ordinal.setAttribute('aria-hidden','true');
    const title = identify(tag('h3','',t.name),ref('name',id));
    const status = identify(tag('span','qa-status','待記錄'),ref('state',id));
    const syncBadge = identify(tag('span','qa-sync-pill',''),ref('sync',id)); syncBadge.hidden = true;
    line.append(ordinal,title,status,syncBadge);
    const scheduleHint=identify(tag('p','qa-help'),ref('schedule',id));
    info.append(line,tag('p','qa-help',source(t)[1]),scheduleHint);
    const wh = pctControl(t,'weekly','每週');
    const sh = t.hasShort !== false ? pctControl(t,'short','短期') : null;
    const controls = tag('fieldset','qa-controls');
    const legend = tag('legend','qa-sr',t.name + ' 用量記錄'); controls.append(legend,wh.group);
    let clock = null, minutes = null, rmode = null;
    if (sh) {
      controls.append(sh.group);
      clock = bound(ref('reset-clock',id),'time',t.name + ' 重設鐘點');
      minutes = bound(ref('reset-minutes',id),'number',t.name + ' 距離重設分鐘數');
      minutes.min = '1'; minutes.max = '10080'; minutes.step = '1'; minutes.inputMode = 'numeric';
      minutes.placeholder = '分鐘'; minutes.hidden = true;
      rmode = select(ref('reset-mode',id),[['clock','鐘點'],['minutes','分鐘後']],t.name + ' 重設時間單位');
      const group = tag('div','qa-field'); const lbl = tag('label','','短期重設');
      lbl.htmlFor = clock.id;
      const args = tag('div','qa-pair qa-reset');
      args.append(clock, minutes, rmode); group.append(lbl,args); controls.append(group);
      rmode.addEventListener('change', () => {
        clock.hidden = rmode.value !== 'clock'; minutes.hidden = !clock.hidden;
        lbl.htmlFor = clock.hidden ? minutes.id : clock.id;
      });
    } else {
      controls.append(tag('span','qa-na','短期／重設：不適用'));
    }
    const weekAt=bound(ref('weekly-reset-at',id),'text',t.name+' 下次每週重設（選填）');
    weekAt.placeholder='2027-01-04T17:00:00-05:00';
    controls.append(field(ref('weekly-reset-at',id),'來源顯示嘅下次每週重設（含時區，選填）',weekAt));
    const put = button(ref('submit',id),'記錄','qa-primary');
    put.setAttribute('aria-label', '記錄 ' + t.name);
    controls.append(put);
    const tip = region(ref('row-result',id),'qa-fine','');
    tip.setAttribute('aria-live','polite');
    const receiptWrap=tag('div','qa-receipt-wrap');receiptWrap.hidden=true;
    const glance=tag('div','qa-receipt-glance');
    const metric=(label,kind)=>{
      const box=tag('div','qa-receipt-metric');
      const value=identify(tag('b','','—'),ref(kind,id));
      box.append(tag('span','qa-round-caption',label),value);return {box,value};
    };
    const weekMetric=metric('每週已用','summary-weekly');
    const shortMetric=metric('短期已用','summary-short');
    const resetMetric=metric('短期重設','summary-reset');
    const weekResetMetric=metric('每週重設','summary-weekly-reset');
    const observedMetric=metric('讀數時間（多倫多）','summary-observed');
    glance.append(weekMetric.box,shortMetric.box,resetMetric.box,weekResetMetric.box,observedMetric.box);
    const rawDetails=tag('details','qa-machine-details');
    const rawToggle=identify(tag('summary','qa-machine-label','完整機器收據'),ref('receipt-toggle',id));
    const rec = identify(tag('pre','qa-receipt'),ref('receipt',id)); rec.hidden = true;
    rawDetails.append(rawToggle,rec);
    receiptWrap.append(glance,rawDetails);
    row.append(info,controls,tip,receiptWrap);
    let stamp = null, serial = 0, timer, busy = false, done = false;
    const record = () => {
      const obj = {trackerId:id,observedAt:stamp || new Date().toISOString()};
      if(weekAt.value.trim())obj.weeklyResetAt=weekAt.value.trim();
      if (wh.inp.value !== '') obj.weekly = {value:Number(wh.inp.value),mode:wh.basis.value};
      if (sh && sh.inp.value !== '') obj.short = {value:Number(sh.inp.value),mode:sh.basis.value};
      if (!sh) obj.short = null;
      if (rmode?.value === 'clock' && clock.value) {
        obj.resetClock = clock.value;
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (zone) obj.timeZone = zone;
      }
      if (rmode?.value === 'minutes' && minutes.value !== '') obj.resetInMinutes = Number(minutes.value);
      return {version:1,runId,records:[obj]};
    };
    async function dry() {
      const n = ++serial;
      if (done || busy || !row.isConnected) return;
      try {
        const res = await hooks.quota.preview(record());
        if (n !== serial || done || busy || !row.isConnected) return;
        const r = extractResults(res)[0];
        output(tip, r ? '預覽：' + formatResult(r) : zeroResult(res), r?.status === 'invalid' ? 'error' : '');
      } catch(e) { if(n===serial && !done && !busy) output(tip,'預覽未成功：' + getMessage(e),'error'); }
    }
    function altered(ev) {
      if (!stamp && ev.target !== put) stamp = new Date().toISOString();
      clearTimeout(timer);
      serial++;
      timer = setTimeout(dry,170);
    }
    controls.addEventListener('input',altered);
    controls.addEventListener('change',altered);
    controls.addEventListener('keydown',ev => {
      if(ev.key !== 'Enter' || ev.target.tagName !== 'INPUT' || ev.isComposing) return;
      ev.preventDefault();
      const entries = Array.from(controls.querySelectorAll('input:not([hidden]),select,button')).filter(n=>!n.disabled);
      const next = entries[entries.indexOf(ev.target) + 1]; if(next) next.focus();
    });
    put.addEventListener('click', async () => {
      if (busy || done || !hooks.current(runId)) return;
      busy=true; controls.disabled=true; serial++; clearTimeout(timer);
      output(tip,'儲存中…');
      try {
        const res = await hooks.quota.submit(record());
        const r = extractResults(res)[0];
        output(tip,r ? formatResult(r) : zeroResult(res),r?.status==='invalid'||r?.status==='conflict'?'error':'');
      } catch(e) { output(tip,'未能確認：' + getMessage(e) + '。先查收據，唔好盲目重交。','error'); }
      finally { busy=false; await hooks.refresh(); controls.disabled=done; }
    });
    function update(r, complete, conflict,schedule) {
      scheduleHint.textContent=Number.isInteger(schedule?.day)?'每週重設：星期'+'日一二三四五六'[schedule.day]+' '+(schedule.time||''):'';
      weekResetMetric.value.textContent=r&&weekLabel(r)||'未提供';
      done = Boolean(r) || complete;
      controls.disabled = done || busy;
      if (r) {
        row.dataset.state = 'done'; status.textContent = conflict ? '已鎖定 · 有衝突' : '已記錄 · 已鎖定';
        if (!rec.textContent) {tip.textContent=''; clearTimeout(timer); serial++;}
        receiptWrap.hidden=false;rec.hidden=false;
        syncBadge.hidden=false;
        syncBadge.textContent=syncText[r.syncState] || r.syncState || '未核實';
        syncBadge.dataset.sync=r.syncState || 'unknown';
        weekMetric.value.textContent=percentage(r.weeklyUsed);
        shortMetric.value.textContent=percentage(r.shortUsed);
        resetMetric.value.textContent=t.hasShort === false ? '不適用' : torontoShortClock(r.resetAt);
        observedMetric.value.textContent=torontoTime(r.observedAt);
        rec.textContent=describeReceipt(r,t.name) + (conflict ? '\nCONFLICT: ' + conflict : '');
        // Leave the receipt and tracker identity visible; completed rows no longer need input focus.
        controls.hidden=true;
      } else {
        row.dataset.state = done ? 'locked' : 'pending';
        controls.hidden=false;receiptWrap.hidden=true;rec.hidden=true;rec.textContent='';
        syncBadge.hidden=true;syncBadge.textContent='';delete syncBadge.dataset.sync;
        status.textContent=done?'已鎖定':'待記錄';
      }
    }
    return {row,update};
  }
  function makeDetails(id, title, help) {
    const section = identify(tag('details','qa-details'),id);
    const head = identify(tag('summary','',title),id + '-toggle'); section.append(head);
    const content = tag('div','qa-inner'); if(help) content.append(tag('p','qa-help',help));
    section.append(content); return {section,head,content};
  }
  function makeBatch(hooks) {
    const {section,head,content} = makeDetails('agent-batch','批量輸入 JSON','貼上一次，先預覽再提交；選檔唔會自動寫入。');
    const ta = identify(tag('textarea','qa-textarea'),'agent-json-input');
    ta.spellcheck=false; ta.rows=4; ta.maxLength=262144;
    ta.placeholder='{"version":1,"runId":"…","records":[…]}';
    content.append(field(ta.id,'今輪記錄（JSON）',ta));
    const file=bound('agent-json-file','file','匯入 JSON 檔案');
    file.accept='.json,application/json';
    content.append(field(file.id,'或者揀 JSON 檔',file));
    const actions=tag('div','qa-actions');
    const preview=button('agent-json-preview','預覽（唔寫入）');
    const submit=button('agent-json-submit','提交今輪','qa-primary');
    actions.append(preview,submit); content.append(actions);
    const result=identify(tag('pre','qa-feedback'),'agent-json-result');
    result.setAttribute('role','status'); result.setAttribute('aria-live','polite'); content.append(result);
    let active=null, ended=false, duetPending=false,busy=false, sequence=0, reviewed=null;
    const change=()=>{sequence++;reviewed=null;result.textContent='';locks();};
    ta.addEventListener('input',change);
    file.addEventListener('change',async ()=>{
      const chosen=file.files[0]; if(!chosen) return;
      reviewed=null;const turn=++sequence;
      try{
        if(chosen.size>262144) throw new Error('檔案超過 256 KiB');
        const txt=await chosen.text(); if(sequence!==turn) return;
        ta.value=txt; output(result,'已載入，未寫入。可以先預覽。');
      }catch(e){if(sequence===turn) output(result,getMessage(e),'error');}
      finally{file.value='';locks();}
    });
    const locks=()=>{
      let optional=false;
      if(ended&&duetPending){try{const x=JSON.parse(ta.value);optional=x.runId===active&&x.records?.length===1&&x.records[0]?.trackerId==='claude-duet';}catch{}}
      preview.disabled=!active||busy;submit.disabled=!active||(ended&&!optional)||busy;ta.disabled=busy;file.disabled=busy;
    };
    async function run(write,event){
      if(!active||busy||(write&&ended&&!duetPending))return;
      const turn=++sequence;
      busy=true; locks();
      try{
        if(!ta.value.trim()) throw new Error('請先貼上 JSON 或揀檔。');
        const data=JSON.parse(ta.value);
        if(!data || data.runId!==active) throw new Error('runId 同目前一輪唔一致，冇提交。');
        if(ended&&(!duetPending||!Array.isArray(data.records)||data.records.length!==1||data.records[0]?.trackerId!=='claude-duet'))
          throw new Error('本輪五項已鎖定；只可補交獨立 Duet 金額');
        const containsEvent=Array.isArray(data.records)&&data.records.some(r=>r&&(r.trackerId==='claude-duet'||Object.hasOwn(r,'vendorFullReset')));
        const checked=reviewed&&reviewed.text===ta.value&&reviewed.run===active&&Date.now()-reviewed.at<600000;
        // A mismatched or stale preview never authorizes reset rows. Other valid
        // providers retain normal partial-success semantics.
        const res=write?await hooks.quota.submit(data,containsEvent&&checked?event:undefined):await hooks.quota.preview(data,event);
        if(sequence!==turn)return;
        const rs=extractResults(res);
        if(!write&&containsEvent)reviewed={text:ta.value,run:active,at:Date.now()};
        if(write)reviewed=null;
        output(result,rs.length ? [write?'提交結果（逐項）':'DRY RUN · 未寫入',...rs.map(formatResult)].join('\n') : zeroResult(res),
          rs.some(r=>r.status==='invalid'||r.status==='conflict') ? 'error':'');
      }catch(e){if(sequence===turn) output(result,getMessage(e),'error');}
      finally{busy=false;locks();await hooks.refresh();}
    }
    preview.addEventListener('click',e=>run(false,e));submit.addEventListener('click',e=>run(true,e));
    return {section,update(runId,complete,pending=false){
      if(active!==null && active!==runId){ta.value='';reviewed=null;sequence++;result.textContent='';}
      active=runId;ended=complete;duetPending=pending;locks();
    }};
  }
  function makeDuet(hooks){
    const {section,content,head}=makeDetails('agent-duet','Claude Duet · USD','金額獨立於 Claude 百分比；只記錄已核實的 USD 使用量。唔知道 24 小時重設日期可留空。');
    const block=tag('section','qa-duet-block');
    const modes=tag('p','qa-help');
    const mode=identify(tag('span','','DUET_RUN_OPTIONAL'),'agent-duet-run-mode');
    const state=identify(tag('span','','DUET_UNAVAILABLE'),'agent-duet-pending');
    modes.append(mode,document.createTextNode(' · '),state);
    const glance=tag('div','qa-duet-glance');glance.setAttribute('aria-label','Duet 百分比及美元使用量');
    const makeMetric=(kind,label)=>{
      const box=tag('div','qa-duet-metric');
      const number=identify(tag('b','qa-duet-percent','—'),'agent-duet-'+kind+'-percent');
      const money=identify(tag('small','qa-duet-money','— / — USD'),'agent-duet-'+kind+'-money');
      box.append(tag('span','qa-round-caption',label),number,money);glance.append(box);
      return {number,money};
    };
    const week=makeMetric('weekly','每週已用'),day=makeMetric('daily','24 小時已用');
    const subtitle=tag('p','qa-help','未有今輪 Duet 讀數');
    const display=(r,preview=false)=>{
      function show(m,amount,cap){
        m.number.textContent=duetPctText(amount,cap);
        m.money.textContent=duetUSD(amount)+' / '+duetUSD(cap)+' USD';
        m.number.classList.toggle('qa-duet-hot',duetPct(amount,cap)!==null&&duetPct(amount,cap)>=80);
      }
      show(week,r?.weeklyUsedUsd,r?.weekLimitUsd);show(day,r?.dayUsedUsd,r?.dayLimitUsd);
      subtitle.textContent=r?(preview?'預覽 · 未提交':'本輪已記錄'):'未有今輪 Duet 讀數';
    };
    const weekWhen=identify(tag('p','qa-help'),'agent-schedule-claude-duet');block.append(modes,weekWhen,glance,subtitle,section);block.hidden=true;
    const fields={};
    for(const [k,label] of [['weeklyUsedUsd','每週已用（USD）'],['dayUsedUsd','24 小時已用（USD）'],['weekLimitUsd','來源每週上限（USD，可留空）'],['dayLimitUsd','來源 24 小時上限（USD，可留空）'],['observedAt','採集時間（ISO，如 2026-12-25T12:30:00-05:00）'],['dayResetAt','24 小時重設時間（ISO，可留空）'],['weeklyResetAt','下次每週重設（完整日期時間，可留空）']]){
      const input=bound('duet-ai-'+k,k.endsWith('Usd')?'number':'text',label);if(k.endsWith('Usd')){input.min='0';input.max='1000000';input.step='0.01';input.inputMode='decimal';}
      fields[k]=input;content.append(field(input.id,label,input));
    }
    const actions=tag('div','qa-actions'),preview=button('duet-ai-preview','預覽 Duet'),submit=button('duet-ai-submit','確認記錄 Duet','qa-primary');
    actions.append(preview,submit);content.append(actions);
    const feedback=identify(tag('pre','qa-feedback'),'duet-ai-result');feedback.setAttribute('aria-live','polite');
    const receipt=identify(tag('pre','qa-receipt'),'agent-duet-receipt');receipt.hidden=true;
    const controls=tag('div');controls.append(...Array.from(content.children).slice(1));content.append(controls,feedback,receipt);
    let active=null,required=false,done=false,pending=false,busy=false,reviewed=null;
    const lock=()=>{for(const input of Object.values(fields))input.disabled=busy||!pending;preview.disabled=!pending||busy;submit.disabled=!pending||busy||!reviewed;};
    const clear=()=>{reviewed=null;feedback.textContent='';if(!done)display(null);lock();};
    for(const input of Object.values(fields))input.addEventListener('input',clear);
    function data(){
      const value=k=>fields[k].value.trim()===''?null:Number(fields[k].value);
      const obs=fields.observedAt.value.trim();
      return {version:1,runId:active,records:[{trackerId:'claude-duet',observedAt:obs,...(fields.weeklyResetAt.value.trim()?{weeklyResetAt:fields.weeklyResetAt.value.trim()}:{}),
        duet:{weeklyUsedUsd:value('weeklyUsedUsd'),dayUsedUsd:value('dayUsedUsd'),weekLimitUsd:value('weekLimitUsd'),dayLimitUsd:value('dayLimitUsd'),dayResetAt:fields.dayResetAt.value.trim()||null}}]};
    }
    preview.addEventListener('click',async e=>{
      if(!pending||busy)return;
      busy=true;reviewed=null;lock();
      try{const payload=data(),result=extractResults(await hooks.quota.preview(payload,e))[0];output(feedback,result?formatResult(result):'預覽未核實',result?.status==='invalid'?'error':'');if(result?.status==='ready'){reviewed=JSON.stringify(payload);display(result,true);}else if(!done)display(null);}
      catch(e){output(feedback,getMessage(e),'error');}
      finally{busy=false;lock();}
    });
    submit.addEventListener('click',async e=>{
      if(!pending||busy||!reviewed)return;
      const payload=data();if(JSON.stringify(payload)!==reviewed){clear();return;}
      busy=true;reviewed=null;lock();try{const result=extractResults(await hooks.quota.submit(payload,e))[0];output(feedback,result?formatResult(result):'未核實，先查收據',result?.status==='invalid'?'error':'');}
      catch(e){output(feedback,getMessage(e),'error');}
      finally{busy=false;lock();await hooks.refresh();}
    });
    return {section:block,update(run,need,r,can,stopped=false,schedule){
      weekWhen.textContent=!stopped&&Number.isInteger(schedule?.day)?'每週重設：星期'+'日一二三四五六'[schedule.day]+' '+(schedule.time||''):'';
      if(active!==run){active=run;section.open=false;for(const input of Object.values(fields))input.value='';clear();}
      required=need;done=Boolean(r);pending=Boolean(run&&can&&!done&&!stopped);block.dataset.state=stopped?'stopped':'active';
      if(stopped){reviewed=null;section.open=false;feedback.textContent='';}
      block.hidden=!run&&!stopped;mode.textContent=stopped?'DUET_RUN_STOPPED':required?'DUET_RUN_REQUIRED':'DUET_RUN_OPTIONAL';state.textContent=stopped?'DUET_DISABLED':done?'DUET_RECORDED':pending?'DUET_PENDING':'DUET_UNAVAILABLE';head.textContent='Claude Duet · USD · '+(stopped?'已停用':done?'已鎖定':required?'今輪必須記錄':'選擇性附加');
      receipt.hidden=!r;receipt.textContent=r?describeReceipt(r,'Claude Duet'):'';
      if(r)display(r);else if(!reviewed)display(null);
      controls.hidden=done||stopped;lock();
    }};
  }
  function makeHistory(quota) {
    const {section,content}=makeDetails('agent-history','查舊收據','輸入以前嘅 runId。呢度只讀，唔會改動今輪。');
    const txt=bound('agent-history-run','text','以前一輪嘅 runId');
    txt.maxLength=160;
    content.append(field(txt.id,'查詢 runId',txt));
    const btn=button('agent-history-query','查收據');content.append(btn);
    const out=identify(tag('pre','qa-feedback'),'agent-history-result');out.setAttribute('role','status');content.append(out);
    async function query(){
      if(btn.disabled)return;btn.disabled=true;
      try{
        const id=txt.value.trim();if(!id)throw new Error('請輸入 runId。');
        const data=await quota.getReceipt(id);
        if(!data?.runId || data.runId!==id)throw new Error('搵唔到呢輪收據。');
        const rows=[...(data.receipts||[])];if(data.duetReceipt&&!rows.some(r=>r.trackerId==='claude-duet'))rows.push(data.duetReceipt);
        output(out,[data.runId+' · '+(data.completed??rows.length)+'/'+data.total,...rows.map(r=>describeReceipt(r, data.trackers?.find(t=>t.trackerId===r.trackerId)?.name || r.trackerId))].join('\n\n'));
      }catch(e){output(out,getMessage(e),'error');}finally{btn.disabled=false;}
    }
    btn.addEventListener('click',query);txt.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();query();}});
    return section;
  }
  globalThis.mountQuotaAgent = function mountQuotaAgent() {
    const quota=globalThis.quota;
    if(!quota) throw new Error('Quota API 尚未準備好。');
    let root=document.getElementById('quota-agent-root');
    if(!root){root=tag('main');root.id='quota-agent-root';document.body.append(root);}
    if(root.dataset.mounted==='1') return;
    root.dataset.mounted='1';root.hidden=false;root.classList.add('qa-page');
    const head=tag('header','qa-head');
    const label=tag('div');
    label.append(tag('p','qa-kicker','QUOTA TRACKER  /  AGENT'),tag('h1','','AI 協作模式'),tag('p','qa-intro','只填待辦，睇到收據就停。'));
    const roundLink=identify(tag('a','btn ghost','前往開輪頁'),'agent-open-round-link');
    const ownerUrl=new URL(location.href);ownerUrl.searchParams.set('mode','owner');roundLink.href=ownerUrl.href;
    roundLink.setAttribute('aria-label','前往持有人開輪頁');
    head.append(label,roundLink);
    const round=roundSummary('agent');
    const notice=region('agent-notice','qa-notice','讀取今輪…');notice.setAttribute('role','status');
    const complete=identify(tag('pre','qa-finish'),'agent-completion');complete.hidden=true;complete.setAttribute('role','status');
    const policyMarker=identify(tag('span','qa-sr','QUOTA_SUBS_UNKNOWN'),'agent-subscriptions');policyMarker.setAttribute('role','status');
    const rows=identify(tag('div','qa-rows'),'agent-rows');rows.setAttribute('aria-label','追蹤項目');
    const hooks={quota,current:id=>id===activeRun,refresh:()=>refresh()};
    let activeRun=null, revision=0, trackersKey='', cards=new Map();
    const batch=makeBatch(hooks);const duet=makeDuet(hooks); const history=makeHistory(quota);
    const foot=tag('p','qa-foot','只記錄讀數，唔會改供應商帳戶。已確認嘅廠家歸零要先預覽；只有 GPT Plus 會由發生時間重新計七日。');
    root.replaceChildren(head,policyMarker,round.panel,notice,complete,rows,duet.section,batch.section,history,foot);
    async function refresh(){
      const seq=++revision;
      try {
        const data=await quota.getStatus();
        const run=data?.runId || null;
        const trackers=run ? (data.trackers || await quota.listTrackers()) : [];
        if(seq!==revision)return;
        policyMarker.textContent=data.settingsKnown?'QUOTA_SUBS_V1:'+(data.enabledIds||[]).join(','):'QUOTA_SUBS_UNKNOWN';
        const rlist=data?.receipts || [];
        const done=data?.completed??rlist.length;
        const total=data?.total??trackers.length;
        const ended=Boolean(run&&(data?.complete || (total>0 && done===total)));
        const stopped=data.stoppedTrackers||[];
        const key=JSON.stringify([run,trackers.map(t=>[t.trackerId,t.name,t.hasShort]),stopped]);
        activeRun=run;
        if(key!==trackersKey){
          rows.replaceChildren(); cards=new Map();
          trackers.filter(t=>t.trackerId!=='claude-duet').forEach((t,i)=>{const c=card(t,i,run,hooks);cards.set(t.trackerId,c);rows.append(c.row);});
          for(const t of stopped){
            const row=identify(tag('section','qa-row'),ref('row',t.trackerId));row.dataset.state='stopped';
            row.setAttribute('aria-disabled','true');
            row.append(tag('h3','',t.name),identify(tag('span','qa-help','已停用'),ref('stopped',t.trackerId)));
            rows.append(row);
          }
          trackersKey=key;
        }
        const map=new Map(rlist.map(r=>[r.trackerId,r]));
        for(const [id,c] of cards)c.update(map.get(id),ended,data?.conflicts?.[id],data.weeklySchedules?.[trackers.find(t=>t.trackerId===id)?.sourceId]);
        round.update(data);
        complete.hidden=!ended;
        if(ended){
          complete.textContent='TASK_COMPLETE\nSUCCESS: '+done+'/'+total+'\nDUPLICATES: 0\nSTOP_ALL_ACTIONS';
          const allSynced = rlist.every(r=>r.syncState==='synced');
          const conflicts = Object.keys(data?.conflicts || {}).length;
          output(notice,conflicts?'全部項目已有收據，但 '+conflicts+' 項曾出現跨裝置衝突；保留原收據，停止提交。':allSynced?'全部項目已儲存並同步，停止操作。':'全部項目已有本機收據，停止提交。雲端狀態見逐項收據。',conflicts?'error':'');
        }else{
          complete.textContent='';
          output(notice,run?'本輪已鎖定追蹤清單。只記待辦項目，每項一次。':'未開新一輪。請由持有人喺獨立開輪頁（?mode=owner）開啟，呢頁唔會自動開輪。');
        }
        if(data?.syncInfo) notice.textContent += ' 同步提醒：' + getMessage(data.syncInfo);
        duet.update(run,data.includeDuet,data.duetReceipt,data.duetPending,data.duetStopped,data.duetSchedule);
        batch.update(run,ended,data.duetPending);
      }catch(e){
        if(seq!==revision)return;
        policyMarker.textContent='QUOTA_SUBS_UNKNOWN';activeRun=null; cards.clear();trackersKey='';rows.replaceChildren();
        round.update(null,true);complete.hidden=true;batch.update(null,false);duet.update(null,false,null,false);
        output(notice,'暫時讀唔到收據：'+getMessage(e)+'。唔好重交。','error');
      }
    }
    window.addEventListener('quota:change',refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    return refresh();
  };
})();

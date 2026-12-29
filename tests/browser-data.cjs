const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const appUrl = process.env.APP_URL || 'http://localhost/NexaUMKM/src/html/index.html';
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const keys = ['ins', 'ldi', 'weq', 'ov', 'ops', 'ect'];
const profile = { user_id: 9001, umkm_name: 'TEST business <img src=x onerror=alert(1)>', email: 'browser@example.test', role: 'owner', lokasi: 'TEST city', sektor: 'TEST sector A', omzet: 0, is_active: true };
const rows = Array.from({ length: 205 }, (_, i) => {
  const score = i === 204 ? null : i === 0 ? 0 : i % 2 ? 5 : 3;
  return { submission_id: i + 1001, umkm_name: i === 0 ? profile.umkm_name : 'TEST business ' + i, lokasi: 'TEST city', sektor: i % 2 ? 'TEST sector A' : 'TEST sector B', omzet: 0, role: 'owner', submitted_at: '2026-11-01 10:00:00', score_on_5: score, score_composite: score === null ? null : score / 5, health_category: score === null ? null : score >= 4 ? 'SANGAT BAIK' : score >= 3 ? 'BAIK' : 'PERLU PERHATIAN', ...Object.fromEntries(keys.map(k => ['score_' + k, k === 'ect' ? null : score === null ? null : score / 5])) };
});
let mode = 'populated';
let notifications = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, user_id: 9001, submission_id: 1001, type: 'submission_submitted', title: 'TEST saved form ' + (i + 1), message: 'TEST-only event <img src=x onerror=alert(1)>', created_at: '2026-11-06T01:00:00.000000Z', read_at: null }));
const listCalls = [];
const registrationOwners = [
  { id: 9101, umkm_name: 'TEST linked business <img src=x onerror=alert(1)>', lokasi: 'TEST owner city' },
  { id: 9102, umkm_name: 'TEST business with a deliberately long name for narrow registration screens', lokasi: 'TEST second city' },
];
let ownersMode = 'populated', registrationMode = 'success', pauseRegistration = false, releaseRegistration;
const ownerCalls = [], registrationCalls = [], profileCalls = [];
let checks = 0;
function check(value, message) { assert(value, message); checks++; console.log('PASS ' + message); }
function stats(data) {
  const scores = data.map(r => r.score_on_5).filter(s => s !== null);
  const factor_averages = {};
  const factor_stddev = {};
  for (const key of keys) {
    const values = data.map(r => r['score_' + key]).filter(s => s !== null);
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    factor_averages['avg_' + key] = mean;
    factor_averages['avg_' + key + '_5'] = mean === null ? null : mean * 5;
    factor_stddev['stddev_' + key] = mean === null ? null : Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  }
  return { stats: { total_umkm: data.length, total_valid: data.length, sehat_count: scores.filter(s => s >= 3).length, best_score: scores.length ? Math.max(...scores) : null, worst_score: scores.length ? Math.min(...scores) : null, avg_score_pct: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length * 20 : null }, factor_averages, factor_stddev, category_counts: [...new Set(data.map(r => r.health_category))].map(category => ({ health_category: category, count: data.filter(r => r.health_category === category).length })) };
}
function api(request) {
  const url = new URL(request.url), action = url.searchParams.get('action');
  if (mode === 'error' && action !== 'me') return { status: 503, data: null, success: false, message: 'TEST database temporarily unavailable' };
  const data = mode === 'empty' ? [] : rows;
  if (action === 'umkm_owners') {
    ownerCalls.push(request.method);
    if (ownersMode === 'error') return { status: 503, success: false, message: 'TEST owner service unavailable', data: null };
    return { data: { rows: ownersMode === 'empty' ? [] : registrationOwners } };
  }
  if (action === 'register') {
    const body = JSON.parse(request.postData);
    registrationCalls.push({ method: request.method, body });
    const reply = () => {
      if (registrationMode === 'error') return { status: 422, success: false, message: 'TEST registration rejected', data: null };
      const owner = registrationOwners.find(row => row.id === body.owner_id);
      Object.assign(profile, { user_id: body.role === 'employee' ? 9201 : 9202, email: body.email, role: body.role, umkm_name: owner?.umkm_name || body.umkm_name, lokasi: owner?.lokasi || body.lokasi, sektor: owner ? 'TEST inherited sector' : body.sektor, omzet: owner ? 0 : body.omzet });
      return { data: { ...profile, token: 'browser-registration-' + body.role } };
    };
    if (pauseRegistration) return new Promise(resolve => { releaseRegistration = () => { releaseRegistration = null; resolve(reply()); }; });
    return reply();
  }
  if (action === 'me') {
    profileCalls.push({ role: profile.role, authorization: request.headers.Authorization || request.headers.authorization });
    return { data: profile };
  }
  if (action === 'dashboard') return { data: stats(data) };
  if (action === 'umkm_list') {
    const offset = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 15);
    listCalls.push(offset);
    return { data: { rows: data.slice(offset, offset + limit), total: data.length, offset, limit } };
  }
  if (action === 'notifications') {
    const before = Number(url.searchParams.get('before_id') || Infinity), limit = Number(url.searchParams.get('limit') || 20);
    const feed = mode === 'empty' ? [] : notifications;
    const eligible = feed.filter(n => n.id < before).sort((a, b) => b.id - a.id), page = eligible.slice(0, limit);
    return { data: { rows: page, unread_count: feed.filter(n => n.read_at === null).length, limit, next_before_id: eligible.length > limit ? page[page.length - 1].id : null } };
  }
  if (action === 'notifications_read') {
    const body = JSON.parse(request.postData);
    let updated = 0;
    notifications.forEach(n => { if ((body.all || n.id === body.id) && n.read_at === null) { n.read_at = '2026-11-06T02:00:00.000000Z'; updated++; } });
    return { data: { updated } };
  }
  return { status: 404, success: false, message: 'Unexpected TEST action', data: null };
}
(async () => {
  if (!fs.existsSync(chromePath)) throw Error('Set CHROME_PATH to a Chrome/Chromium executable.');
  const socket = net.createServer(); await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-browser-test-'));
  const chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let pages;
    for (let i = 0; i < 60; i++) { try { pages = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); break; } catch { await wait(200); } }
    if (!pages) throw Error('Chrome debugger did not start.');
    ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
    let id = 0; const pending = new Map(), errors = [], networkErrors = [];
    const send = (method, params = {}) => new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
    ws.addEventListener('message', event => {
      const m = JSON.parse(event.data);
      if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if (m.method === 'Fetch.requestPaused') {
        Promise.resolve().then(() => api(m.params.request)).then(r => send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: r.status || 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify({ success: r.success ?? true, message: r.message || '', data: r.data })).toString('base64') })).catch(error => networkErrors.push(String(error)));
      }
    });
    const ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const until = async expression => { for (let i = 0; i < 100; i++) { if (await ev(expression)) return; await wait(100); } throw Error('Timed out: ' + expression); };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/backend/api.php*', requestStage: 'Request' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: appUrl });
    await until('document.readyState === "complete" && typeof initDashboard === "function"');
    await ev("TokenStore.set('browser-test-only');TokenStore.setUser({user_id:9001,role:'owner',umkm_name:'TEST cached profile'});showView('dashboard');void 0");
    await until("AppState.listStatus==='ready' && AppState.statsStatus==='ready' && AppState.notifications.status==='ready'");
    check(await ev('AppState.umkmData.length===205 && AppState.umkmData[0].id==="1001"'), 'all 205 rows loaded with real submission IDs');
    check(listCalls.includes(100) && listCalls.includes(200), 'API pagination crosses 100-row boundary');
    check(await ev("document.getElementById('stat-worst-score').textContent==='0.00' && aggregateFactors().find(f=>f.key==='ect').value===null"), 'zero scores retained; missing factors not fabricated');
    check(await ev('window.donutChartInst && JSON.stringify(window.donutChartInst.data.datasets[0].data)===JSON.stringify(AppState.categoryCounts.map(r=>r.count))'), 'donut uses actual category counts');
    await ev("navigate('umkmrec')");
    check(await ev("document.querySelector('#umkmTableBody .umkm-name').textContent.includes('<img') && !document.querySelector('#umkmTableBody img')"), 'database text escaped in table');
    check(await ev("document.getElementById('topbarAvatar').textContent==='T' && AppState.currentUser.umkm_name.includes('<img')"), 'fresh profile replaces cached identity');
    check(await ev("document.querySelector('[onclick*=filterDrop]').click();const buttons=[...document.querySelectorAll('#filterDrop button')];const ok=buttons.map(b=>b.textContent).join('|')==='Semua UMKM|TEST sector A|TEST sector B';buttons[2].click();ok&&AppState.filteredData.length===103&&!document.getElementById('filterDrop').classList.contains('show')"), 'filter menu uses stored sectors and selection filters table');
    await ev("filterByKategori('semua');navigate('settings');document.getElementById('settingsPageSize').value='12';document.querySelector('.settings-panel button').click()");
    check(await ev("AppState.pageSize===12&&localStorage.getItem('nexa_page_size')==='12'"), 'settings saves actual table page-size preference');
    await ev("handleSearch('not-a-match-test')");
    check(await ev('AppState.filteredData.length===0'), 'search with no matches stays empty');
    check(await ev("(()=>{let count=-1;const save=downloadCsv;downloadCsv=(name,headers,rows)=>{count=rows.length};exportData();downloadCsv=save;return count===0})()"), 'empty filtered export does not export whole dataset');
    await ev("handleSearch('');navigate('distribution')");
    check(await ev('distributionStats().n===204 && distributionStats().bins.reduce((a,b)=>a+b,0)===204 && distributionStats().outliers.length>0'), 'histogram, null exclusion and outliers use real scores');
    check(await ev('(()=>{const d=distributionStats();return Math.abs(d.mean-813/204)<1e-10&&d.q1===3&&d.q2===5&&d.q3===5&&d.iqr===2&&d.bins[0]===1&&d.bins[9]===102})()'), 'mean, retained quartile indexing and 0/5 histogram boundaries');
    check(await ev("(()=>{let count=0;const save=downloadCsv;downloadCsv=(name,headers,rows)=>{count=rows.length};exportOutliers();downloadCsv=save;return count===distributionStats().outliers.length})()"), 'outlier export uses calculated outliers');
    await ev("navigate('notifications')"); await until("AppState.notifications.status==='ready'");
    check(await ev('AppState.notifications.rows.length===20 && AppState.notifications.unread===23'), 'notification first page and unread total');
    await ev('loadNotifications({more:true})');
    check(await ev('AppState.notifications.rows.length===23'), 'older notifications cursor loads next page');
    check(await ev("(async()=>{const saved=NotificationAPI.list;let release;let started=false;NotificationAPI.list=(opts)=>{if(!started){started=true;return new Promise(resolve=>{release=resolve})}return saved.call(NotificationAPI,opts)};try{const stale=loadNotifications({force:true});await new Promise(resolve=>setTimeout(resolve,0));await loadNotifications({force:true});release({ok:true,data:{rows:[],unread_count:0,next_before_id:null}});await stale;return AppState.notifications.unread===23&&AppState.notifications.rows.length===20}finally{NotificationAPI.list=saved}})()"), 'forced post-save refresh rejects delayed stale notification response');
    check(await ev("!document.querySelector('#notif-list-container img') && document.querySelector('#notif-list-container').textContent.includes('<img')"), 'notification text cannot inject HTML');
    await ev('markNotificationsRead(23)');
    check(await ev('AppState.notifications.unread===22'), 'per-notification read acknowledgement updates unread');
    await ev('markNotificationsRead()');
    check(await ev("AppState.notifications.unread===0 && document.querySelector('#topbar .notif-badge').hidden"), 'mark-all-read persists and hides badge');
    await send('Page.reload'); await until("document.readyState==='complete' && typeof initDashboard==='function'");
    await until("AppState.notifications.status==='ready'");
    check(await ev('AppState.notifications.unread===0'), 'read state reloaded from API after page reload');
    check(await ev('AppState.pageSize===12'), 'table preference restored after reload');
    const widths = [1440, 1024, 768, 390, 320];
    for (const width of widths) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      if (width <= 900) await ev('closeSidebar()'); else await ev('AppState.sidebarOpen=false;toggleSidebar()');
      for (const page of ['home', 'factor', 'distribution', 'comparison', 'umkmrec', 'formdata', 'notifications', 'profile', 'settings', 'help']) {
        await ev('navigate(' + JSON.stringify(page) + ')'); await wait(100);
        const fits = await ev('document.documentElement.scrollWidth<=innerWidth');
        if (!fits) console.log(await ev("({width:innerWidth,scroll:document.documentElement.scrollWidth,nodes:[...document.querySelectorAll('#dashboard-app *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth && !e.closest('[style*=\"overflow-x\"]')}).slice(0,30).map(e=>({tag:e.tagName,class:e.className,id:e.id,right:e.getBoundingClientRect().right}))})"));
        check(fits, page + ' fits ' + width + 'px');
        if (process.env.SCREENSHOT_DIR && ['home', 'notifications', 'distribution'].includes(page) && [1440, 390].includes(width)) {
          const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, page + '-' + width + '.png'), Buffer.from(shot.data, 'base64'));
        }
      }
    }
    await ev("navigate('formdata');document.querySelector('.radio-option input').click()");
    check(await ev('!!document.querySelector("input[type=radio]:checked") && document.getElementById("calc-avg").textContent!=="--"'), 'live unsaved form calculation responds to input');
    check(await ev("getActiveGroups().forEach(g=>g.questions.forEach(q=>{const value=g.key==='INS'?1:g.key==='OPS'?2:5;const r=document.querySelector('input[name=\"'+q.id+'\"][value=\"'+value+'\"]');r.checked=true}));updateLiveCalc();document.getElementById('calc-avg').textContent==='2.77'"), 'owner preview matches backend factor weights and rounding');
    profile.role='employee';await ev("loadProfile()");await ev("navigate('formdata')");await wait(100);
    check(await ev("getActiveGroups().reduce((n,g)=>n+g.questions.length,0)===19 && !!document.querySelector('input[name=ov_oh18]') && !document.querySelector('input[name=ins_oh1]')"), 'fresh employee role opens employee questionnaire');
    profile.role='owner';await ev('loadProfile()');
    await ev("showModal('logoutModal');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    check(await ev("!document.getElementById('logoutModal').classList.contains('show')"), 'Escape dismisses logout modal');
    mode = 'empty'; await ev('initDashboard()');
    check(await ev("AppState.listStatus==='ready' && AppState.umkmData.length===0 && AppState.notifications.rows.length===0 && AppState.notifications.unread===0"), 'empty API yields empty dashboard and notifications');
    await ev("navigate('distribution')");
    check(await ev("document.getElementById('bw-q2').textContent==='-' && window.histChartInst.data.datasets[0].data.every(n=>n===0)"), 'empty distribution clears old medians and histogram');
    await ev("navigate('notifications')"); await until("AppState.notifications.status==='ready'");
    check(await ev("document.getElementById('notif-list-container').textContent.includes('Belum ada notifikasi')"), 'empty feed has no generated status messages');
    mode = 'error'; await ev('initDashboard()');
    check(await ev("AppState.listStatus==='error' && AppState.statsStatus==='error' && AppState.notifications.status==='error'"), 'API failure remains error, not empty success');
    check(await ev("!document.getElementById('dashboard-data-status').hidden && document.getElementById('dashboard-data-status').textContent.includes('gagal')"), 'database failures shown to user');
    mode = 'populated'; await ev('initDashboard()');
    check(await ev("AppState.listStatus==='ready' && AppState.umkmData.length===205"), 'reload recovers from API error');
    await ev("showView('logout');showView('register');void 0");
    check(await ev("!!document.getElementById('regName') && !document.getElementById('regOwner')"), 'owner registration retains business name field');
    check(await ev(`(async()=>{
      const saved=AuthAPI.getUmkmOwners;let release;
      AuthAPI.getUmkmOwners=()=>new Promise(resolve=>{release=resolve});
      try {
        selectRole('employee');
        const select=document.getElementById('regOwner'),status=document.getElementById('regOwnerStatus');
        const loading=select instanceof HTMLSelectElement && select.disabled && document.getElementById('btnReg1').disabled && !document.getElementById('regName') && !!status?.textContent.trim() && status.matches('[aria-live="polite"],[aria-live="assertive"],[role="status"],[role="alert"]');
        if(!release) throw Error('Employee registration did not request owners');
        release({ok:true,data:{rows:${JSON.stringify(registrationOwners)}}});
        await new Promise(resolve=>setTimeout(resolve,0));
        return loading && !select.disabled && document.getElementById('btnReg1').disabled;
      } finally { AuthAPI.getUmkmOwners=saved; }
    })()`), 'employee native select has live loading state and requires a selection after loading');

    ownersMode = 'empty'; await ev("showView('register')");
    await until("!!document.getElementById('regOwnerStatus')?.textContent.trim() && document.getElementById('regOwner')?.disabled");
    await until("/belum|tidak ada|kosong/i.test(document.getElementById('regOwnerStatus').textContent)");
    check(await ev("document.getElementById('btnReg1').disabled && ![...document.getElementById('regOwner').options].some(o=>o.value)"), 'empty owners list cannot submit employee registration');
    ownersMode = 'error'; await ev("showView('register')");
    await until("!!document.getElementById('btnRetryOwners')?.getClientRects().length");
    check(await ev("document.getElementById('regOwner').disabled && document.getElementById('btnReg1').disabled && !!document.getElementById('regOwnerStatus').textContent.trim()"), 'owners API error displays feedback and retry without enabling registration');
    const ownerCallsBeforeRetry = ownerCalls.length;
    ownersMode = 'populated'; await ev("document.getElementById('btnRetryOwners').click()");
    await until("document.getElementById('regOwner')?.options.length===3 && !document.getElementById('regOwner').disabled");
    check(ownerCalls.length === ownerCallsBeforeRetry + 1 && ownerCalls.every(method => method === 'GET'), 'retry loads owner rows through mocked GET umkm_owners');
    check(await ev(`document.getElementById('regOwner').options[1].textContent.includes(${JSON.stringify(registrationOwners[0].umkm_name)}) && document.getElementById('regOwner').options[1].textContent.includes('TEST owner city') && !document.querySelector('#regOwner img')`), 'owner option labels include name and location as escaped text');
    await ev("document.getElementById('regEmail').value='employee-registration@example.test';document.getElementById('regPwd').value='TEST-password-123';document.getElementById('regPwdConfirm').value='TEST-password-123';document.getElementById('regAgree').checked=true;handleRegisterStep1()");
    check(registrationCalls.length === 0 && await ev("currentAuthView==='register' && !TokenStore.get() && !AppState.currentUser"), 'missing owner selection is rejected even by direct submit');
    await ev("const forgedOwner=new Option('TEST invalid owner','999999');document.getElementById('regOwner').add(forgedOwner);document.getElementById('regOwner').value='999999';document.getElementById('regOwner').dispatchEvent(new Event('change',{bubbles:true}));handleRegisterStep1();forgedOwner.remove()");
    check(registrationCalls.length === 0 && await ev("currentAuthView==='register' && !TokenStore.get()"), 'owner ID outside loaded rows is rejected before POST');
    await ev("document.getElementById('regOwner').value='9101';document.getElementById('regOwner').dispatchEvent(new Event('change',{bubbles:true}))");
    check(await ev("!document.getElementById('btnReg1').disabled"), 'native owner selection change enables employee submit');
    await ev("document.getElementById('regPwdConfirm').value='TEST-mismatch-123';handleRegisterStep1()");
    check(registrationCalls.length === 0 && await ev("currentAuthView==='register' && !TokenStore.get()"), 'mismatched employee passwords do not register or authenticate');
    await ev("document.getElementById('regPwdConfirm').value='TEST-password-123'");
    for (const width of [1440, 390, 320]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await wait(100);
      check(await ev("document.documentElement.scrollWidth<=innerWidth && (()=>{const r=document.getElementById('regOwner').getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth})()"), 'employee registration and long owner labels fit ' + width + 'px');
    }
    await ev("document.querySelector('#auth-form-container .role-card.selected').focus()");
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    check(await ev("document.activeElement===document.getElementById('regOwner') && document.activeElement instanceof HTMLSelectElement && document.activeElement.matches(':focus-visible')"), 'Tab reaches the native owner select with keyboard focus');

    registrationMode = 'error'; await ev('handleRegisterStep1()');
    check(registrationCalls.length === 1 && await ev("currentAuthView==='register' && !TokenStore.get() && !TokenStore.getUser() && !AppState.currentUser && document.getElementById('regOwner').value==='9101' && document.getElementById('regEmail').value==='employee-registration@example.test' && document.getElementById('regPwd').value==='TEST-password-123' && document.getElementById('regPwdConfirm').value==='TEST-password-123' && document.getElementById('regAgree').checked && !document.getElementById('btnReg1').disabled && [...document.querySelectorAll('#auth-form-container .role-card')].every(b=>!b.disabled)"), 'failed employee registration preserves inputs, restores controls and creates no auth state');
    check(await ev("document.body.textContent.includes('TEST registration rejected')"), 'registration failure message reaches the user');
    registrationMode = 'success'; pauseRegistration = true;
    await ev("void handleRegisterStep1();void handleRegisterStep1()");
    for (let i = 0; i < 100 && !releaseRegistration; i++) await wait(100);
    check(!!releaseRegistration && registrationCalls.length === 2, 'double employee submit sends only one in-flight POST');
    check(await ev("document.getElementById('btnReg1').disabled && [...document.querySelectorAll('#auth-form-container .role-card')].every(b=>b.disabled)"), 'employee submit disables submit and role cards while pending');
    await ev("document.querySelector('#auth-form-container .role-card').click();selectRole('owner')");
    check(await ev("selectedRole==='employee' && currentAuthView==='register' && !!document.getElementById('regOwner')"), 'pending employee submission cannot switch roles through clicks or handler');
    const employeeRequest = registrationCalls[1];
    check(employeeRequest.method === 'POST' && JSON.stringify(employeeRequest.body) === JSON.stringify({ owner_id: 9101, email: 'employee-registration@example.test', password: 'TEST-password-123', role: 'employee' }), 'employee POST contains only numeric owner_id, email, password and employee role');
    releaseRegistration(); pauseRegistration = false;
    await until("document.getElementById('dashboard-app').classList.contains('active') && AppState.profileStatus==='ready' && AppState.currentUser.role==='employee'");
    check(await ev("TokenStore.get()==='browser-registration-employee' && TokenStore.getUser().role==='employee' && AppState.currentUser.user_id===9201 && AppState.currentUser.lokasi==='TEST owner city' && !document.getElementById('reg2Name')"), 'employee registration stores token and opens dashboard with inherited owner profile, without step two');
    check(profileCalls.some(call => call.role === 'employee' && call.authorization === 'Bearer browser-registration-employee'), 'post-registration /me uses employee fixture and new bearer token');

    await ev("showView('logout');showView('register');selectRole('employee');void 0");
    await until("document.getElementById('regOwner')?.options.length===3");
    await ev("showView('register2');void 0");
    check(await ev("currentAuthView==='register' && !!document.getElementById('regOwner') && !document.getElementById('reg2Name')"), 'employees cannot navigate directly to owner profile step');
    const beforeStepTwoGuard = registrationCalls.length;
    await ev('handleRegisterStep2()');
    check(registrationCalls.length === beforeStepTwoGuard && await ev("!TokenStore.get() && currentAuthView==='register'"), 'employee step-two handler guard cannot register');
    check(await ev(`(async()=>{
      const saved=AuthAPI.getUmkmOwners,releases=[];
      AuthAPI.getUmkmOwners=()=>new Promise(resolve=>releases.push(resolve));
      const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
      try {
        showView('register');
        selectRole('owner');
        releases[0]({ok:true,data:{rows:[{id:9991,umkm_name:'TEST stale role',lokasi:'TEST stale city'}]}});await tick();
        const roleSafe=!!document.getElementById('regName')&&!document.getElementById('regOwner');
        selectRole('employee');
        const oldSelect=document.getElementById('regOwner');
        showView('login');
        releases[1]({ok:false,message:'TEST stale view error',data:null});await tick();
        const viewSafe=currentAuthView==='login'&&!document.getElementById('regOwner');
        showView('register');
        const replacedSelect=document.getElementById('regOwner');
        showView('register');
        const currentSelect=document.getElementById('regOwner');
        releases[2]({ok:true,data:{rows:[{id:9992,umkm_name:'TEST stale element',lokasi:'TEST stale city'}]}});await tick();
        const identitySafe=oldSelect!==currentSelect&&replacedSelect!==currentSelect&&currentSelect.disabled&&document.getElementById('btnReg1').disabled&&![...currentSelect.options].some(o=>o.value);
        releases[3]({ok:true,data:{rows:${JSON.stringify(registrationOwners)}}});await tick();
        return roleSafe&&viewSafe&&identitySafe&&!currentSelect.disabled&&currentSelect.options.length===3;
      } finally { AuthAPI.getUmkmOwners=saved; }
    })()`), 'delayed owner results respect role, view and select DOM identity across switches');

    await ev("selectRole('owner');document.getElementById('regName').value='TEST new owner business';document.getElementById('regEmail').value='owner-registration@example.test';document.getElementById('regPwd').value='TEST-owner-password';document.getElementById('regPwdConfirm').value='TEST-owner-password';document.getElementById('regAgree').checked=true;handleRegisterStep1()");
    check(registrationCalls.length === beforeStepTwoGuard && await ev("currentAuthView==='register2' && document.getElementById('reg2Name').value==='TEST new owner business' && !TokenStore.get()"), 'owner step one advances to profile without posting or authenticating');
    for (const width of [1440, 390, 320]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await wait(100);
      check(await ev('document.documentElement.scrollWidth<=innerWidth'), 'owner registration profile step fits ' + width + 'px');
    }
    await ev("document.getElementById('reg2Name').value='TEST edited owner business';document.getElementById('reg2Lokasi').value='Jawa Barat';document.getElementById('reg2Sektor').value='Kuliner & Makanan';document.getElementById('reg2Omzet').value='0';handleRegisterStep2()");
    const ownerRequest = registrationCalls[registrationCalls.length - 1];
    check(registrationCalls.length === beforeStepTwoGuard + 1 && ownerRequest.method === 'POST' && JSON.stringify(ownerRequest.body) === JSON.stringify({ umkm_name: 'TEST edited owner business', email: 'owner-registration@example.test', password: 'TEST-owner-password', role: 'owner', lokasi: 'Jawa Barat', sektor: 'Kuliner & Makanan', omzet: 0 }), 'owner step two POST retains business profile fields and zero omzet without owner_id');
    await until("document.getElementById('dashboard-app').classList.contains('active') && AppState.profileStatus==='ready' && AppState.currentUser.role==='owner'");
    check(await ev("TokenStore.get()==='browser-registration-owner' && AppState.currentUser.user_id===9202 && AppState.currentUser.umkm_name==='TEST edited owner business' && AppState.currentUser.omzet===0"), 'owner two-step registration stores token and opens dashboard with fresh profile');
    check(errors.length === 0, 'no runtime exceptions: ' + JSON.stringify(errors));
    check(networkErrors.length === 0, 'all intercepted test requests handled');
    console.log('All ' + checks + ' browser data checks passed. API fixtures are TEST-only CDP responses; no live database writes.');
    await ev('AuthAPI.logout();void 0');
  } finally {
    ws?.close(); chrome.kill(); await wait(700);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = async ({evaluate:e,call,waitFor,assert}) => {
  const bell = "document.getElementById('review-notifications-toggle')";
  const panel = "document.getElementById('review-notifications-panel')";
  const hasDot = "!document.querySelector('.review-notifications-dot').hidden";
  assert.equal(await e(`Boolean(${bell})`), true, 'Header has a review notification button');
  assert.equal(await e(hasDot), false, 'Unstudied tickets do not turn on the dot');
  await e(`${bell}.click()`);
  assert.match(await e(`${panel}.textContent`), /Нет билетов к повторению/);
  await e("document.body.click()");
  assert.equal(await e(`${panel}.hidden`), true, 'Outside click closes notifications');

  const sizes = `['auth-toggle','review-notifications-toggle','theme-btn'].map(id=>{
    const {width,height}=document.getElementById(id).getBoundingClientRect();
    return [width,height];
  })`;
  const sameSize = `(${sizes}).every(([w,h],_,all)=>w===h&&w===all[0][0])`;
  assert.equal(await e(sameSize), true, 'Header buttons are matching circles on desktop');
  await call('Emulation.setDeviceMetricsOverride', { width:320,height:740,deviceScaleFactor:1,mobile:false });
  assert.equal(await e(sameSize), true, 'Header buttons match on a narrow screen');
  await e(`${bell}.focus()`);
  await call('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13});
  await call('Input.dispatchKeyEvent', {type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  assert.equal(await e(`(()=>{const box=${panel}.getBoundingClientRect();return box.width>0&&box.left>=0&&box.right<=innerWidth})()`), true,
    'Keyboard opens the notifications within the mobile viewport');
  await e("document.getElementById('auth-toggle').click()");
  assert.equal(await e(`(()=>{const box=document.getElementById('auth-dropdown').getBoundingClientRect();return ${panel}.hidden&&box.width>0&&box.left>=0&&box.right<=innerWidth})()`), true,
    'Opening the profile closes notifications and keeps the sign-in form within the mobile viewport');
  await e("document.body.click()");
  assert.equal(await e(`(()=>{updateAuthUI({email:'student@example.test'});const equal=${sameSize};updateAuthUI(null);return equal})()`), true,
    'Signing in does not change the size of the profile button');
  await call('Emulation.setDeviceMetricsOverride', { width:1280,height:900,deviceScaleFactor:1,mobile:false });

  await e(`(()=>{
    const keys=['exam_manager_v9','semester1_progress','probability_progress_v1','active_tab'];
    window.reviewTestBackup=Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]));
    const today=new Date();today.setHours(0,0,0,0);
    const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);
    window.reviewTestTomorrow=tomorrow.getTime();
    const due={step:1,history:[today.getTime()-86400000],nextReview:today.getTime()};
    commitProgressBatch({
      exam_manager_v9:JSON.stringify(state.map(t=>t.id===0?{...t,...due}:t)),
      semester1_progress:JSON.stringify([{id:0,...due,step:5}]),
      probability_progress_v1:JSON.stringify({version:2,tickets:{1:{step:1,history:[],nextReview:tomorrow.toISOString()}}})
    });
  })()`);
  await waitFor(hasDot, 'dot appears when a scheduled review is due');
  await e(`${bell}.click()`);
  const labels = `[...${panel}.querySelectorAll('button')].map(button=>button.textContent)`;
  assert.equal((await e(labels)).length, 2, 'Only the two due courses show reminders');
  assert.match(await e(`${panel}.textContent`), /1 семестр/);
  assert.match(await e(`${panel}.textContent`), /2 семестр/);
  assert.equal(await e("typeof SEMESTER1_DATA==='undefined' && typeof PROBABILITY_DATA==='undefined'"), true,
    'Reminders do not load unopened courses');
  await e("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.equal(await e(`${panel}.hidden && document.activeElement===${bell}`), true, 'Escape closes and returns focus');
  assert.equal(await e(hasDot), true, 'Reading reminders does not mark the tickets as repeated');

  await e(`${bell}.click();${panel}.querySelectorAll('button')[0].click()`);
  await waitFor("document.querySelector('#semester1-agidu.active-sub-pane [data-idx=\"0\"] .cheatsheet')?.style.display==='block'", 'first semester reminder opens its ticket');
  await e(`(()=>{
    const records=JSON.parse(localStorage.getItem('exam_manager_v9'));
    records[0].step=2;
    records[1]={...records[0],id:1,name:records[1].name,nextReview:reviewTestTomorrow};
    const other=document.body.appendChild(document.createElement('iframe'));
    other.contentWindow.localStorage.setItem('exam_manager_v9',JSON.stringify(records));
    other.remove();
  })()`);
  await e(`${bell}.click();${panel}.querySelectorAll('button')[1].click()`);
  await waitFor("document.querySelector('#exam-pane.active-pane [data-idx=\"0\"] .cheatsheet')?.style.display==='block'", 'second semester reminder opens its ticket');
  await e("document.querySelector('#list > .ticket[data-idx=\"0\"] .action-btn').click()");
  assert.deepEqual(await e("JSON.parse(localStorage.getItem('exam_manager_v9')).slice(0,2).map(t=>t.step)"), [3,2],
    'Repeating from a reminder preserves progress written by another document');
  assert.equal(await e("document.activeElement===document.querySelector('#list > .ticket[data-idx=\"0\"] .ticket-title')"), true,
    'Opening a reminder moves focus to the ticket title');

  await e(`commitProgressBatch({exam_manager_v9:reviewTestBackup.exam_manager_v9,semester1_progress:null})`);
  await waitFor(`!(${hasDot})`, 'dot clears when the last due review is removed');
  await e(`(()=>{
    const RealDate=Date;
    window.Date=class extends RealDate {
      constructor(...args){super(...(args.length?args:[reviewTestTomorrow]))}
      static now(){return reviewTestTomorrow}
    };
    document.dispatchEvent(new Event('visibilitychange'));
    window.Date=RealDate;
  })()`);
  await waitFor(hasDot, 'next day is reflected when returning to the site');
  await e(`(()=>{
    const value=JSON.parse(localStorage.getItem('probability_progress_v1'));
    const today=new Date();today.setHours(0,0,0,0);
    value.tickets[1].nextReview=today.toISOString();
    saveToStorage('probability_progress_v1',JSON.stringify(value));
    ${bell}.click();
  })()`);
  await waitFor(`${panel}.querySelector('button')`, 'probability reminder');
  await e(`${panel}.querySelector('button').click()`);
  await waitFor("document.querySelector('#probability-pane.active-pane [data-item-id=\"1\"].cheatsheet-open')", 'reminder opens the due ticket');
  await e("document.querySelector('#probability-pane [data-item-id=\"1\"] .prob-advance').click()");
  await waitFor(`!(${hasDot})`, 'dot clears after the ticket is repeated');

  await e(`(()=>{
    const {active_tab,...progress}=reviewTestBackup;
    commitProgressBatch(progress,{active_tab});
    return reinitApp();
  })()`);
  console.log('PASS: equal header icons, due-only reminders, keyboard dismissal, date rollover and review navigation');
};

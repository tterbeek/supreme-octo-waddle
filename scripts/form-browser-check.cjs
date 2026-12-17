/* Run Vite first, then CHROME_BIN=/path/to/chrome node scripts/form-browser-check.cjs.
   No real services: fixtures block Supabase network and replace reads/writes. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'movenotes-forms-'));
const chrome = process.env.CHROME_BIN || '/home/thijs/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';
const output = process.env.FORM_QA_OUTPUT || '/tmp/movenotes-form-previews';
fs.mkdirSync(output, { recursive: true });
const browser = spawn(chrome, ['--no-sandbox','--disable-gpu','--headless','--ignore-certificate-errors','--remote-debugging-port=9228',`--user-data-dir=${profile}`,'about:blank'], {stdio:'ignore'});
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
let ws;
const results = [];
const exceptions = [];
(async()=>{
  let targets;
  for(let i=0;i<50;i++){try{targets=await(await fetch('http://127.0.0.1:9228/json/list')).json();if(targets.length)break}catch{}await delay(100)}
  if(!targets?.length)throw Error('Chromium did not start; set CHROME_BIN.');
  ws=new WebSocket(targets[0].webSocketDebuggerUrl);await new Promise(r=>ws.once('open',r));
  let id=0;const pending=new Map();let fileChooserNode=null;
  ws.on('message',raw=>{const m=JSON.parse(String(raw));if(m.id){const task=pending.get(m.id);pending.delete(m.id);m.error?task.reject(Error(m.error.message)):task.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails);if(m.method==='Page.fileChooserOpened')fileChooserNode=m.params.backendNodeId;});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}))});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
  const waitFor=async(expression,limit=100)=>{for(let n=0;n<limit;n++){if(await evaluate(expression))return;await delay(40)}throw Error(`Timed out in ${await evaluate('window.formQA?.case')}: ${expression}\n${await evaluate('document.body.innerText')}`)};
  const click=async label=>{await evaluate(`(()=>{const nodes=[...document.querySelectorAll('button,a,summary')].filter(b=>!b.closest('[inert]')&&getComputedStyle(b).visibility!=='hidden');const b=nodes.find(b=>b.textContent.trim()===${JSON.stringify(label)}||b.getAttribute('aria-label')===${JSON.stringify(label)}||(b.getAttribute('aria-labelledby')||'').split(' ').map(id=>document.getElementById(id)?.textContent.trim()).join(' ')===${JSON.stringify(label)});if(!b)throw Error('Missing button '+${JSON.stringify(label)});if(b.disabled)throw Error('Disabled button '+${JSON.stringify(label)});b.focus({preventScroll:true});b.click()})()`);await delay(50)};
  const type=async(selector,text)=>{await evaluate(`(()=>{const el=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>!e.closest('[inert]')&&getComputedStyle(e).visibility!=='hidden');if(!el)throw Error('Missing field');const p=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(el,${JSON.stringify(text)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`);await delay(50)};
  const choose=async name=>{await evaluate(`window.formQA.select(${JSON.stringify(name)})`);await delay(200);await waitFor("!document.querySelector('[role=dialog] fieldset:disabled')");};
  const escape=async()=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});await delay(50)};
  const snapshot=async name=>{const data=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(data.data,'base64'))};
  const layout=async name=>{
    const report=await evaluate(`(()=>{const overlay=[...document.querySelectorAll('.mn-overlay')].filter(x=>x.getAttribute('aria-hidden')==='false');const panel=overlay[0]?.querySelector('[role=dialog]');const page=document.querySelector('.mn-page-form');const scope=panel||page;return {visible:overlay.length,overflow:document.documentElement.scrollWidth>innerWidth,title:!!scope?.querySelector('h1,h2'),close:panel?!!panel.querySelector('[data-overlay-close]'):!!page?.querySelector('[aria-label^="Back"]'),bodies:panel?.querySelectorAll(':scope > .mn-form-body:not([hidden])').length,unlabelled:[...(scope?.querySelectorAll('input:not([type=file]),textarea,select')||[])].filter(e=>!e.closest('[inert]')&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.labels?.length).map(e=>e.outerHTML.slice(0,100)),nested:[...(panel?.querySelectorAll('.mn-form-body div,.mn-form-body section,.mn-form-body ul')||[])].filter(e=>['auto','scroll'].includes(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+2).length}})()`);
    if(report.visible>1||report.overflow||!report.title||!report.close||report.bodies>1||report.nested||report.unlabelled.length)throw Error(`${name}: ${JSON.stringify(report)}`);
    if(report.visible && !(await evaluate("(()=>{const e=document.querySelector('.mn-overlay[aria-hidden=false] [data-overlay-close]');const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&getComputedStyle(e).visibility==='visible'})()")))throw Error(name+' Close button is outside the visible viewport');
    results.push(name);
  };
  const views=async name=>{
    await layout(name+' mobile');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});await delay(50);await layout(name+' desktop');
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});await evaluate("document.documentElement.style.fontSize='32px'");await delay(60);await layout(name+' 200% narrow');
    await evaluate("document.documentElement.style.fontSize=''");await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  };
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:(process.env.FORM_QA_URL||'http://127.0.0.1:5182')+'/scripts/form-qa/index.html'});
  await waitFor('!!window.formQA');
  if(process.env.ACTIVITY_WEATHER_ONLY==='1'){
    await evaluate("window.formQA.setupWeather()");
    await choose('activity-preferences');
    await waitFor("document.body.innerText.includes('Add weather automatically')");
    await snapshot('weather-settings-opt-in');
    await evaluate("Array.from(document.querySelectorAll('label')).find(el=>el.textContent.includes('Add weather automatically')).querySelector('input').click()");
    await waitFor("window.formQA.weather.enabled===true");
    await snapshot('weather-settings-enabled');
    await click('Add weather to past activities');
    await waitFor("document.querySelector('[role=dialog]')?.innerText.includes('2,000 eligible activities')");
    await views('historical weather confirmation');
    await snapshot('weather-historical-preview');
    await click('Continue');
    await waitFor("document.body.innerText.includes('Adding weather in the background')");
    await snapshot('weather-historical-running');
    await click('Pause historical weather');
    await waitFor("document.body.innerText.includes('Historical weather is paused')");
    await click('Resume historical weather');
    await click('Continue');
    await waitFor("window.formQA.weather.backfill==='running'");
    await choose('feed-journal');
    const indicator = "button[aria-label^=\"Estimated weather\"]";
    await waitFor(`!!document.querySelector('${indicator}')`,250);
    if(await evaluate(`document.querySelectorAll('${indicator}').length!==1`))throw Error('Missing location should not render weather');
    if(!(await evaluate(`!!document.querySelector('${indicator} .tabler-icon-moon-stars')`)))throw Error('Expected the pre-sunrise weather icon');
    await evaluate(`document.querySelector('${indicator}').closest('article, [data-journal-row]').scrollIntoView({block:'center'})`);
    await snapshot('weather-journal');
    await click('Estimated weather, Partly cloudy, 6°C');
    await waitFor("document.querySelector('[role=dialog]')?.innerText.includes('Simulated weather')");
    if(await evaluate("document.querySelector('[role=dialog]').innerText.includes('Snowfall')"))throw Error('Missing snowfall was rendered');
    await views('weather detail');
    await snapshot('weather-detail');
    await escape();
    await choose('activity-preferences');
    await waitFor("document.body.innerText.includes('Show weather in Journal')");
    await evaluate("Array.from(document.querySelectorAll('label')).find(el=>el.textContent.includes('Show weather in Journal')).querySelector('input').click()");
    await waitFor("window.formQA.weather.visible===false");
    await choose('feed-journal');
    await waitFor("document.body.innerText.includes('Winter walk before sunrise')",250);
    if(await evaluate(`!!document.querySelector('${indicator}')`))throw Error('Hidden weather was rendered');
    if(exceptions.length)throw Error(JSON.stringify(exceptions));
    console.log(`Passed ${results.length} mobile and desktop weather layouts plus opt-in, historical preview, pause, resume, missing field and visibility checks.`);
    return;
  }
  if(process.env.ACTIVITY_SIMPLIFICATION_ONLY==='1'){
    await choose('log');
    await waitFor("!!document.querySelector('#activity-title')");
    if(await evaluate("!!document.querySelector('[aria-label=\"Feeling during\"]')"))throw Error('Feeling in Quick Log');
    await views('Quick Log');
    await choose('metrics-missing');
    await waitFor("Array.from(document.querySelectorAll('summary')).some(x=>x.innerText.includes('Recorded metrics'))");
    const recorded = "Array.from(document.querySelectorAll('summary')).find(x=>x.innerText.includes('Recorded metrics')).parentElement";
    if(await evaluate(`${recorded}.open || !${recorded}.querySelector('summary').innerText.includes('0 km')`))throw Error('Zero distance not collapsed');
    await evaluate(`${recorded}.querySelector('summary').click()`);
    await waitFor(`${recorded}.open`);
    await evaluate(`${recorded}.querySelector('summary').click()`);
    if(!(await evaluate("Array.from(document.querySelectorAll('label')).some(x=>x.textContent==='Duration (min)'&&!x.closest('details'))")))throw Error('Missing duration was hidden');
    await views('imported metrics');
    const importStart=await evaluate('window.formQA.writes.length');
    await click('Save details');
    await waitFor(`window.formQA.writes.slice(${importStart}).some(x=>x.table==='activities'&&x.op==='update'&&x.payload.user_enrichment_status==='completed')`);
    if(!(await evaluate(`window.formQA.writes.slice(${importStart}).some(x=>x.table==='activities'&&x.op==='update'&&x.payload.distance_km===0&&x.payload.duration_min===null)`)))throw Error('Saving collapsed fields changed recorded data');
    if(await evaluate(`window.formQA.writes.slice(${importStart}).some(x=>x.table==='activities'&&x.op==='insert')`))throw Error('Saving imported details duplicated the activity');
    await choose('note');
    await waitFor("document.querySelector('[aria-label=\"During: Flowing\"]')?.getAttribute('aria-pressed')==='true'");
    await views('reflection');
    await click('During: Energized');
    await click('Save reflection');
    await waitFor("window.formQA.writes.some(x=>x.table==='activities'&&x.op==='update'&&x.payload.feeling_during==='happy'&&!('notes' in x.payload))");
    await choose('edit-reflection');
    await waitFor("!!document.querySelector('[aria-label=\"Feeling during\"]')");
    await views('edit reflection');
    if(exceptions.length)throw Error(JSON.stringify(exceptions));
    console.log(`Passed ${results.length} activity form layouts and feeling-only save.`);
    return;
  }
  if(process.env.STORIES_ONLY==='1'){
    if(process.env.STORIES_MAP==='1'){
      const basemap=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#dbe1cd"/></svg>').toString('base64');
      ws.on('message', raw => {
        const message=JSON.parse(String(raw));
        if(message.method==='Fetch.requestPaused')void send('Fetch.fulfillRequest',{
          requestId:message.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/svg+xml'}],body:basemap,
        });
      });
      await send('Fetch.enable',{patterns:[{urlPattern:'https://api.mapbox.com/styles/*'}]});
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    }
    if(process.env.STORY_PHASE_CAPTURE){
      const stage=process.env.STORY_PHASE_CAPTURE;
      await evaluate(`window.formQA.storyOurthe=true;window.formQA.stories=[{
        id:'ourthe',title:'Along the Ourthe',introduction:'A weekend by the river.',starts_on:'2024-12-07',ends_on:'2024-12-08',
        cover:{kind:'photo',source_id:'river'},
        items:[{kind:'activity',source_id:'ourthe-saturday'},{kind:'activity',source_id:'ourthe-sunday'}]}]`);
      await choose('stories');await click('Stories+ (MoveNotes Plus)');
      await waitFor("document.body.innerText.includes('Along the Ourthe')");
      for(const cover of ['river','pine']){
        await evaluate(`window.formQA.stories[0].cover.source_id='${cover}'`);
        await choose('stories');await click('Stories+ (MoveNotes Plus)');
        await waitFor("document.body.innerText.includes('Along the Ourthe')");
        await evaluate("Array.from(document.querySelectorAll('h2')).find(el=>el.textContent==='Along the Ourthe').closest('button').click()");
        await waitFor("document.body.innerText.includes('We took the long way back just to hear the river.')");
        if(stage==='after'){
          await evaluate("Array.from(document.querySelectorAll('h3')).find(el=>el.textContent==='Sunday walk').closest('article').querySelector('[data-route-preview]').scrollIntoView({block:'center'})");
          await waitFor("document.querySelectorAll('[aria-label$=\"on route\"]').length===1");
          await waitFor("!!document.querySelector('[aria-label=\"Open cover photograph\"] img')?.src && !Array.from(document.querySelectorAll('article figure img')).some(img=>img.src===document.querySelector('[aria-label=\"Open cover photograph\"] img').src)");
        }
        for(const [width,height] of [[390,844],[1440,900]]){
          const label=stage+'-'+cover+'-'+width;
          await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
          await evaluate("document.querySelector('[role=dialog] .mn-form-body').scrollTop=0");
          await waitFor("!!document.querySelector('[role=dialog] img')?.naturalWidth");
          if(stage==='reader-after'){
            await waitFor("document.querySelector('#root').inert&&getComputedStyle(document.querySelector('#root')).visibility==='hidden'");
            await waitFor("document.querySelectorAll('[role=dialog] h1').length===1");
            await waitFor(`!!document.querySelector('.mn-story-opening-${cover==='pine'?'pair':'landscape'}')`);
          }
          await layout(label);await snapshot(label);
          await evaluate("Array.from(document.querySelectorAll('h3')).find(el=>el.textContent==='Sunday walk')?.scrollIntoView({block:'start'})");
          await delay(250);await snapshot(label+'-sunday');
          if(stage.startsWith('reader-')){
            const pages=await evaluate("(()=>{const body=document.querySelector('[role=dialog] .mn-form-body');return Math.ceil((body.scrollHeight-body.clientHeight)/(body.clientHeight*0.8))})()");
            for(let step=0;step<=pages;step++){
              await evaluate(`(()=>{const body=document.querySelector('[role=dialog] .mn-form-body');body.scrollTop=body.clientHeight*0.8*${step}})()`);
              await delay(100);await snapshot(label+'-scroll-'+step);
            }
          }
        }
        if(stage==='reader-after'){
          await click('Open cover photograph');
          await waitFor("!!document.querySelector('[aria-label=\"Activity photos\"]')");
          await click('Close photos');
          await waitFor("!document.querySelector('[aria-label=\"Activity photos\"]')&&!!document.querySelector('.mn-story-reader h1')");
        }
        await escape();
        if(stage.startsWith('reader-')){
          await waitFor("!document.querySelector('[role=dialog]')&&!document.querySelector('#root').inert");
          await snapshot(stage+'-'+cover+'-closed');
          if(stage==='reader-after'){
            await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
            await snapshot(stage+'-'+cover+'-390-closed');
          }
        }
      }
      if(stage==='reader-after'){
        for(const [cover,expected] of [['pine','portrait'],['missing','text']]){
          await evaluate(`window.formQA.stories=[{id:'reader-fallback',title:'A long title that can wrap while the controls stay reachable',introduction:'',cover:{kind:'photo',source_id:'${cover}'},items:[{kind:'photo',source_id:'pine'}]}]`);
          await choose('stories');await click('Stories+ (MoveNotes Plus)');
          await waitFor("document.body.innerText.includes('A long title')");
          await click('A long title that can wrap while the controls stay reachable');
          await waitFor(`!!document.querySelector('.mn-story-opening-${expected}')`);
          await send('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:1,mobile:true});
          await evaluate("document.documentElement.style.fontSize='32px'");
          await layout('reader '+expected+' at 320px and 200%');
          await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});
          await waitFor("!!document.activeElement?.closest('[role=dialog]')");
          await snapshot('reader-after-'+expected+'-320-200pct');
          await escape();await waitFor("!document.querySelector('[role=dialog]')");
          await evaluate("document.documentElement.style.fontSize=''");
        }
      }
      if(stage==='after'){
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await choose('ourthe-context');await click('Add Sunday walk to Story');
        await waitFor("document.body.innerText.includes('Along the Ourthe')");
        const selectOurthe=()=>evaluate("Array.from(document.querySelectorAll('label')).find(el=>el.textContent.includes('Along the Ourthe')).querySelector('input').click()");
        await selectOurthe();
        await layout('Activity selection');await snapshot('activity-selection-390');
        await evaluate("Array.from(document.querySelectorAll('legend')).find(el=>el.textContent==='Include photographs').scrollIntoView()");
        await snapshot('activity-selection-photos-390');
        await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
        await evaluate("document.querySelector('[role=dialog] .mn-form-body').scrollTop=0");
        await layout('Activity selection desktop');await snapshot('activity-selection-1440');
        await escape();
        await click('Add bridge photo to Story');
        await waitFor("document.body.innerText.includes('Along the Ourthe')");
        await waitFor("document.querySelectorAll('[aria-label^=\"Include Photo\"]:checked').length===1");
        await click('New Story');
        await type('[role=dialog] input:not([type])','One bridge');
        await click('Save activity to Story');
        await waitFor("window.formQA.stories.some(story=>story.title==='One bridge'&&story.items.length===1&&story.items[0].presentation.includedPhotos.join()==='bridge'&&story.items[0].presentation.hideNote&&story.items[0].presentation.hideRoute)");
        await click('Undo');await waitFor("window.formQA.stories.find(story=>story.title==='One bridge')?.items.length===0");
        await click('Add Sunday walk to Story');await waitFor("document.body.innerText.includes('Along the Ourthe')");
        await selectOurthe();
        await evaluate("document.querySelector('[aria-label=\"Include Photo 2 · Sunday walk\"]').click()");
        await click('Save activity to Story');
        await waitFor("window.formQA.stories.find(story=>story.id==='ourthe')?.items.length===2&&window.formQA.stories.find(story=>story.id==='ourthe').items[1].presentation.includedPhotos.length===2");
        await click('Add Sunday walk to Story');await waitFor("document.body.innerText.includes('Along the Ourthe')");
        await selectOurthe();await waitFor("document.querySelectorAll('[aria-label^=\"Include Photo\"]:checked').length===2");
        await send('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:1,mobile:true});
        await evaluate("document.documentElement.style.fontSize='24px'");
        await layout('Picker at 320px with large text');
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});
        await waitFor("!!document.activeElement?.closest('[role=dialog]')");
        await escape();await waitFor("!document.querySelector('[role=dialog]')");
      }
      if(stage==='after'){
        await evaluate("document.documentElement.style.fontSize=''");
        await choose('stories');await click('Stories+ (MoveNotes Plus)');
        await waitFor("document.body.innerText.includes('Along the Ourthe')");
        await evaluate("Array.from(document.querySelectorAll('h2')).find(el=>el.textContent==='Along the Ourthe').closest('button').click()");
        await waitFor("document.body.innerText.includes('Sunday walk')");
        await evaluate("document.querySelector('[aria-label=\"Story actions\"]').click()");
        await click('Edit Story');await click('Remove Sunday walk');
        await escape();await waitFor("document.body.innerText.includes('Unsaved changes')");
        await click('Discard changes');
        await waitFor("window.formQA.stories.find(story=>story.id==='ourthe')?.items.length===2");
        await waitFor("!!document.querySelector('[aria-label=\"Story actions\"]')");
        await evaluate("document.querySelector('[aria-label=\"Story actions\"]').click()");
        await click('Edit Story');await click('Remove Sunday walk');await click('Save Story');
        await waitFor("window.formQA.stories.find(story=>story.id==='ourthe')?.items.length===1");
        await choose('ourthe-context');await click('Add Sunday walk to Story');
        await waitFor("document.body.innerText.includes('We took the long way back just to hear the river.')");
        await escape();
      }
      if(exceptions.length)throw Error(JSON.stringify(exceptions));
      console.log('Captured '+stage+' reader at matching mobile and desktop sizes.');
      return;
    }
    await choose('stories');await click('Stories+ (MoveNotes Plus)');await waitFor("document.body.innerText.includes('New Story')");await waitFor("location.pathname==='/stories'&&document.querySelector('[aria-label=\"Memories navigation\"] [aria-current=page]')?.getAttribute('href')==='/stories'&&!document.querySelector('[aria-label=\"Memories views\"]')");
    await click('New Story');
    await type('#story-editor input[type=text], #story-editor input:not([type])','A quiet weekend');
    await type('#story-editor textarea','A walk worth remembering.');
    await click('Add A gentle morning walk');
    await click('Journal entries');await waitFor("document.body.innerText.includes('The woods were quiet.')");
    await click('Add The woods were quiet.');await click('Move The woods were quiet. up');
    await click('Activities & photos');
    await waitFor("!!document.querySelector('[aria-label=\"Use Photo 1 · A gentle morning walk as cover\"]')");
    await click('Use Photo 1 · A gentle morning walk as cover');
    await waitFor("document.body.innerText.includes('Reposition cover')");
    await evaluate("Array.from(document.querySelectorAll('summary')).find(el=>el.textContent==='Reposition cover').click()");
    await evaluate(`(() => {
      const slider=document.querySelector('#story-editor input[type=range]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,'25');
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await waitFor("document.querySelector('#story-editor img[style*=object-position]')?.style.objectPosition==='25% 50%'");
    await click('Preview Story');
    await waitFor("document.body.innerText.includes('Story preview')&&!!document.querySelector('[aria-label=\"Open cover photograph\"]')");
    await escape();
    await layout('Story editor');await snapshot('story-editor-mobile');
    await click('Save Story');
    await waitFor("window.formQA.stories?.[0]?.items?.[0]?.kind==='journal'&&window.formQA.stories[0].cover?.kind==='legacy_photo'");
    await waitFor("window.formQA.stories?.[0]?.cover?.position?.x===25&&!!document.querySelector('button img[style*=object-position]')");
    await waitFor("Array.from(document.querySelectorAll('button img')).some(img=>img.style.objectPosition==='25% 50%')");
    await snapshot('story-cover-card-mobile');
    await click('A quiet weekend');
    await waitFor("document.body.innerText.includes('The woods were quiet.')&&!!document.querySelector('[role=dialog] img')");
    if(process.env.STORIES_MAP==='1'){
      await waitFor("!!document.querySelector('article [data-route-preview]')&&!!document.querySelector('[aria-label=\"Open cover photograph\"]')");
      await evaluate("(()=>{const preview=document.querySelector('[data-route-preview]');const disclosure=preview.closest('details');if(disclosure)disclosure.open=true;preview.scrollIntoView({block:'center'})})()");

      await waitFor("!!document.querySelector('.mn-route-trace[data-started=true]')&&getComputedStyle(document.querySelector('.mn-route-trace')).animationDuration==='3s'");
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await waitFor("getComputedStyle(document.querySelector('.mn-route-trace')).animationName==='none'&&getComputedStyle(document.querySelector('.mn-route-trace')).strokeDashoffset==='0px'");
    }
    await layout('Story reader');await snapshot('story-reader-mobile');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:850,deviceScaleFactor:1,mobile:false});
    await layout('Story reader desktop');await snapshot('story-reader-desktop');
    await evaluate("document.querySelector('[aria-label=\"Story actions\"]').click()");
    await click('Edit Story');await waitFor("document.querySelector('#story-editor input')?.value==='A quiet weekend'");
    await type('#story-editor input[type=text], #story-editor input:not([type])','A quieter weekend');
    await click('Save Story');await waitFor("window.formQA.stories?.length===1&&window.formQA.stories[0].title==='A quieter weekend'");
    await evaluate("window.formQA.storyPhotoReplaced=true");
    await choose('stories-expired');await click('Stories+ (MoveNotes Plus)');await waitFor("document.body.innerText.includes('A quieter weekend')");await click('A quieter weekend');
    await waitFor("document.body.innerText.includes('The woods were quiet.')&&!document.querySelector('[role=dialog] img[src*=memory-story-1]')&&!document.body.innerText.includes('Edit Story')&&!document.body.innerText.includes('New Story')");
    await evaluate("document.querySelector('[aria-label=\"Story actions\"]').click()");
    await click('Delete Story');await waitFor("document.body.innerText.includes('Your original activities')");
    await click('Delete Story');await waitFor("window.formQA.stories?.length===0&&!document.querySelector('[role=dialog]')");
    if(process.env.STORIES_MAP==='1'){
      await evaluate(`window.formQA.storyPhotoReplaced=false;window.formQA.stories=[{id:'photo-story',title:'One photo',cover:null,items:[{kind:'legacy_photo',source_id:'fictional-activity',legacy_path:'memory-story-1.jpg'}]}]`);
      await choose('stories');await click('Stories+ (MoveNotes Plus)');
      await waitFor("document.body.innerText.includes('One photo')");await click('One photo');
      await waitFor("!!document.querySelector('article [data-route-preview]')&&!!document.querySelector('article [aria-label=\"Open Photo 1 · A gentle morning walk\"]')");
      await escape();
    }
    if(process.env.STORIES_MAP==='1'){
      await evaluate(`window.formQA.storyEditorial=true;
        window.formQA.stories=[{id:'editorial',title:'A season outside',introduction:'A few afternoons I wanted to keep.',cover:null,
          items:[{kind:'photo',source_id:'portrait-a'},{kind:'activity',source_id:'landscape'},
            {kind:'photo',source_id:'collage-a'},{kind:'photo',source_id:'collage-b'},{kind:'photo',source_id:'collage-c'},
            ...['route-only','note-only','bare'].map(source_id=>({kind:'activity',source_id}))]}]`);
      await choose('stories');await click('Stories+ (MoveNotes Plus)');
      await waitFor("document.body.innerText.includes('A season outside')");
      await click('A season outside');
      await waitFor("document.querySelectorAll('[data-story-composition]').length===6");
      await evaluate(`(() => {
        for(const layout of ['photo','photo-route','collage','route','reflection','minimal'])
          if(document.querySelectorAll('[data-story-composition='+layout+']').length!==1)throw Error('Missing layout '+layout);
        if(document.querySelectorAll('[data-story-composition=collage] img').length!==3)throw Error('Photos did not merge into one collage');
      })()`);
      for(const width of [390,1280]){
        await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
        await layout('Editorial Story '+width);
        for(const kind of ['photo','photo-route','collage','route','reflection']){
          await evaluate(`document.querySelector('[data-story-composition=${kind}]').scrollIntoView({block:'start'})`);
          await delay(120);
          if(kind==='photo'||kind==='photo-route'||kind==='collage'){
            const query=`[data-story-composition=${kind}] img[alt^=Photo]`;
            await waitFor(`!!document.querySelector(${JSON.stringify(query)})?.naturalWidth`);
            await evaluate(`[...document.querySelectorAll(${JSON.stringify(query)})].filter(img=>img.naturalWidth).forEach(img=>{
              const rect=img.getBoundingClientRect();
              if(Math.abs(rect.width/rect.height-img.naturalWidth/img.naturalHeight)>0.03)throw Error('Photo ratio changed');
              if(getComputedStyle(img).borderTopLeftRadius==='0px')throw Error('Square photo corners');
            })`);
          }
          await snapshot('editorial-'+kind+'-'+width);
        }
      }
      await click('Open Photo 1 · In the woods');
      await waitFor("!!document.querySelector('[aria-label=\"Activity photos\"]')");
      await click('Close photos');await escape();
    }
    await evaluate(`window.formQA.storyEditorial=false;window.formQA.stories=[{id:'one',title:'Quiet moments',items:[],cover:null},{id:'two',title:'My season',items:[],cover:null}]`);
    await choose('album-context');
    await evaluate("document.querySelector('[aria-label=\"Journal entry actions\"]').click()");
    await click('Add to Story');
    await waitFor("document.body.innerText.includes('Quiet moments')");
    await evaluate("document.querySelectorAll('[role=dialog] input[type=checkbox]').forEach(box=>box.click())");
    await click('Add to selected Stories');
    await waitFor("window.formQA.stories.every(story=>story.items[0]?.kind==='journal')&&!document.querySelector('[role=dialog]')&&document.body.innerText.includes('Added to Story')");
    if(exceptions.length)throw Error(JSON.stringify(exceptions));
    console.log('Passed Story creation, ordering, cover selection, reading, editing, missing sources and expiry deletion.');
    return;
  }
  if(process.env.ONBOARDING_ONLY==='1'){
    for(const mode of ['light','dark'])for(const width of [340,390,1280]){
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:mode}]});
      await send('Emulation.setDeviceMetricsOverride',{width,height:width===340?620:850,deviceScaleFactor:1,mobile:width<600});
      const label=mode+'-'+width;
      await choose('onboarding');await layout('welcome '+label);await snapshot('welcome-'+label);
      await click('Get started');await layout('start choices '+label);await snapshot('start-options-'+label);
      await click('Back');await waitFor("document.body.innerText.includes('Movement is more than numbers.')");
      await click('Skip');await waitFor("!document.querySelector('[role=dialog]')");
      await choose('empty-journal');await waitFor("document.body.innerText.includes('Every journal starts somewhere.')");await snapshot('empty-journal-'+label);
      await choose('first-memory');await waitFor("document.body.innerText.includes('Beyond the numbers.')");await snapshot('first-memory-'+label);
    }
    await click('Dismiss tip: Beyond the numbers.');await choose('first-memory');
    await waitFor("!document.body.innerText.includes('Beyond the numbers.')");
    if (exceptions.length) throw Error(JSON.stringify(exceptions));
    console.log(`Passed ${results.length} onboarding layout checks, Back, Skip and durable hint dismissal.`);
    return;
  }
  if(process.env.ACCOUNT_DELETE_ONLY==='1'){
    await choose('settings');await click('Delete account');
    await waitFor("location.pathname==='/delete-account'&&document.querySelector('#deletion-email')?.readOnly");
    await views('signed-in account deletion');
    await evaluate("window.formQA.signedOut=true;localStorage.setItem('test-delete-private','fixture');localStorage.setItem('movenotes-update-sequence:fixture','42')");
    await choose('delete-account');await waitFor("location.pathname==='/delete-account'&&!document.querySelector('#deletion-email')?.readOnly");
    await views('public account deletion');
    await waitFor("!!document.querySelector('a[href^=mailto]')&&document.body.innerText.includes('without signing in')");
    await type('#deletion-email','fictional@example.invalid');await click('Send verification code');
    await waitFor("!!document.querySelector('#deletion-code')&&window.formQA.authRequests.at(-1).options.shouldCreateUser===false");
    await type('#deletion-code','87654321');
    await waitFor("[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Permanently delete account')?.disabled");
    await evaluate("document.querySelector('input[type=checkbox]').click()");await click('Permanently delete account');
    await waitFor("document.body.innerText.includes('Invalid fixture code.')");
    await type('#deletion-code','12345678');await click('Permanently delete account');
    await waitFor("document.body.innerText.includes('deletion is in progress')&&localStorage.getItem('test-delete-private')===null");
    await waitFor("localStorage.getItem('movenotes-update-sequence:fixture')==='42'&&!!localStorage.getItem('movenotes-account-deletion-receipt')");
    await evaluate('window.formQA.deletionComplete=true');await choose('delete-account');
    await waitFor("document.body.innerText.includes('Your account has been deleted')&&document.body.innerText.includes('disconnect MoveNotes in Polar Flow')",200);
    await click('Return to welcome');await waitFor("location.pathname==='/'&&localStorage.getItem('movenotes-account-deletion-receipt')===null");
    if(await evaluate('window.formQA?.network.length||0'))throw Error('Unexpected Supabase network request');
    results.push('public OTP, explicit confirmation, invalid code, pending receipt, cache clear and welcome redirect');
    console.log(`Passed ${results.length} account deletion browser scenarios.`);
    return;
  }

  const overlays=['log','import','edit','edit-reflection','note','journal','journal-edit','preset-add','preset-edit','equipment-add','equipment-select','direction-choice','direction-measures','direction-add','direction-edit','tweak','tweak-adjust','companion-settings','welcome','onboarding','add-choice','type-choice','drawer','export'];
  const pages=['preset-page','equipment-page','activity-preferences','circle-profile','circle-invite','connections','settings','login','signup','polar-callback','strava-callback'];
  for(const name of (process.env.FORM_QA_SKIP_MATRIX ? [] : [...overlays,...pages])){
    await choose(name);await layout(name+' mobile');
    if(['log','edit','note','equipment-select','signup','onboarding'].includes(name))await snapshot(name+'-mobile');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});await delay(50);await layout(name+' desktop');if(['edit','equipment-add','signup'].includes(name))await snapshot(name+'-desktop');
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});await evaluate("document.documentElement.style.fontSize='32px'");await delay(80);await layout(name+' enlarged narrow');
    await evaluate("document.documentElement.style.fontSize=''");await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  }
  for(const [name,save] of [['log','Save activity'],['import','Save details'],['edit','Save Changes']]){
    await choose(name);
    if(!(await evaluate("document.querySelector('[role=switch]')?.getAttribute('aria-checked')==='false' && !document.querySelector('input[placeholder=\"e.g. Morning 5k loop\"]')")))throw Error(name+' preset toggle must default off');
    await click('Save activity as preset');await type('input[placeholder="e.g. Morning 5k loop"]','Reusable '+name);
    if(!(await evaluate("document.querySelector('[role=switch]').getAttribute('aria-checked')==='true'")))throw Error(name+' preset toggle did not switch on');
    await views(name+' preset toggle');await snapshot(name+'-preset-toggle-mobile');
    await escape();await click('Keep editing');
    if(!(await evaluate(`document.querySelector('input[placeholder="e.g. Morning 5k loop"]').value===${JSON.stringify('Reusable '+name)}`)))throw Error(name+' preset draft lost');
    const writes=await evaluate('window.formQA.writes.length');await click(save);
    await waitFor(`window.formQA.writes.slice(${writes}).some(x=>x.table==='presets' && x.op==='insert')`);
    if(!(await evaluate(`window.formQA.writes.slice(${writes}).some(x=>x.table==='presets' && x.payload[0].name===${JSON.stringify('Reusable '+name)} && x.payload[0].type==='walk')`)))throw Error(name+' preset payload incorrect');
    if(name!=='log' && await evaluate(`window.formQA.writes.slice(${writes}).some(x=>x.table==='activities' && x.op==='insert')`))throw Error(name+' preset saving duplicated an activity');
    await choose(name);await click('Save activity as preset');await click('Save activity as preset');
    if(await evaluate("!!document.querySelector('input[placeholder=\"e.g. Morning 5k loop\"]')"))throw Error(name+' preset field remains after switch off');
    await escape();await waitFor("!document.querySelector('.mn-overlay[aria-hidden=false]')");
  }
  await choose('edit-reflection');if(await evaluate("!!document.querySelector('[role=switch]')"))throw Error('Reflection-only form should not offer activity presets');
  results.push('shared preset toggle save/off/draft protection in create, import and edit without duplicate activities');
  const editable=[['log','#activity-title','Save activity'],['import','#activity-title','Save details'],['edit','#edit-activity-title','Save Changes'],['edit-reflection','textarea','Save reflection'],['note','textarea','Save reflection'],['journal','textarea','Save'],['journal-edit','textarea','Save'],['preset-add','#preset-name','Save preset'],['preset-edit','#preset-name','Save changes'],['equipment-add','input','Add equipment'],['direction-add','input[aria-label=Target]','Set direction'],['direction-edit','input[aria-label=Name]','Save Changes'],['tweak','textarea','Save'],['tweak-adjust','textarea','Save']];
  for(const[name,selector,save]of editable){
    await choose(name);await escape();await waitFor("!document.querySelector('.mn-overlay[aria-hidden=false]')");
    await choose(name);await type(selector,name==='direction-add'?'25':'A changed draft');await escape();await waitFor("document.body.innerText.includes('Keep editing')");await click('Keep editing');await escape();await click('Discard changes');
    await choose(name);await type(selector,name==='direction-add'?'25':'A changed draft');await evaluate('window.formQA.delay=300;window.formQA.fail=true');await click(save);
    if(!(await evaluate("document.querySelector('.mn-overlay[aria-hidden=false] [data-overlay-close]')?.disabled")))throw Error(name+' did not protect an in-flight save');
    await escape();
    await waitFor("!!document.querySelector('[role=alert]')");await layout(name+' returned save error');
  }
  await choose('equipment-page');await click('Edit Walking shoes');await views('equipment edit');await snapshot('equipment-edit-mobile');
  await click('Stop using this equipment');await views('equipment retirement confirmation');await click('Close Stop using this equipment');
  await type('input','Changed shoes');await escape();await click('Keep editing');await evaluate('window.formQA.fail=true');await click('Save changes');await waitFor("!!document.querySelector('[role=alert]')");
  await choose('settings');await click('Units');await views('units selector');await escape();
  await choose('settings');await click('Delete account');await waitFor("location.pathname==='/delete-account'");await views('account deletion page');await click('Back from Delete your MoveNotes account');
  await choose('activity-preferences');await click('Walk metric preference');await views('metric selector');await escape();
  await choose('edit');await click('Activity details');await type('input[type=date]','2026-10-16');await layout('expanded activity details and date');await escape();await click('Discard changes');
  await choose('direction-add');await evaluate("(()=>{const s=document.querySelector('select');s.value='month';s.dispatchEvent(new Event('change',{bubbles:true}))})()");await layout('Direction period dropdown');await escape();await click('Discard changes');
  await choose('settings');await click('Units');await evaluate('window.formQA.fail=true');await click('Imperial (mi)');await waitFor("!!document.querySelector('[role=alert]')");await layout('units save error');
  await choose('circle-profile');await type('#circle-name','Changed profile');await evaluate('window.formQA.fail=true');await click('Save profile');await waitFor("!!document.querySelector('[role=alert]')");await layout('profile save error');
  await choose('circle-invite');await click('Accept invitation');await waitFor("location.pathname==='/settings/circle'");
  for(const name of ['login','signup']){
    await choose(name);await evaluate('window.scrollTo(0,0)');
    if(!(await evaluate("(()=>{const logo=[...document.querySelectorAll('h1')].find(el=>el.textContent==='MoveNotes');const email=document.querySelector('input[type=email]');return !!logo && !!email && logo.getBoundingClientRect().bottom<=email.getBoundingClientRect().top && logo.getBoundingClientRect().top>=0})()")))throw Error(name+' logo missing or below fields');
    await views(name+' with MoveNotes logo');await snapshot(name+'-logo-mobile');
  }
  await choose('login');await type('input[type=email]','fictional@example.invalid');await click('Send Login Code');await views('login OTP');
  await choose('signup');await type('input[type=email]','fictional@example.invalid');await evaluate("document.querySelector('#privacy').click();document.querySelector('#terms').click()");await click('Send Signup Code');await views('signup OTP');
  // Keyboard focus trapping and position restoration with a genuinely scrolled page.
  await choose('equipment-add');await escape();await evaluate('window.scrollTo(0,450)');await click('Open form');
  await evaluate("document.querySelector('.mn-form-footer button').focus()");await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab'});
  if(!(await evaluate("document.activeElement.hasAttribute('data-overlay-close')")))throw Error('Tab escaped overlay');
  await escape();await waitFor("document.body.style.position!=='fixed'");
  if(!(await evaluate("scrollY===450 && document.activeElement.textContent==='Open form'")))throw Error('Scroll/focus was not restored: '+await evaluate('JSON.stringify({scrollY,focus:document.activeElement.outerHTML,height:document.body.scrollHeight})'));
  // Exercise the existing real file-input path with a fictional local PNG, no upload.
  await choose('note');await send('Page.setInterceptFileChooserDialog',{enabled:true});await click('Choose photos');
  for(let i=0;i<40&&!fileChooserNode;i++)await delay(50);if(!fileChooserNode)throw Error('File chooser did not open');
  await send('DOM.setFileInputFiles',{backendNodeId:fileChooserNode,files:[path.resolve('docs/previews/activity-share-photo.png')]});await waitFor("document.body.innerText.includes('1/5 selected')");await layout('photo selected');await escape();await click('Keep editing');await escape();await click('Discard changes');
  // Explicit value changes and reversals; all dismissal routes use the same gate.
  await choose('equipment-add');await click('Add equipment');await waitFor("document.body.innerText.includes('Name is required')");await layout('equipment validation');
  await type('input','New shoes');await click('Close Add equipment');await waitFor("document.body.innerText.includes('Keep editing')");await snapshot('discard-mobile');
  await click('Keep editing');if(await evaluate("document.querySelector('input').value!=='New shoes'"))throw Error('Keep editing lost data');
  await escape();await click('Keep editing');
  await evaluate("(()=>{const b=document.querySelector('.mn-overlay[aria-hidden=false]');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));b.click()})()");await waitFor("document.body.innerText.includes('Discard changes')");await click('Keep editing');
  await type('input','');await escape();await waitFor("!document.querySelector('[role=dialog]')");
  await choose('equipment-add');await type('input','New shoes');await escape();await click('Discard changes');await waitFor("!document.querySelector('[role=dialog]')");
  // Busy forms retain edits on server failure and cannot be dismissed mid-write.
  await choose('equipment-add');await type('input','New shoes');await evaluate('window.formQA.delay=500;window.formQA.fail=true');await click('Add equipment');
  if(!(await evaluate("document.querySelector('[data-overlay-close]').disabled")))throw Error('Saving form can close');await escape();await waitFor("document.body.innerText.includes('Simulated save error')");await layout('equipment saving error');
  // Nested selectors keep the parent mounted without multiple backdrops or locks.
  await choose('log');await type('#activity-title','Remember this draft');await click('All equipment');await layout('nested equipment');await click('+ Add new equipment');await type('input','New gear');await layout('nested equipment create');await snapshot('nested-equipment-mobile');
  await escape();await click('Discard changes');await click('Close Equipment');
  if(!(await evaluate("document.querySelector('#activity-title').value==='Remember this draft' && document.body.style.position==='fixed'")))throw Error('Nested handoff lost draft or lock');
  await click('Close Log Walk');await click('Discard changes');await waitFor("document.body.style.position!=='fixed'");
  // The optional reflection closes without deleting the previously saved activity.
  await choose('note');const before=await evaluate('window.formQA.writes.length');await type('textarea','A private memory');await escape();await click('Discard changes');if(await evaluate(`window.formQA.writes.slice(${before}).some(x=>x.table==='activities'&&x.op==='delete')`))throw Error('Reflection dismissal deleted an activity');
  // Saved settings are not unsaved drafts.
  await choose('companion-settings');await evaluate("document.querySelector('input[type=checkbox]').click()");await delay(150);await escape();if(await evaluate("document.body.innerText.includes('Discard changes')"))throw Error('Instant-save settings prompted discard');
  await choose('companion-response');
  await evaluate('window.scrollTo(0,0)');await delay(50);
  if(!(await evaluate("(()=>{const p=document.querySelector('article[aria-label=\"Weekly Companion thought\"] p.whitespace-pre-wrap');return !!p && p.textContent.includes('\\n\\n') && ['pre-wrap','pre-line','break-spaces'].includes(getComputedStyle(p).whiteSpace)})()")))throw Error('Companion paragraph breaks collapse');
  await snapshot('companion-paragraphs-mobile');
  await click('What it used');await waitFor("document.body.innerText.includes('30.4 / 20 km') && document.body.innerText.includes('as of 2026-10-11')");await views('companion calculated progress provenance');await escape();
  results.push('Companion blank-line paragraphs preserved and calculated progress shown in provenance');
  await click('Add your reflection');await type('textarea','My own words');await views('companion response');await escape();await click('Discard changes');
  // Feedback is an independent, explicitly saved comment on the exact AI output.
  await choose('companion-response');await click('Yes');await waitFor("document.body.innerText.includes('Feedback saved')");
  await type('textarea','Unsaved feedback draft');await views('companion feedback');await snapshot('companion-feedback-mobile');
  await escape();await click('Discard changes');
  await choose('companion-response');await click('Edit');
  if(await evaluate("document.querySelector('textarea').value!==''"))throw Error('Unsaved feedback comment persisted');
  await click('Not really');await type('textarea','Please be more specific');await click('Save feedback');await waitFor("!document.querySelector('.mn-overlay[aria-hidden=false]')");
  await choose('companion-response');await click('Edit');
  if(!(await evaluate("document.querySelector('textarea').value==='Please be more specific' && [...document.querySelectorAll('button')].some(b=>b.textContent==='Not really'&&b.getAttribute('aria-pressed')==='true')")))throw Error('Feedback did not survive remount');
  await type('textarea','A changed comment');await evaluate('window.formQA.fail=true');await click('Save feedback');await waitFor("document.body.innerText.includes(\"Couldn't save feedback\")");
  await evaluate('window.formQA.fail=false');await click('Save feedback');await waitFor("!document.querySelector('.mn-overlay[aria-hidden=false]')");
  await click('Edit');await click('Remove feedback');await waitFor("document.body.innerText.includes('Was this useful?')");
  await choose('companion-response');
  if(await evaluate("document.body.innerText.includes('Feedback saved')"))throw Error('Feedback removal did not persist');
  await click('Yes');await waitFor("document.body.innerText.includes('Feedback saved')");
  await evaluate("document.querySelector('textarea').focus()");await send('Input.insertText',{text:'x'.repeat(301)});
  if(!(await evaluate("document.querySelector('textarea').value.length===300")))throw Error('Feedback comment limit missing');
  await escape();await click('Discard changes');
  if(await evaluate("window.formQA.writes.filter(x=>x.table==='save_companion_feedback').some(x=>x.payload.p_output_generated_at!=='2026-10-12T07:00:00.123456+00:00')"))throw Error('Feedback lost exact output version');
  if(await evaluate("window.formQA.writes.some(x=>x.table==='companion_posts')"))throw Error('Feedback changed a journal reflection');
  results.push('feedback persistence, explicit comment boundary, removal, retry, exact version and reflection isolation');
  // AI card actions match the activity menu and do not delete on mere dismissal.
  await click('Weekly thought actions');await click('Delete');await views('weekly thought delete');await snapshot('companion-delete-mobile');await click('Cancel');
  if(!(await evaluate("!!document.querySelector('article[aria-label=\"Weekly Companion thought\"]')")))throw Error('Cancel deleted thought');
  await click('Weekly thought actions');await click('Delete');await evaluate('window.formQA.fail=true');await click('Delete weekly thought');await waitFor("document.body.innerText.includes(\"Couldn't delete your weekly thought\")");
  await evaluate('window.formQA.fail=false');await click('Delete weekly thought');await waitFor("!document.querySelector('article[aria-label=\"Weekly Companion thought\"]')");
  if(!(await evaluate("window.formQA.writes.filter(x=>x.table==='delete_companion_post').every(x=>x.payload.p_generated_at==='2026-10-12T07:00:00.123456+00:00')")))throw Error('Thought delete did not retain exact output identity');
  await choose('admin-weekly-denied');
  if(await evaluate("document.body.innerText.includes('Run weekly now')"))throw Error('Non-owner can see manual generation');
  await choose('admin-weekly');const invocations=await evaluate('window.formQA.invocations.length');await click('Run weekly now');await views('admin manual weekly confirmation');await snapshot('companion-admin-mobile');await click('Cancel');
  if(await evaluate(`window.formQA.invocations.length!==${invocations}`))throw Error('Opening/cancelling made a model request');
  await click('Run weekly now');await evaluate('window.formQA.fail=true');await click('Run weekly now');await waitFor("document.body.innerText.includes(\"Couldn't run the weekly thought\")");
  await evaluate('window.formQA.fail=false;window.formQA.delay=150');await click('Run weekly now');await waitFor("document.body.innerText.includes('Weekly thought ready')");
  if(!(await evaluate("window.formQA.invocations.filter(x=>x.name==='weekly-companion').every(x=>x.options.body.manual===true)")))throw Error('Manual request flag missing');
  if(await evaluate("window.formQA.invocations.filter(x=>x.name==='weekly-companion').some(x=>x.options.body.store_test_request)"))throw Error('Normal manual runs enabled storage');
  await click('Run weekly now');
  if(await evaluate("document.querySelector('input[type=checkbox]').checked"))throw Error('Storage must default off');
  await evaluate("document.querySelector('input[type=checkbox]').click()");await click('Run weekly now');await waitFor("document.body.innerText.includes('resp_fictional') && document.body.innerText.includes('req_fictional')");
  await click('Run weekly now');
  if(await evaluate("document.querySelector('input[type=checkbox]').checked"))throw Error('Stored test option did not reset');
  await click('Cancel');
  results.push('owner test storage explicit opt-in, default off, response/request IDs and reset');
  results.push('weekly deletion cancel/retry/identity and owner-only manual run confirmation/retry');
  await choose('tweak-review');await click('Add reflection');await type('textarea','A small change');await views('tweak review');await escape();await click('Discard changes');
  await choose('log');await click('More…');await views('all presets');await escape();
  await choose('onboarding');await click('Get started');await views('onboarding choices');await click('Back');
  await waitFor("document.body.innerText.includes('Movement is more than numbers.')");await click('Skip');
  // Page Back and real history navigation are guarded by the data router.
  await choose('preset-page');await type('input[aria-label=Name]','Page draft');await click('Back from Add preset');await waitFor("document.body.innerText.includes('Keep editing')");await click('Keep editing');
  await choose('preset-page');await evaluate('window.formQA.checkpoint()');await delay(100);await type('input[aria-label=Name]','History draft');
  await evaluate('history.back()');await waitFor("document.body.innerText.includes('Keep editing')");await click('Keep editing');
  await evaluate("window.formQA.navigate('/presets')");await waitFor("document.body.innerText.includes('Discard changes')");await click('Keep editing');
  // Long text and viewport contraction emulate available keyboard space, not a native keyboard.
  await choose('journal');await type('textarea','A long reflection. '.repeat(300));await layout('long reflection');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:430,deviceScaleFactor:1,mobile:true});await delay(100);await layout('contracted keyboard viewport');await snapshot('keyboard-viewport');
  if(!(await evaluate("(()=>{const r=document.querySelector('.mn-form-footer').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0})()")))throw Error('Footer unreachable with keyboard viewport');
  if(await evaluate('window.formQA.network.length'))throw Error('Blocked unmocked request: '+await evaluate('JSON.stringify(window.formQA.network.map(url=>url.split("?")[0]))'));
  if(exceptions.length)throw Error(JSON.stringify(exceptions));
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({browser:await send('Browser.getVersion'),checks:results,nativeKeyboard:false,productionRequests:0},null,2));
  console.log(`Passed ${results.length} form/layout scenarios. Screenshots: ${output}`);
})().catch(error=>{console.error(error.stack||error);if(exceptions.length)console.error(JSON.stringify(exceptions));process.exitCode=1}).finally(async()=>{ws?.close();browser.kill('SIGTERM');await delay(150);fs.rmSync(profile,{recursive:true,force:true})});

// Fictional feed data and routes. Run the form QA Vite server on port 5182.
const {spawn}=require('node:child_process');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const WebSocket=require('ws');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'movenotes-pull-browser-'));
const browser=spawn(process.env.CHROME_BIN||'/home/thijs/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',['--no-sandbox','--disable-gpu','--headless',`--remote-debugging-port=${process.env.FEED_DEBUG_PORT||9259}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let ws;
(async()=>{
 let targets;for(let i=0;i<60;i++){try{targets=await(await fetch(`http://127.0.0.1:${process.env.FEED_DEBUG_PORT||9259}/json/list`)).json();if(targets.length)break;}catch{}await delay(100);}
 if(!targets?.length)throw Error('Chromium unavailable');
 ws=new WebSocket(targets[0].webSocketDebuggerUrl);await new Promise(r=>ws.once('open',r));
 let next=0;const pending=new Map();const errors=[];
 ws.on('message',raw=>{const m=JSON.parse(String(raw));if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const wait=async expression=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await delay(40);}throw Error(`Timeout: ${expression}\n${await evaluate('document.body.innerText')}\n${JSON.stringify(errors)}`);};

 await send('Runtime.enable');
 await send('Page.enable');
 const desktop=process.env.FEED_DESKTOP==='1';
 await send('Emulation.setDeviceMetricsOverride',{width:desktop?1280:390,height:844,deviceScaleFactor:1,mobile:!desktop});
 if(!desktop)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 if(process.env.FEED_SOCIAL==='1')await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 let delayMedia=false, failMap=false;
 await send('Fetch.enable',{patterns:[{urlPattern:'https://api.mapbox.com/*'},{urlPattern:'*/fixture-feed-media/*'}]});
 ws.on('message', raw => {
   const {method,params}=JSON.parse(String(raw));
   if(method!=='Fetch.requestPaused')return;
   const url=params.request.url;
   const photo=url.includes('/fixture-feed-media/');
   const failed=photo?url.includes('media-failed'):failMap;
   const [width,height]=url.includes('portrait')?[360,640]:[640,360];
   const response={requestId:params.requestId,responseCode:200,
     responseHeaders:[{name:'Content-Type',value:'image/svg+xml'},{name:'Cache-Control',value:'no-store'}],
     body:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="green"/></svg>`).toString('base64')};
   setTimeout(() => {
     if (failed) void send('Fetch.failRequest',{requestId:params.requestId,errorReason:'Failed'}).catch(()=>{});
     else void send('Fetch.fulfillRequest',response).catch(()=>{});
   },delayMedia?650:0);
 });
 await send('Page.navigate',{url:'http://127.0.0.1:5182/scripts/form-qa/index.html'});
 await wait('!!window.formQA');
 const start = (order,scenario='feed-journal',fail=false) => evaluate(`(()=>{
   const qa=window.formQA;
   qa.setupFeed(${JSON.stringify(order)});
   qa.feedError=${fail === true};
   qa.feedStatusError=${fail === "status"};
   qa.anchor=(title)=>[...document.querySelectorAll('h2,h3,p,span')].find(e=>e.textContent===title);
   window.scrollTo(0,0);
   qa.samples=[];
   qa.entry=performance.now();
   qa.sampleFeed=()=>{
     const e=qa.anchor(qa.case==='feed-social'?'Fixture shared movement 0':'Fixture movement 0');
     if(e)qa.samples.push({ms:performance.now()-qa.entry,top:e.getBoundingClientRect().top});
   };
   clearInterval(qa.sampleTimer);
   qa.sampleTimer=setInterval(qa.sampleFeed,16);
   qa.select(${JSON.stringify(scenario)});
 })()`);
 if(process.env.FEED_MEDIA==='1'){
   delayMedia=true;
   const geometry=`(()=>{
     const map=document.querySelector('[data-journal-row="activity:feed-0"] [data-route-preview]');
     const photo=document.querySelector('[data-journal-row="activity:feed-1"] [data-photo-trigger]');
     const after=document.querySelector('[data-journal-row="activity:feed-2"]');
     return [map.getBoundingClientRect().height,photo.getBoundingClientRect().height,after.getBoundingClientRect().top];
   })()`;
   const evidence=[];
   for (const order of ['media-loaded','media-failed','media-fallback']){
     failMap=order==='media-failed';
     await start(order);
     await wait("!!document.querySelector('[data-journal-row=\"activity:feed-1\"] [data-preview-state=pending]')&&!!document.querySelector('[data-route-preview]')");
     const initial=await evaluate(geometry);
     if(initial[0]<50||initial[1]<50)throw Error('Missing media reservation');
     await evaluate("document.querySelector('[data-journal-row=\"activity:feed-1\"]').scrollIntoView()");
     const before=await evaluate(geometry);
     await wait(failMap?"!!document.querySelector('[data-preview-state=failed]')&&document.body.innerText.includes('Map preview unavailable')":
       "!!document.querySelector('[data-preview-state=loaded] img')?.naturalWidth&&!!document.querySelector('[data-route-preview] img')?.naturalWidth");
     const after=await evaluate(geometry);
     const timing=await evaluate("({firstCardMs:Math.round(window.formQA.samples[0].ms),mediaSettledMs:Math.round(performance.now()-window.formQA.entry)})");
     const shift=Math.max(...before.map((value,i)=>Math.abs(after[i]-value)));
     if(shift>2)throw Error(order+' moved a media frame or following card by '+shift+' px');
     const paths=await evaluate('window.formQA.signedFeedPaths');
     if(order!=='media-fallback'&&paths.some(path=>path.includes('original')))throw Error('Signed a full image for the feed despite a thumbnail');
     if(order==='media-fallback'&&!paths.some(path=>path.includes('original-portrait')))throw Error('Missing original fallback');
     if(order==='media-loaded'){
       await evaluate("document.querySelector('[data-photo-trigger]').click()");
       await wait("!!document.querySelector('[aria-modal=true] img')?.naturalWidth&&window.formQA.signedFeedPaths.some(p=>p.includes('original-landscape'))");
       await evaluate(`(()=>{
         const image=document.querySelector('[aria-modal=true] img'), rect=image.getBoundingClientRect();
         image.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}));
       })()`);
       await wait("document.body.innerText.includes('Fictional Park')");
       await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))");
       await wait("document.body.innerText.includes('Fictional Coast')&&!document.body.innerText.includes('Fictional Park')");
       await evaluate("document.querySelector('[aria-label=\"Close photos\"]').click()");
       await wait("!document.querySelector('[aria-label=\"Activity photos\"]')");
     }
     evidence.push({order,shift,paths,...timing});
   }
   console.log(JSON.stringify({media:evidence},null,2));
   return;
 }
 if(process.env.FEED_TWEAK_ONLY==='1'){
   await evaluate("window.formQA.select('tweak-review')");
   await wait("!![...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Add reflection')");
   await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Add reflection').click()");
   await evaluate(`(()=>{
     const field=document.querySelector('textarea[aria-label="Tiny tweak reflection"]');
     Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'The quieter route helped.');
     field.dispatchEvent(new Event('input',{bubbles:true}));
   })()`);
   await wait("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Save reflection'&&!b.disabled)");
   await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save reflection').click()");
   await wait("document.body.innerText.includes('Try another Tiny Tweak?')&&window.formQA.writes.some(w=>w.table==='journal_entries'&&w.op==='insert')");
   console.log('Tiny Tweak reflection saved and renewal prompt displayed');
   return;
 }
 if(process.env.FEED_COMPOSITION==='1'){
   const composition=[];
   const thought="!!document.querySelector('[aria-label=\"Weekly Companion thought\"]')";
   const hasTweak="!![...document.querySelectorAll('button[data-pull-refresh]')].find(e=>e.textContent.includes('Leave room for a short walk'))";
   for(const order of ['companion-first','base-first','tweak-first','extras-slow','generation-slow']){
     await start(order);
     await wait('window.formQA.samples.length>0');
     if(order.endsWith('-slow')){
       const first=await evaluate('window.formQA.samples[0].ms');
       if(first>1200)throw Error('The Journal waited for optional content');
       await delay(5500);
     }else await delay(900);
     const result=await evaluate(`(()=>{
       const samples=window.formQA.samples;
       return {firstCardMs:Math.round(samples[0].ms),shift:Math.max(...samples.map(s=>Math.abs(s.top-samples[0].top)))};
     })()`);
     if(result.shift>2)throw Error(order+' moved the first activity by '+result.shift+' px');
     if(!await evaluate(thought+'&&'+hasTweak)){
       await wait("!![...document.querySelectorAll('button')].find(b=>b.textContent==='Show Journal updates')");
       await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Show Journal updates').click()");
     }
     await wait(thought+'&&'+hasTweak);
     if(order==='generation-slow'){
       const newThought="document.body.innerText.includes('A newly generated fixture thought')";
       if(await evaluate(newThought))throw Error('Generated thought appeared above the reader without a reveal');
       await wait("[...document.querySelectorAll('button')].some(b=>b.textContent==='Show Journal updates')");
       await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Show Journal updates').click()");
       await wait(newThought);
     }
     composition.push({order,...result});
   }
   await evaluate('window.formQA.changeCompanionPreference()');
   await wait('!'+thought);
   await evaluate('window.formQA.switchFeedUser()');
   await wait("!window.formQA.anchor('Fixture movement 0')&&!"+thought);
   console.log(JSON.stringify({composition},null,2));
   return;
 }
 if(process.env.FEED_SOCIAL_OPENING==='1'){
   const results=[];
   for(const endpoint of ['social_challenges','profile','social_map_consent']){
     await start('base-first','feed-social');
     await evaluate(`window.formQA.feedDelays[${JSON.stringify(endpoint)}]=5000`);
     await wait("!!window.formQA.anchor('Fixture shared movement 0')");
     await delay(5200);
     const result=await evaluate(`(()=>{
       const samples=window.formQA.samples;
       return {firstCardMs:Math.round(samples[0].ms),shift:Math.max(...samples.map(s=>Math.abs(s.top-samples[0].top)))};
     })()`);
     if(result.shift>2 || (process.env.FEED_SOCIAL_BASELINE!=='1' && result.firstCardMs>1500))throw Error(JSON.stringify({endpoint,...result}));
     if(process.env.FEED_SOCIAL_BASELINE!=='1' && endpoint==='social_challenges'){
       await wait("!![...document.querySelectorAll('button')].find(b=>b.textContent==='Show Circle updates')");
       if(await evaluate("document.body.innerText.includes('Around the world together')"))throw Error('Late challenge appeared before reveal');
       await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Show Circle updates').click()");
       await wait("document.body.innerText.includes('Around the world together')");
     }
     results.push({endpoint,...result});
   }
   console.log(JSON.stringify(results));
   return;
 }
 if(process.env.FEED_SOCIAL==='1'){
   await start('base-first','feed-social');
   await evaluate(`(()=>{
     const q=window.formQA;
     q.feedDelays.social_challenges=250;
     q.extraFeedCommunity={id:'audience-second',kind:'community',name:'Second Community',community_id:'community-two',role:'member',mode:'manual',types:[]};
   })()`);
   await wait("!!window.formQA.anchor('Fixture shared movement 0')");
   const initial=await evaluate(`(()=>{const q=window.formQA;const card=q.anchor('Fixture shared movement 0');return {ms:Math.round(performance.now()-q.entry),top:card.getBoundingClientRect().top};})()`);
   await delay(450);
   const shift=await evaluate(`Math.abs(window.formQA.anchor('Fixture shared movement 0').getBoundingClientRect().top-${initial.top})`);
   if(shift>2)throw Error('Social first card shifted '+shift);
   await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Older activities').click()");
   const pageTwo=`document.querySelector('[data-social-row="fixture-share-30"]')`;
   await wait(`!!${pageTwo}`);
   await evaluate(`(()=>{
     const card=${pageTwo}, input=card.querySelector('textarea');
     card.scrollIntoView();
     input.focus({preventScroll:true});
     Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'Unsent draft');
     input.dispatchEvent(new Event('input',{bubbles:true}));
     window.formQA.readingCard=card;
     window.formQA.readingTop=card.getBoundingClientRect().top;
   })()`);
   if(process.env.FEED_FULL==='1')await delay(61_000);
   else {
     const before=await evaluate("window.formQA.feedTrace.filter(r=>r.endpoint==='social_challenges').length");
     await evaluate("window.dispatchEvent(new Event('online'))");
     await wait(`window.formQA.feedTrace.filter(r=>r.endpoint==='social_challenges').length>${before}`);
     await delay(450);
   }
   const reading=await evaluate(`(()=>{
     const q=window.formQA, card=${pageTwo};
     return {same:card===q.readingCard,draft:card.querySelector('textarea').value,
       shift:Math.abs(card.getBoundingClientRect().top-q.readingTop),
       counts:q.feedTrace.reduce((a,r)=>(a[r.endpoint]=(a[r.endpoint]||0)+1,a),{})};
   })()`);
   if(!reading.same||reading.draft!=='Unsent draft'||reading.shift>2)throw Error(JSON.stringify(reading));
   await evaluate("window.formQA.socialFeedRows=window.formQA.socialFeedRows.filter(row=>row.id!=='fixture-share-30');window.dispatchEvent(new Event('online'))");
   await wait(`!${pageTwo}`);
   await evaluate(`(()=>{
     const q=window.formQA;
     q.socialAudienceDelays={'audience-community':650,'audience-second':30};
     q.socialFeedRows[1].contexts=[{id:'context-second',kind:'community',audience:'audience-second',community:'community-two',name:'Second Community'}];
     [...document.querySelectorAll('button')].find(b=>b.textContent==='Brussels Runners').click();
   })()`);
   await wait("document.querySelector('[aria-pressed=true]')?.textContent==='Brussels Runners'&&!document.querySelector('[data-social-row]')");
   await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Second Community').click()");
   await wait("!!window.formQA.anchor('Fixture shared movement 1')");
   await delay(800);
   if(await evaluate("!!window.formQA.anchor('Fixture shared movement 0')"))throw Error('Previous audience came back');
   await evaluate("window.dispatchEvent(new CustomEvent('movenotes:social-updated',{detail:{name:'social_safety_action',kind:'block',activity:'fixture-share-1'}}))");
   if(await evaluate("!!document.querySelector('[data-social-row]')"))throw Error('Blocked preview remained visible');
   console.log(JSON.stringify({desktop,initial,shift,reading},null,2));
   return;
 }
 const results=[];
 for(const order of ['companion-first','base-first']){
   for(let run=0;run<5;run++){
     await start(order);
     await wait('window.formQA.samples.length>0');
     await delay(800);
     results.push(await evaluate(`(()=>{
       const q=window.formQA,s=q.samples;
       return {order:${JSON.stringify(order)},paint:Math.round(s[0].ms),
         auth:Math.round(q.feedTrace.find(r=>r.endpoint==='auth')?.end-q.entry),
         shift:Math.round(Math.max(...s.map(p=>Math.abs(p.top-s[0].top)))),
         counts:q.feedTrace.reduce((a,r)=>(a[r.endpoint]=(a[r.endpoint]||0)+1,a),{})};
     })()`));
   }
 }
 await start('base-first','feed-social');
 await wait("!!window.formQA.anchor('Fixture shared movement 0')");
 await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Older activities').click()");
 await wait("!!window.formQA.anchor('Fixture shared movement 30')");
 await evaluate("window.formQA.anchor('Fixture shared movement 30').scrollIntoView()");
 if(process.env.FEED_FULL==='1')await delay(61_000);
 const social=await evaluate(`(()=>{
   const q=window.formQA;
   const pageTwo=!!q.anchor('Fixture shared movement 30');
   const counts=q.feedTrace.reduce((a,r)=>(a[r.endpoint]=(a[r.endpoint]||0)+1,a),{});
   [...document.querySelectorAll('button')].find(b=>b.textContent==='Brussels Runners').click();
   return {pageTwo,counts};
 })()`);
 await wait("document.querySelector('[aria-pressed=true]')?.textContent==='Brussels Runners'&&!window.formQA.anchor('Fixture shared movement 1')");
 await start('base-first');
 await wait("!!window.formQA.anchor('Fixture movement 0')");
 await evaluate("window.formQA.navigate('/not-a-feed')");
 await wait("!window.formQA.anchor('Fixture movement 0')");
 await start('base-first');
 await wait("!!window.formQA.anchor('Fixture movement 0')");
 if(process.env.FEED_REGRESSION==='1'){
   await start('base-first','feed-journal','status');
   await wait("document.body.innerText.includes('Could not load the Journal')");
   await evaluate("window.formQA.feedStatusError=false;[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry Journal').click()");
   await wait("!!window.formQA.anchor('Fixture movement 0')");
   await evaluate("window.scrollTo(0,document.body.scrollHeight);window.dispatchEvent(new Event('scroll'))");
   await wait("!!window.formQA.anchor('Fixture movement 23')");
   await evaluate(`(()=>{
     const q=window.formQA;
     q.anchor('Fixture movement 23').scrollIntoView();
     q.beforeRefresh=q.anchor('Fixture movement 23').getBoundingClientRect().top;
     q.feedRows.unshift({...q.feedRows[0],id:'inserted-row',title:'Inserted movement',day:'2026-10-27'});
     window.dispatchEvent(new Event('movenotes:polar-sync-completed'));
     window.dispatchEvent(new Event('movenotes:strava-sync-completed'));
   })()`);
   await wait("!!window.formQA.anchor('Inserted movement')");
   await wait("Math.abs(window.formQA.beforeRefresh-window.formQA.anchor('Fixture movement 23').getBoundingClientRect().top)<=2");
   await evaluate(`(()=>{
     const q=window.formQA;
     q.feedStatusError=true;
     document.querySelector('[aria-label="Refresh Journal"]').click();
   })()`);
   await wait("document.body.innerText.includes('Could not refresh the Journal')&&!!window.formQA.anchor('Fixture movement 23')");
   await evaluate("window.formQA.feedStatusError=false;[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry Journal').click()");
   await wait("!!window.formQA.anchor('Fixture movement 23')&&!document.body.innerText.includes('Could not refresh the Journal')");
   await start('base-first');
   await wait("!!window.formQA.anchor('Fixture movement 0')");
   await evaluate("window.formQA.feedAppendError=true;window.scrollTo(0,document.body.scrollHeight);window.dispatchEvent(new Event('scroll'))");
   await wait("document.body.innerText.includes('Could not load older entries')");
   await evaluate("window.formQA.feedAppendError=false;[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry Journal').click()");
   await wait("!!window.formQA.anchor('Fixture movement 23')");
   await start('base-first');
   await wait("!!window.formQA.anchor('Fixture movement 0')");
   await evaluate(`(()=>{
     const q=window.formQA;
     q.feedDelays.page=300;
     q.requestCount=q.feedTrace.filter(r=>r.endpoint==='page').length;
     window.scrollTo(0,document.body.scrollHeight);
     window.dispatchEvent(new Event('scroll'));
   })()`);
   await wait("window.formQA.feedTrace.filter(r=>r.endpoint==='page').length>window.formQA.requestCount");
   await evaluate("document.querySelector('[aria-label=\"Refresh Journal\"]').click()");
   await wait("!!window.formQA.anchor('Fixture movement 23')&&document.body.innerText.includes('Journal refreshed')");
   await evaluate("window.scrollTo(0,document.body.scrollHeight);window.dispatchEvent(new Event('scroll'))");
   await wait("!!window.formQA.anchor('Fixture movement 40')");
   await evaluate(`(()=>{
     const keys=[...document.querySelectorAll('[data-journal-row]')].map(e=>e.dataset.journalRow);
     if(keys.length!==new Set(keys).size||keys.filter(k=>/^(activity|journal_entry):/.test(k)).length!==41)throw Error('Missing or duplicated entries after append and refresh');
   })()`);
   await evaluate("window.formQA.switchFeedUser()");
   await wait("!window.formQA.anchor('Fixture movement 23')&&!window.formQA.anchor('Inserted movement')");
 }
 console.log(JSON.stringify({results,social},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();browser.kill();fs.rmSync(profile,{recursive:true,force:true});});

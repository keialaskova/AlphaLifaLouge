const $=id=>document.getElementById(id);let db;try{db=JSON.parse(localStorage.getItem('alpha-garden'))||{}}catch{db={}};if(!db||typeof db!=='object'||Array.isArray(db))db={};const autoBackupKey='alpha-garden-auto-backup';
const cloudConfigKey='alpha-garden-cloud-config',cloudMetaKey='alpha-garden-cloud-sync',cloudLocalChangeKey='alpha-garden-cloud-local-change';
let cloudClient=null,cloudClientConfig='',cloudUser=null,cloudPendingRemote=null,cloudStatusText='Cloud sync is not configured.',cloudStatusNode=null,cloudApplying=false,cloudSyncTimer=null;
const cloudTable='alpha_lifa_user_data';
const save=()=>{
 const serialized=JSON.stringify(db);
 localStorage.setItem('alpha-garden',serialized);
 // Keep a small rolling snapshot when it can fit; never block the primary save.
 if(serialized.length<=700000){
  try{localStorage.setItem(autoBackupKey,JSON.stringify({format:'AlphaLifaLounge-backup',version:1,savedAt:new Date().toISOString(),data:db}))}catch{}
 }
 if(!cloudApplying){
  try{localStorage.setItem(cloudLocalChangeKey,String(Date.now()))}catch{}
  cloudScheduleSync();
 }
};
try{if(!localStorage.getItem(autoBackupKey)){const initial=JSON.stringify(db);if(initial.length<=700000)localStorage.setItem(autoBackupKey,JSON.stringify({format:'AlphaLifaLounge-backup',version:1,savedAt:new Date().toISOString(),data:db}))}}catch{}
const validModes=['Auto','Early Morning','Morning','Afternoon','Evening'];const savedMode=()=>validModes.includes(db.mode)?db.mode:'Auto';const nickname=()=>typeof db.nickname==='string'?db.nickname.trim().slice(0,24):'';const timeMode=()=>{const h=new Date().getHours();return mode==='Auto'?(h>=0&&h<5?'Early Morning':h>=5&&h<12?'Morning':h>=12&&h<18?'Afternoon':'Evening'):mode};const greeting=m=>'Good '+m.toLowerCase()+(nickname()?', '+nickname():'')+'! ♡';let homeCleanup=()=>{},page='Home',mode=savedMode();const tabs=['My Day','My Garden','Journal'],groups={'My Day':['Tasks','Habits','Goals','Planner','Calendar','Schedules','Focus','Finance','Savings','Debt Tracker','Wellness'],'Journal':['Notes','Mood','Memories','Bible'],'My Garden':['Garden','Achievements','Reports'],'More':['Settings','About']};const icons=['🏡','🌱','📖','📅','🌸'];
const characterFiles={
  home_pair_wave:'bubu-dudu-walk-cycle.gif',
  waving_bear:'greeting_wave.gif',
  greeting_wave:'greeting_wave.gif',
  peeking_panda:'standing_smile.gif',
  sleeping_together:'sleeping_together_original.gif',
  tea_together:'reading_garden.gif',
  excited_panda:'goal_celebration.gif',
  holding_hands:'standing_smile.gif',
  costumes:'holding_books.gif',
  heart_bear:'goal_encouragement.gif',
  sparkling_panda:'strawberry_picking.gif',
  holding_books:'holding_books.gif',
  gardening_together:'gardening_together.gif',
  strawberry_picking:'strawberry_picking.gif',
  reading_cozy:'reading_cozy.gif',
  reading_garden:'reading_garden.gif',
  goal_encouragement:'goal_encouragement.gif',
  goal_celebration:'goal_celebration.gif',
  standing_smile:'standing_smile.gif'
};
const characterPath=name=>'./assets/characters/'+(characterFiles[name]||'standing_smile.gif');
// V2.11.6 — local reminders, derived from existing records (no duplicate tasks).
const reminderCategories={routine:'Daily routines',tasks:'Tasks, plans & goals',habits:'Habits',schedules:'Schedules',events:'Calendar & holidays',money:'Payments & savings',garden:'Garden care',bible:'Bible reading',focus:'Focus timer'};
const reminderDefaults={inApp:false,native:false,digest:'08:00',morning:'07:00',afternoon:'13:00',evening:'19:00',bible:'08:00',garden:'08:00',lead:15,categories:Object.fromEntries(Object.keys(reminderCategories).map(k=>[k,true]))};
const reminderRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function validReminderPrefs(v){return reminderRecord(v)&&typeof v.inApp==='boolean'&&typeof v.native==='boolean'&&['digest','morning','afternoon','evening','bible','garden'].every(k=>scheduleTimeValid(v[k]))&&[0,5,10,15,30,60].includes(v.lead)&&reminderRecord(v.categories)&&Object.keys(reminderCategories).every(k=>typeof v.categories[k]==='boolean')}
function validReminderDay(v){return reminderRecord(v)&&validCalendarDate(v.date)&&reminderRecord(v.dismissed)&&reminderRecord(v.snoozed)&&Object.entries(v.dismissed).every(([k,x])=>k.length<=200&&x===true)&&Object.entries(v.snoozed).every(([k,x])=>k.length<=200&&Number.isFinite(x)&&x>=0)}
function reminderPrefs(){return validReminderPrefs(db.reminderPrefs)?db.reminderPrefs:reminderDefaults}
function reminderDay(date=dateKey()){return validReminderDay(db.reminderDay)&&db.reminderDay.date===date?db.reminderDay:{date,dismissed:{},snoozed:{}}}
function reminderCommit(key,value){const old=db[key];db[key]=value;try{save();return true}catch{if(old===undefined)delete db[key];else db[key]=old;reminderMessage='Unable to save reminder settings. Your earlier data is unchanged.';return false}}
function reminderAt(date,time){return new Date(date+'T'+time+':00').getTime()}
function reminderHash(text){let h=2166136261;for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(36)}
function reminderEntries(today=dateKey()){
 const prefs=reminderPrefs(),items=[];
 const add=(id,category,label,target,opts={})=>{if(!prefs.categories[category])return;const due=opts.due??reminderAt(today,prefs.digest);items.push({id,category,label,page:target,due,...opts})};
 const group=(id,cat,rows,label,target,opts={})=>{if(rows.length)add(id,cat,label(rows.length),target,{detail:rows.map(r=>String(r.values?.[0]||'Untitled')).join(' · '),...opts})};
 const n=(count,singular,plural=singular+'s')=>count+' '+(count===1?singular:plural);
 for(const phase of Object.keys(routineTemplates)){
  const missing=routineTemplates[phase].filter((_,i)=>!db.dayRoutines?.[today]?.[phase]?.[i]);
  if(missing.length)add('routine-'+phase,'routine',phase+' routine · '+n(missing.length,'step')+' remaining','My Day',{phase,detail:missing.join(' · '),due:reminderAt(today,prefs[phase.toLowerCase()]),timed:true});
 }
 const tasks=(db.Tasks||[]).filter(t=>!t.done&&(!t.dayKey||t.dayKey===today)),overdue=(db.Tasks||[]).filter(t=>!t.done&&validCalendarDate(t.dayKey)&&t.dayKey<today);
 group('tasks-today','tasks',tasks,c=>n(c,'unfinished task')+' for today','My Day');
 group('tasks-overdue','tasks',overdue,c=>n(c,'overdue task'),'Tasks',{overdue:true});
 group('habits','habits',habitDueList(today).filter(h=>!habitChecked(h,today)),c=>n(c,'unfinished habit')+' for today','Habits');
 group('goals','tasks',(db.Goals||[]).filter(g=>!g.done&&validCalendarDate(g.targetDate)&&g.targetDate<=today),c=>n(c,'goal')+' due or overdue','Goals');
 group('plans','tasks',(db.Planner||[]).filter(p=>!p.done&&p.planDate===today&&!scheduleTimeValid(p.planTime)),c=>n(c,'plan')+' for today','Planner');
 group('plans-overdue','tasks',(db.Planner||[]).filter(p=>!p.done&&validCalendarDate(p.planDate)&&p.planDate<today),c=>n(c,'overdue plan'),'Planner',{overdue:true});
 group('savings','money',savingsRecords().filter(g=>!savingsReached(g)&&validCalendarDate(g.savingsDue)&&g.savingsDue<=today),c=>n(c,'savings target')+' due or overdue','Savings');
 const f=focusState();if(['running','paused'].includes(f.status))add('focus','focus',f.phase+' timer '+f.status,'Focus',{due:0,passive:true});
 // Scheduled activities, timed plans and events use the editable advance notice.
 const timedItem=(kind,item,time,label,target,cat)=>{const id=kind+'-'+reminderHash(JSON.stringify([today,item.values,item.scheduleDate,item.planDate,time,item.id||'']));add(id,cat,label,target,{detail:time?'Starts '+time:'Anytime',due:time?Math.max(reminderAt(today,'00:00'),reminderAt(today,time)-prefs.lead*60000):reminderAt(today,prefs.digest),timed:!!time,start:time?reminderAt(today,time):null,record:{kind,item},recordDate:today})};
 for(const s of scheduleDue(today).filter(s=>!scheduleChecked(s,today)))timedItem('Schedule',s,scheduleStart(s),'Scheduled: '+(s.values[0]||'Activity'),'Schedules','schedules');
 for(const p of (db.Planner||[]).filter(p=>!p.done&&p.planDate===today&&scheduleTimeValid(p.planTime)))timedItem('Plan',p,p.planTime,'Plan: '+p.values[0],'Planner','tasks');
 const debts=debtReminderGroups(today);for(const [key,label] of [['overdue','overdue'],['today','due today'],['soon','due in the next 7 days']])group('debt-'+key,'money',debts[key],c=>n(c,'debt payment')+' '+label,'Debt Tracker',{overdue:key==='overdue'});
 const readyBeds=Array.isArray(db.livingGarden?.plots)?db.livingGarden.plots.filter(p=>p&&p.stage<3&&p.lastWater!==today).length:0;
 if(readyBeds)add('garden','garden',readyBeds+' garden '+(readyBeds===1?'bed is':'beds are')+' ready to water','My Garden',{due:reminderAt(today,prefs.garden),timed:true});
 if(db.bibleReading?.lastReadDate!==today)add('bible','bible','Take a moment for Bible reading','Bible',{due:reminderAt(today,prefs.bible),timed:true});
 for(const h of holidaysFor(today))add('holiday-'+reminderHash(h.name),'events',holidayTypes[h.type]+': '+h.name,'Calendar');
 for(const e of calendarEventsFor(today))timedItem('Event',e,scheduleTimeValid(e.planTime)?e.planTime:'','Today: '+(e.values[0]||'Calendar event'),'Calendar','events');
 return [...new Map(items.map(item=>[item.id,item])).values()];
}
function reminderStatus(item,now=new Date()){const d=reminderDay(dateKey(now));return d.dismissed[item.id]?'dismissed':d.snoozed[item.id]>now.getTime()?'snoozed':item.due>now.getTime()?'later':'ready'}
function homeReminders(){const now=new Date();return reminderEntries(dateKey(now)).filter(i=>!['dismissed','snoozed'].includes(reminderStatus(i,now))).sort((a,b)=>Number(!!b.overdue)-Number(!!a.overdue)||a.due-b.due)}
let reminderBack='Home',reminderView='Today',reminderMessage='',reminderPrefsOpen=false,reminderTickBusy=false;
function openReminderCenter(){reminderBack=page==='My Day'?'My Day':'Home';reminderView='Today';reminderPrefsOpen=false;reminderMessage='';go('Reminders')}
function reminderOpen(i){if(i.record)return syncOpen({...i.record},i.recordDate);if(i.phase){go('My Day');dayPhase=i.phase;render();return}go(i.page)}
function reminderChange(id,action,now=new Date()){
 const state=reminderDay(dateKey(now)),dismissed={...state.dismissed},snoozed={...state.snoozed};
 delete dismissed[id];delete snoozed[id];if(action==='dismiss')dismissed[id]=true;if(action==='snooze')snoozed[id]=now.getTime()+30*60000;
 const ok=reminderCommit('reminderDay',{date:dateKey(now),dismissed,snoozed});if(ok)reminderMessage=action==='dismiss'?'Reminder hidden for today.':action==='snooze'?'Snoozed for 30 minutes.':'Reminder restored.';return ok
}
function reminderUpcoming(today=dateKey()){
 const result=[],kinds={Task:'tasks',Plan:'tasks',Goal:'tasks',Schedule:'schedules',Event:'events',Holiday:'events',Debt:'money',Savings:'money'},prefs=reminderPrefs();
 for(let i=1;i<=7;i++){const key=habitShift(today,i);for(const r of syncRows(key)){if(r.done||!kinds[r.kind]||!prefs.categories[kinds[r.kind]])continue;result.push({date:key,row:r,label:String(r.item.values[0]||r.kind),detail:syncLabel(r,key)})}}
 return result
}
function reminderPermission(){return typeof Notification==='undefined'||typeof Notification.requestPermission!=='function'?'unsupported':Notification.permission}
async function reminderNativeSend(title,body,tag){
 if(reminderPermission()!=='granted'||!navigator.serviceWorker?.getRegistration)return false;
 try{const reg=await navigator.serviceWorker.getRegistration();if(!reg?.showNotification)return false;await reg.showNotification(title,{body,tag,icon:'assets/icons/app-192.png',data:{reminders:true}});return true}catch{return false}
}
function reminderToast(items,body){
 const old=$('reminder-toast');old?.remove();const toast=el('section',null,'reminder-toast');toast.id='reminder-toast';toast.setAttribute('role','status');toast.append(el('strong','🌸 '+(nickname()?nickname()+', your':'Your')+' garden reminders'),el('p',body||items.slice(0,2).map(i=>i.label).join(' · ')+(items.length>2?' · +'+(items.length-2)+' more':'')));
 const actions=el('div',null,'reminder-actions');actions.append(btn('View reminders',()=>{toast.remove();openReminderCenter()},'day-wood'),btn('Dismiss',()=>toast.remove(),'journal-small'));toast.append(actions);document.body.append(toast)
}
const reminderDeliveryKey='alpha-reminder-delivery';
function reminderDelivery(date){try{const r=JSON.parse(localStorage.getItem(reminderDeliveryKey)||'null');if(r?.date===date&&reminderRecord(r.sent))return r.sent}catch{}return {}}
let reminderMemoryDelivery={date:'',sent:{}};
async function reminderTick(now=new Date()){
 const prefs=reminderPrefs();if(reminderTickBusy||(!prefs.inApp&&!prefs.native))return;
 const date=dateKey(now),ms=now.getTime(),state=reminderDay(date);if(reminderMemoryDelivery.date!==date)reminderMemoryDelivery={date,sent:{}};
 const sent={...reminderMemoryDelivery.sent,...reminderDelivery(date)};
 const due=reminderEntries(date).filter(i=>!i.passive&&reminderStatus(i,now)==='ready'&&(!i.start||ms<=i.start+30*60000||state.snoozed[i.id]));
 const pending=due.filter(i=>!sent[i.id+'@'+(state.snoozed[i.id]||0)]);if(!pending.length)return;
 reminderTickBusy=true;
 // Record before sending, to avoid repeated alerts on a reload. Persist only this date.
 for(const i of pending)sent[i.id+'@'+(state.snoozed[i.id]||0)]=true;
 reminderMemoryDelivery.sent=sent;try{localStorage.setItem(reminderDeliveryKey,JSON.stringify({date,sent}))}catch{}
 try{
  if(prefs.inApp)reminderToast(pending);
  if(prefs.native){const ok=await reminderNativeSend('AlphaLifaLounge 🌸',pending.length+' reminder'+(pending.length===1?' is':'s are')+' ready. Open your garden to view.','alpha-reminders-'+date);if(!ok&&!prefs.inApp)reminderToast(pending,'Your browser could not display a device notification. View your reminders here.')}
 }finally{reminderTickBusy=false}
}
function reminderFocusFinished(phase,finishedAt,now){
 const p=reminderPrefs();if(!p.categories.focus||(!p.inApp&&!p.native)||now-finishedAt>30*60000)return;
 const message=phase==='Focus'?'Your focus session is complete. Time for a break!':'Your break is complete. Ready to focus?';
 if(p.inApp)reminderToast([],message);
 if(p.native)void reminderNativeSend('AlphaLifaLounge 🌸',message,'alpha-focus-complete').then(ok=>{if(!ok&&!p.inApp)reminderToast([],message)});
}
function reminderSettingsPanel(){
 const prefs=reminderPrefs(),panel=el('section',null,'day-paper reminder-panel reminder-settings');
 panel.append(el('h2','Notification preferences'),el('p','Reminders follow your device’s local date and time. Timed alerts require the app to be open and running; browsers may suspend background tabs.','journal-note'));
 const form=el('form',null,'reminder-form'),draft={...prefs,categories:{...prefs.categories}},check=(label,checked)=>{const wrap=el('label',null,'reminder-check'),i=el('input');i.type='checkbox';i.checked=checked;i.setAttribute('aria-label',label);wrap.append(i,el('span',label));return [wrap,i]};
 const [appLabel,app]=check('Show in-app alerts',prefs.inApp),[nativeLabel,native]=check('Show device notifications',prefs.native);native.disabled=reminderPermission()!=='granted';
 const perm=el('p','Device permission: '+reminderPermission(),'journal-note');perm.setAttribute('role','status');
 const enable=btn('Allow device notifications',async()=>{try{const permission=await Notification.requestPermission();perm.textContent='Device permission: '+permission;native.disabled=permission!=='granted';if(permission==='granted')native.checked=true;else native.checked=false}catch{perm.textContent='Device permission is unavailable in this browser.'}},'journal-small');enable.type='button';enable.disabled=reminderPermission()==='unsupported'||reminderPermission()==='granted'||reminderPermission()==='denied';
 const test=btn('Send test alert',async()=>{const ok=await reminderNativeSend('AlphaLifaLounge 🌸','This is your test notification.','alpha-test');reminderToast([],ok?'Test device notification requested successfully.':'In-app test works. Device notification is unavailable or permission is not granted.')},'journal-small');test.type='button';
 const deviceControls=el('div',null,'reminder-actions');deviceControls.append(enable,test);form.append(appLabel,nativeLabel,perm,deviceControls);
 if(reminderPermission()==='denied')form.append(el('small','To enable device notifications, change this site’s permission in your browser settings.','journal-note'));
 const times=el('div',null,'reminder-times'),inputs={};
 for(const [k,label] of [['digest','Daily agenda'],['morning','Morning routine'],['afternoon','Afternoon routine'],['evening','Evening routine'],['bible','Bible reading'],['garden','Garden care']]){const l=el('label',label),i=el('input');i.type='time';i.required=true;i.value=prefs[k];i.setAttribute('aria-label',label+' reminder time');inputs[k]=i;l.append(i);times.append(l)}
 const leadLabel=el('label','Before timed activities'),lead=el('select');lead.setAttribute('aria-label','Advance reminder minutes');for(const n of [0,5,10,15,30,60]){const o=el('option',n===0?'At start time':n+' minutes');o.value=String(n);lead.append(o)}lead.value=String(prefs.lead);leadLabel.append(lead);times.append(leadLabel);form.append(times,el('h3','Reminder categories'));
 const cats=el('div',null,'reminder-categories'),fields={};for(const [k,label] of Object.entries(reminderCategories)){const [wrap,i]=check(label,prefs.categories[k]);fields[k]=i;cats.append(wrap)}form.append(cats);
 const submit=el('button','Save reminder preferences','journal-primary');submit.type='submit';form.append(submit);
 form.onsubmit=e=>{e.preventDefault();for(const k of Object.keys(inputs))draft[k]=inputs[k].value;draft.inApp=app.checked;draft.native=native.checked&&reminderPermission()==='granted';draft.lead=Number(lead.value);for(const k of Object.keys(fields))draft.categories[k]=fields[k].checked;if(!validReminderPrefs(draft)){reminderMessage='Check the reminder times and preferences.';render();return}if(reminderCommit('reminderPrefs',draft))reminderMessage='Reminder preferences saved.';render();void reminderTick()};
 panel.append(form);return panel
}
function renderReminders(){
 const now=new Date(),today=dateKey(now),items=reminderEntries(today),root=$('content');
 const summary=el('section',null,'day-paper reminder-panel reminder-summary'),ready=items.filter(i=>reminderStatus(i,now)==='ready').length,hidden=items.filter(i=>['snoozed','dismissed'].includes(reminderStatus(i,now))).length;
 const art=el('img');art.src='assets/characters/my-day-picnic.webp';art.alt='Bubu and Dudu enjoying a picnic';if(matchMedia('(prefers-reduced-motion: reduce)').matches)art.src='assets/characters/my-day-picnic-still.png';
 const stats=el('div',null,'reminder-summary-copy');stats.append(el('span','Today · '+journalDate(today),'day-ribbon'),el('strong',String(ready)+' ready'),el('p',items.length-hidden-ready+' upcoming today · '+hidden+' hidden','journal-note'));summary.append(art,stats);root.append(summary);
 const settings=el('section',null,'day-paper reminder-panel'),toggle=btn(reminderPrefsOpen?'Hide notification preferences ▴':'Notification preferences ▾',()=>{reminderPrefsOpen=!reminderPrefsOpen;render()},'day-wood');toggle.setAttribute('aria-expanded',String(reminderPrefsOpen));settings.append(toggle);root.append(settings);if(reminderPrefsOpen)root.append(reminderSettingsPanel());
 const panel=el('section',null,'day-paper reminder-panel');const header=el('div',null,'reminder-heading');header.append(el('h2','Reminder Center'),btn('Refresh',()=>render(),'journal-small'));panel.append(header);
 const nav=el('div',null,'reminder-tabs');for(const v of ['Today','Next 7 days','Hidden today']){const b=btn(v,()=>{reminderView=v;reminderMessage='';render()},'journal-small');b.setAttribute('aria-pressed',String(reminderView===v));nav.append(b)}panel.append(nav);
 if(reminderMessage){const status=el('p',reminderMessage,'journal-status');status.setAttribute('role','status');panel.append(status)}
 if(reminderView==='Next 7 days'){
  const upcoming=reminderUpcoming(today);if(!upcoming.length)panel.append(el('p','No upcoming deadlines or events in the next seven days.','journal-note'));let day='';for(const i of upcoming){if(day!==i.date){day=i.date;panel.append(el('h3',plannerDateLabel(day)))}const row=el('div',null,'reminder-row'),words=el('div',null,'reminder-copy');words.append(el('strong',i.label),el('small',i.detail,'journal-note'));row.append(words,btn('Open ›',()=>syncOpen(i.row,i.date),'journal-small'));panel.append(row)}
 }else{
  const list=items.filter(i=>reminderView==='Hidden today'?['snoozed','dismissed'].includes(reminderStatus(i,now)):!['snoozed','dismissed'].includes(reminderStatus(i,now))).sort((a,b)=>Number(!!b.overdue)-Number(!!a.overdue)||a.due-b.due);
  if(!list.length)panel.append(el('p',reminderView==='Hidden today'?'No hidden reminders.':'You’re all caught up for today. ♡','journal-note'));
  for(const i of list){const row=el('article',null,'reminder-row'),words=el('div',null,'reminder-copy'),status=reminderStatus(i,now),when=i.passive?'In progress':i.overdue?'Overdue':status==='dismissed'?'Hidden today':status==='snoozed'?'Snoozed until '+new Date(reminderDay(today).snoozed[i.id]).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):status==='later'?'Alert at '+new Date(i.due).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'Ready';
   words.append(el('small',reminderCategories[i.category]+' · '+when,'reminder-meta'),el('strong',i.label));if(i.detail)words.append(el('p',i.detail,'journal-note'));const actions=el('div',null,'reminder-actions');actions.append(btn('Open ›',()=>reminderOpen(i),'journal-small'));
   if(['dismissed','snoozed'].includes(status))actions.append(btn('Restore',()=>{reminderChange(i.id,'restore');render()},'journal-small'));else actions.append(btn('Snooze 30m',()=>{reminderChange(i.id,'snooze');render()},'journal-small'),btn('Hide today',()=>{reminderChange(i.id,'dismiss');render()},'journal-small'));
   row.append(words,actions);panel.append(row)}
 }
 root.append(panel);
}

function validateBackup(raw){
 if(raw?.format==='AlphaLifaLounge-backup'&&raw.version!==1)throw Error('Unsupported backup version.');
 const obj=raw&&raw.format==='AlphaLifaLounge-backup'?raw.data:raw;
 const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(!record(obj)||Object.keys(obj).length===0)throw Error('Invalid or empty backup.');
 const backupFinanceAccounts=[...financeAccounts,...(Array.isArray(obj.financeCustomAccounts)?obj.financeCustomAccounts.filter(a=>record(a)&&typeof a.name==='string').map(a=>a.name):[])];
 const pending=[[obj,0]];while(pending.length){const [value,depth]=pending.pop();if(depth>40)throw Error('Backup structure is too deeply nested.');for(const [k,v] of Object.entries(value)){if(k==='__proto__'||k==='prototype'||k==='constructor')throw Error('Invalid backup property.');if(v&&typeof v==='object')pending.push([v,depth+1])}}
 if(['skipHomeWalk','homeReminders'].some(k=>obj[k]!==undefined&&typeof obj[k]!=='boolean'))throw Error('Invalid profile preferences.');
 if(obj.gardenRewardSeq!==undefined&&(!Number.isSafeInteger(obj.gardenRewardSeq)||obj.gardenRewardSeq<0))throw Error('Invalid garden reward sequence.');
 if(obj.Memories?.some(e=>e.private!==undefined&&typeof e.private!=='boolean'))throw Error('Invalid private memory setting.');
 if(obj.characterStyle!==undefined&&(!record(obj.characterStyle)||Object.entries(obj.characterStyle).some(([k,v])=>!['bubuOutfit','duduOutfit','bubuAccessory','duduAccessory','accessory','season'].includes(k)||typeof v!=='string'||v.length>32)||(obj.characterStyle.bubuOutfit!==undefined&&!characterOutfits.some(x=>x.id===obj.characterStyle.bubuOutfit))||(obj.characterStyle.duduOutfit!==undefined&&!characterOutfits.some(x=>x.id===obj.characterStyle.duduOutfit))||(obj.characterStyle.accessory!==undefined&&!characterAccessories.some(x=>x.id===obj.characterStyle.accessory))||(obj.characterStyle.bubuAccessory!==undefined&&!characterAccessories.some(x=>x.id===obj.characterStyle.bubuAccessory))||(obj.characterStyle.duduAccessory!==undefined&&!characterAccessories.some(x=>x.id===obj.characterStyle.duduAccessory))||(obj.characterStyle.season!==undefined&&!characterSeasons.some(x=>x.id===obj.characterStyle.season))))throw Error('Invalid character customization settings.');

 if(obj.focusSequence!==undefined&&(!Number.isSafeInteger(obj.focusSequence)||obj.focusSequence<0))throw Error('Invalid focus sequence.');
 if(obj.nickname!==undefined&&typeof obj.nickname!=='string')throw Error('Invalid nickname.');
 if(obj.mode!==undefined&&!validModes.includes(obj.mode))throw Error('Invalid garden mode.');
 for(const k of [...groups['My Day'],...groups.Journal,'Journal']){
  if(k==='Focus')continue;
  if(obj[k]!==undefined&&(!Array.isArray(obj[k])||obj[k].some(e=>!record(e)||!Array.isArray(e.values)||e.values.some(v=>typeof v!=='string'&&typeof v!=='number'))))throw Error('Invalid '+k+' entries.');
 }
 for(const k of ['Journal','Notes','Memories','Bible'])if(obj[k]?.some(e=>(e.category!==undefined&&(typeof e.category!=='string'||(e.category&&!journalCategories[k].includes(e.category))))||(e.prayer!==undefined&&typeof e.prayer!=='string')||(e.photo!==undefined&&e.photo!==''&&(typeof e.photo!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(e.photo)||e.photo.length>450000))))throw Error('Invalid journal entry details.');
 if(obj.reminderPrefs!==undefined&&!validReminderPrefs(obj.reminderPrefs))throw Error('Invalid reminder preferences.');
 if(obj.reminderDay!==undefined&&!validReminderDay(obj.reminderDay))throw Error('Invalid reminder history.');
 if(obj.bibleReading!==undefined&&!bibleValidState(obj.bibleReading))throw Error('Invalid Bible reading data.');
 if(obj.Bible?.some(e=>e.prayerAnswered!==undefined&&typeof e.prayerAnswered!=='boolean'))throw Error('Invalid prayer status.');
 if(obj.Habits?.some(h=>(h.history!==undefined&&(!record(h.history)||Object.entries(h.history).some(([d,v])=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||typeof v!=='boolean')))||(h.schedules!==undefined&&(!Array.isArray(h.schedules)||h.schedules.some(x=>!record(x)||typeof x.from!=='string'||!Array.isArray(x.days)||!x.days.length||x.days.some(d=>!Number.isInteger(d)||d<0||d>6))))))throw Error('Invalid habit history or schedule.');
 if(obj.Habits?.some(h=>h.pauses!==undefined&&(!Array.isArray(h.pauses)||h.pauses.some(p=>!record(p)||typeof p.from!=='string'||(p.until!==undefined&&typeof p.until!=='string')))))throw Error('Invalid habit archive history.');
 if(obj.Goals?.some(g=>g.milestones!==undefined&&(!Array.isArray(g.milestones)||g.milestones.some(m=>!record(m)||typeof m.title!=='string'||typeof m.done!=='boolean'))))throw Error('Invalid goal milestones.');
 if(obj.Schedules?.some(s=>(s.scheduleHistory!==undefined&&(!record(s.scheduleHistory)||Object.entries(s.scheduleHistory).some(([d,v])=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||typeof v!=='boolean')))||(s.scheduleDays!==undefined&&(!Array.isArray(s.scheduleDays)||s.scheduleDays.some(d=>!Number.isInteger(d)||d<0||d>6)))||(s.scheduleDate!==undefined&&typeof s.scheduleDate!=='string')||(s.scheduleEndDate!==undefined&&typeof s.scheduleEndDate!=='string')))throw Error('Invalid schedule history or dates.');
 if(obj.focusHistory!==undefined&&(!Array.isArray(obj.focusHistory)||obj.focusHistory.some(h=>!record(h)||typeof h.id!=='string'||typeof h.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(h.date)||typeof h.finishedAt!=='string'||!Number.isFinite(Date.parse(h.finishedAt))||!Number.isFinite(h.minutes)||h.minutes<1||h.minutes>180||typeof h.label!=='string')))throw Error('Invalid focus history.');
 if(obj.focusTimer!==undefined&&!record(obj.focusTimer))throw Error('Invalid focus timer.');
 if(obj.focusSettings!==undefined&&!record(obj.focusSettings))throw Error('Invalid focus settings.');
 if(obj.Calendar?.some(e=>(e.repeatRule!==undefined&&!['Once','Daily','Weekly','Monthly','Yearly'].includes(e.repeatRule))||(e.repeatUntil!==undefined&&e.repeatUntil!==''&&(!validCalendarDate(e.repeatUntil)||validCalendarDate(e.values?.[1])&&e.repeatUntil<e.values[1]))||(e.planTime!==undefined&&e.planTime!==''&&!scheduleTimeValid(e.planTime))||(e.sourceUid!==undefined&&(typeof e.sourceUid!=='string'||e.sourceUid.length>180))))throw Error('Invalid calendar recurrence data.');
 if(obj.Finance?.some(r=>(r.amountCents!==undefined&&(!Number.isSafeInteger(r.amountCents)||r.amountCents<0||r.amountCents>financeLimit))||(r.financeType!==undefined&&!['Income','Expense','Transfer'].includes(r.financeType))||(r.financeDate!==undefined&&!validCalendarDate(r.financeDate))))throw Error('Invalid finance transaction.');
 if(obj.Finance?.some(r=>r.financeType==='Transfer'&&(!Number.isSafeInteger(r.amountCents)||r.amountCents<=0||r.amountCents>financeLimit||!validCalendarDate(r.financeDate)||!backupFinanceAccounts.includes(r.financeFrom)||!backupFinanceAccounts.includes(r.financeTo)||r.financeFrom===r.financeTo)))throw Error('Invalid finance transfer.');
 if(obj.financeOpening!==undefined&&(!record(obj.financeOpening)||Object.entries(obj.financeOpening).some(([k,v])=>!backupFinanceAccounts.includes(k)||!Number.isSafeInteger(v)||v<0||v>financeLimit)))throw Error('Invalid starting balances.');
 if(obj.financeCustomAccounts!==undefined&&(!Array.isArray(obj.financeCustomAccounts)||obj.financeCustomAccounts.length>30||obj.financeCustomAccounts.some(a=>!record(a)||typeof a.name!=='string'||!a.name.trim()||a.name.length>32||!['Bank','E-wallet'].includes(a.kind))||new Set(obj.financeCustomAccounts.map(a=>a.name.trim().toLowerCase())).size!==obj.financeCustomAccounts.length||obj.financeCustomAccounts.some(a=>financeAccounts.some(k=>k.toLowerCase()===a.name.trim().toLowerCase()))))throw Error('Invalid custom finance accounts.');
 if(obj.Finance?.some(r=>r.feeCents!==undefined&&(!Number.isSafeInteger(r.feeCents)||r.feeCents<0||r.feeCents>financeLimit)))throw Error('Invalid transfer fee.');
 if(obj.financeReconciliations!==undefined&&(!record(obj.financeReconciliations)||Object.entries(obj.financeReconciliations).some(([k,v])=>!backupFinanceAccounts.includes(k)||!record(v)||!validCalendarDate(v.date)||!Number.isSafeInteger(v.actualCents)||v.actualCents<0||v.actualCents>financeLimit||!Number.isSafeInteger(v.calculatedCents)||v.calculatedCents<0||v.calculatedCents>financeLimit)))throw Error('Invalid account reconciliation.');

 if(obj.financeBudgets!==undefined&&(!record(obj.financeBudgets)||Object.entries(obj.financeBudgets).some(([m,v])=>!validCalendarDate(m+'-01')||!Number.isSafeInteger(v)||v<=0||v>financeLimit)))throw Error('Invalid finance budgets.');
 if(obj.Savings?.some(g=>(g.savingsOpening!==undefined&&(!Number.isSafeInteger(g.savingsOpening)||g.savingsOpening<0||g.savingsOpening>financeLimit))||(g.savingsTarget!==undefined&&(!Number.isSafeInteger(g.savingsTarget)||g.savingsTarget<=0||g.savingsTarget>financeLimit))||(g.savingsDue!==undefined&&g.savingsDue!==''&&!validCalendarDate(g.savingsDue))||(g.savingsEntries!==undefined&&(!Array.isArray(g.savingsEntries)||g.savingsEntries.some(e=>!record(e)||typeof e.note!=='string')||!savingsValidLedger(savingsOpening(g),g.savingsEntries)))))throw Error('Invalid savings goal or activity.');
 if(obj['Debt Tracker']?.some(g=>(g.debtOpening!==undefined&&(!Number.isSafeInteger(g.debtOpening)||g.debtOpening<0||g.debtOpening>financeLimit))||(g.debtDue!==undefined&&g.debtDue!==''&&!validCalendarDate(g.debtDue))||(g.debtEntries!==undefined&&(!Array.isArray(g.debtEntries)||g.debtEntries.some(e=>!record(e)||typeof e.note!=='string')||!debtValidLedger(debtOpening(g),g.debtEntries)))))throw Error('Invalid debt or payment history.');
 for(const g of obj['Debt Tracker']||[])if(g.debtMonths!==undefined&&(!termValid(g)||g.debtDue!==(debtNext(g)?.date||'')))throw Error('Invalid debt installment schedule.');
 if(obj.wellnessDays!==undefined&&(!record(obj.wellnessDays)||Object.entries(obj.wellnessDays).some(([k,v])=>!validCalendarDate(k)||!record(v)||(v.energy!==undefined&&!wellnessEnergy.includes(v.energy))||(v.sleep!==undefined&&(typeof v.sleep!=='number'||!Number.isFinite(v.sleep)||v.sleep<0||v.sleep>24))||(v.water!==undefined&&(!Number.isInteger(v.water)||v.water<0||v.water>100))||(v.movement!==undefined&&(!Number.isInteger(v.movement)||v.movement<0||v.movement>1440))||(v.note!==undefined&&typeof v.note!=='string'))))throw Error('Invalid wellness check-in.');
 if(obj.Wellness?.some(a=>(a.wellnessStart!==undefined&&!validCalendarDate(a.wellnessStart))||(a.wellnessHistory!==undefined&&(!record(a.wellnessHistory)||Object.entries(a.wellnessHistory).some(([d,v])=>!validCalendarDate(d)||typeof v!=='boolean')))))throw Error('Invalid wellness activity history.');
 if(obj.Planner?.some(p=>(p.planDate!==undefined&&typeof p.planDate!=='string')||(p.planTime!==undefined&&typeof p.planTime!=='string')||(p.priority!==undefined&&typeof p.priority!=='string')))throw Error('Invalid planner dates or priority.');
 for(const k of ['attendance','dayRoutines','dayGoals','livingGarden','gardenRewards'])if(obj[k]!==undefined&&!record(obj[k]))throw Error('Invalid '+k+' data.');
 for(const k of ['attendance','dayGoals','dayRoutines'])if(obj[k]&&Object.values(obj[k]).some(v=>!record(v)))throw Error('Invalid '+k+' dates.');
 if(obj.dayRoutines&&Object.values(obj.dayRoutines).some(v=>Object.values(v).some(phase=>!record(phase))))throw Error('Invalid daily routine.');
 if(obj.livingGarden?.plots!==undefined&&(!Array.isArray(obj.livingGarden.plots)||obj.livingGarden.plots.length!==6||obj.livingGarden.plots.some(x=>x!==null&&(!record(x)||typeof x.type!=='string'||![1,2,3].includes(x.stage)))))throw Error('Invalid garden plots.');
 if(obj.livingGarden?.decor!==undefined&&(!Array.isArray(obj.livingGarden.decor)||obj.livingGarden.decor.some(x=>!['bench','lantern'].includes(x))))throw Error('Invalid garden decorations.');
 if(obj.livingGarden?.unlocked!==undefined&&(!Array.isArray(obj.livingGarden.unlocked)||obj.livingGarden.unlocked.some(x=>!['bench','lantern'].includes(x))))throw Error('Invalid garden unlocks.');
 if(obj.livingGarden?.harvested!==undefined&&(!record(obj.livingGarden.harvested)||Object.entries(obj.livingGarden.harvested).some(([k,v])=>!['pink','daisy','lavender'].includes(k)||!Number.isSafeInteger(v)||v<0)))throw Error('Invalid garden flower collection.');
 if(obj.livingGarden&&['earned','spent'].some(k=>obj.livingGarden[k]!==undefined&&(!Number.isSafeInteger(obj.livingGarden[k])||obj.livingGarden[k]<0)))throw Error('Invalid garden seed totals.');
 if(!Object.keys(obj).some(k=>['toolFavorites','nickname','mode','skipHomeWalk','homeReminders','Journal','livingGarden','dayRoutines','dayGoals','attendance','gardenRewards','gardenRewardSeq','focus','focusHistory','focusTimer','focusSettings','financeBudgets','financeOpening','wellnessDays','bibleReading','reminderPrefs','reminderDay','gardenWatered','energy','sleep',...groups['My Day'],...groups.Journal].includes(k)))throw Error('Not an AlphaLifaLounge backup.');
 return obj;
}
function setCharacter(img,name){
  img.onerror=()=>{img.onerror=null;img.src='./assets/characters/standing_smile.gif'};
  img.src=characterPath(name);
}
const el=(tag,text,cls)=>{let e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};function btn(text,fn,cls){let b=el('button',text,cls);b.onclick=fn;return b}function go(p){loungeRoutine=false;if(p!==page){journalAll=false;reflectionList=false;readingFocus=false;newEntryPage='';expandedGoal=null;syncBackContext=null;dayAgendaOpen=false;if(p==='Wellness'){wellnessBack=['Home','Everyday Tools'].includes(page)?page:'My Day';wellnessDate=dateKey();wellnessDraft=null;wellnessActivityEdit=null;wellnessActivityDraft='';wellnessMessage='';wellnessMessageAt='checkin'}if(p==='Debt Tracker'){debtBack=['Home','Everyday Tools','Calendar','Planner','Finance'].includes(page)?page:'My Day';debtSelected=null;debtEdit=null;debtDraft=null;debtTxEdit=null;debtTxDraft=null;debtMessage='';debtMessageAt='goal';debtFilter='All'}if(p==='Savings'){savingsBack=['Home','Everyday Tools','Finance'].includes(page)?page:'My Day';savingsSelected=null;savingsEdit=null;savingsDraft=null;savingsTxEdit=null;savingsTxDraft=null;savingsMessage='';savingsFilter='All'}if(p==='Finance'){financeBack=['Home','Everyday Tools'].includes(page)?page:'My Day';financeMonth=dateKey().slice(0,7);financeScope='Month';financeFilter='All';financeEdit=null;financeDraft=null;financeMessage='';financeView='Overview';financeEditorReturn='Overview';financeSearch='';financeWalletOpen='';financeHistoryAccount='All'}if(p==='Focus')focusBack=['Home','Everyday Tools'].includes(page)?page:'My Day';if(p==='Schedules'){scheduleBack=['Planner','Calendar','Home','Everyday Tools'].includes(page)?page:'My Day';if(page==='Planner')scheduleDate=plannerDate||dateKey();else if(page==='Calendar')scheduleDate=calendarDate||dateKey();else{scheduleDate=dateKey();scheduleView='Day'}scheduleEdit=null;scheduleDraft=null;scheduleMessage=''}plannerEdit=null;plannerDraft=null;plannerMessage='';if(p==='Planner'&&!((page==='Tasks'&&taskBack==='Planner')||(page==='Calendar'&&calendarBack==='Planner')||(page==='Schedules'&&scheduleBack==='Planner')||(page==='Debt Tracker'&&debtBack==='Planner'))){plannerBack=page==='Home'?'Home':page==='Everyday Tools'?'Everyday Tools':'My Day';if(page==='Home'||page==='My Day'){plannerDate=dateKey();plannerView='Day'}}if(p==='Calendar'){calendarFilter='All entries';if(page==='Debt Tracker'&&debtBack==='Calendar'){}else if(page==='Schedules'&&scheduleBack==='Calendar'){calendarDate=scheduleDate;}else{calendarBack=page==='Planner'?'Planner':page==='Home'?'Home':page==='Everyday Tools'?'Everyday Tools':'My Day';if(page!=='Planner')calendarDate=dateKey();}calendarEdit=null;calendarDraft=null;calendarMessage='';}goalEdit=null;goalDraft=null;goalMilestoneEdit=null;goalMessage='';goalFilter='All';if(p==='Goals')goalBack=page==='Home'?'Home':page==='Everyday Tools'?'Everyday Tools':'My Day';habitEdit=null;habitDraft=null;habitMessage='';habitView='Active';if(p==='Habits')habitBack=page==='Home'?'Home':page==='Everyday Tools'?'Everyday Tools':'My Day';taskEdit=null;taskDraft=null;taskMessage='';taskFilter='Today';if(p==='Tasks')taskBack=page==='Planner'?'Planner':page==='Home'?'Home':page==='Everyday Tools'?'Everyday Tools':'My Day';dayEditing=null;dayDraft='';dayScheduleOpen=false;dayHistoryOpen=false;dayMessage='';dayCelebrating=false;window.clearTimeout(dayCelebrationTimer);journalEditor=null;journalMessage='';journalSavedOnly=false;journalMoodChoice='';journalMoodDraft=null;journalMoodDate=dateKey();journalFilterOpen=false;journalQuery='';journalCategoryFilter='All';journalSort='Newest';journalExpanded=null;journalCelebrating=false;if(p!=='Settings'&&page!=='Settings'&&p!=='Reminders'&&page!=='Reminders')journalSettingsReturn='';}dayToolReturn=page==='Everyday Tools'&&groups['My Day'].includes(p)?p:null;if(p==='Home'){journalSettingsReturn='';dayPhase=null;settingsFromDay=false;settingsFromGarden=false;gardenPanel='';}page=p;render();window.scrollTo(0,0)}function card(title,wide=false){let c=el('article',null,'card'+(wide?' wide':''));let iconMap={Tasks:'checklist',Habits:'sprout',Memories:'gallery',Journal:'book',Calendar:'calendar',Goals:'trophy',Settings:'settings',Finance:'star_button',Wellness:'heart_button',Notes:'panda_memo',Focus:'star', 'My Garden':'flower_patch'};if(iconMap[title]){let im=el('img');im.className='card-icon';im.src='assets/icons/'+iconMap[title]+'.png';im.alt='';c.append(im)}c.append(el('h2',title));$('content').append(c);return c}function linkCard(c,p){c.classList.add('clickable');c.tabIndex=0;c.setAttribute('role','button');c.onclick=()=>go(p);c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go(p)}};return c}function list(p){return db[p]||(db[p]=[])}function add(p,fields){let c=card('Add '+p.toLowerCase(),true),f=el('form'),inputs=fields.map(([label,type])=>{let i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='number')i.step='any';i.placeholder=label;i.setAttribute('aria-label',label);i.required=true;f.append(i);return i});let b=el('button','Add','primary');f.append(b);f.onsubmit=e=>{e.preventDefault();list(p).push({values:inputs.map(i=>i.value),done:false});save();render()};c.append(f);let l=card(p,true);list(p).forEach((item,index)=>{let r=el('div',null,'line');if(['Tasks','Habits','Goals','Schedules','Wellness','Bible'].includes(p)){let ch=el('input');ch.type='checkbox';ch.checked=item.done;ch.setAttribute('aria-label','Complete '+item.values[0]);ch.onchange=()=>{if(['Tasks','Habits','Goals'].includes(p))gardenSyncRewards();item.done=ch.checked;if(['Tasks','Habits','Goals'].includes(p))gardenSyncRewards();save();render()};r.append(ch)}r.append(el('span',item.values.join(' · ')));r.append(btn('Delete',()=>{if(confirm('Delete this entry?')){list(p).splice(index,1);save();render()}}));l.append(r)});if(!list(p).length)l.append(el('p','Nothing here yet. Start with a little step.'))}// V2.9.2: My Day dashboard, independent of home animation and settings.
let dayPhase=null,dayToolReturn=null,dayEditing=null,dayDraft='',dayScheduleOpen=false,dayHistoryOpen=false,dayMessage='',dayCelebrating=false,dayCelebrationTimer=null;
const routineTemplates={
 Morning:['Wake up and stretch','Drink a glass of water','Plan my day','Enjoy a nourishing breakfast'],
 Afternoon:['Play or do a fun activity','Read or learn something new','Explore or be creative','Stay active and refreshed'],
 Evening:['Reflect on my day','Prepare for tomorrow','Take a quiet moment','Rest and unwind']
};
const dailyGoalTemplates=['Complete my tasks','Take care of myself','Make today meaningful'];
function dateKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dayTaskVisible(t,today,phase){return !t.dayKey||(t.dayKey===today&&(!t.period||t.period===phase))}
function dayCommit(action,message=''){
 const previous=JSON.stringify(db);let gained=0;
 try{gardenSyncRewards();const before=gardenState().earned;action();gardenSyncRewards();gained=gardenState().earned-before;save()}
 catch{db=JSON.parse(previous);dayMessage='Unable to save. Your previous data was kept.';render();return false}
 dayMessage=gained>0?'🌱 '+gained+' seed'+(gained===1?'':'s')+' earned! '+message:message;
 if(gained>0){dayCelebrating=true;window.clearTimeout(dayCelebrationTimer);dayCelebrationTimer=setTimeout(()=>{dayCelebrating=false;if(page==='My Day'&&!document.querySelector('dialog[open]')&&!dayEditing&&!dayScheduleOpen&&!dayDraft)render()},2200)}
 render();return true;
}
let cozyExpanded=false,cozyMode='';
function renderMyDay(m){
 if(cozyMode&&cozyMode!==m&&!dayDraft&&!dayEditing&&!dayScheduleOpen)dayPhase=null;
 cozyMode=m;
 const root=$('content'), requestedPhase=dayPhase||m;
 // My Day has three routine templates. The app's automatic Early Morning mode
 // (12:00 AM–4:59 AM) must use the Morning routine instead of an undefined template.
 const phase=['Morning','Afternoon','Evening'].includes(requestedPhase)?requestedPhase:
  (requestedPhase==='Early Morning'?'Morning':'Morning');
 dayPhase=phase;
 const today=dateKey(),widgets=dashboardWidgetState();
 const daily=(db.dayRoutines||(db.dayRoutines={}))[today]||((db.dayRoutines[today])={});
 const done=daily[phase]||(daily[phase]={});
 const goals=(db.dayGoals||(db.dayGoals={}))[today]||(db.dayGoals[today]={});
 document.body.dataset.dayPhase=phase;
 const dashboard=el('section',null,'day-dashboard cozy');
 const scene=el('div',null,'day-scene');
 const top=el('div',null,'day-top');
 const home=btn('‹ My Day',()=>go('My Day'),'day-wood day-home');
 const brand=el('div','The AlphaLifaLounge','day-wood day-brand');
 const tools=el('div',null,'day-top-actions');
 let reminderPanel=null;
 const bell=btn('🔔',()=>{if(reminderPanel){closeReminders();return}reminderPanel=el('section',null,'day-paper day-reminders');reminderPanel.setAttribute('role','dialog');reminderPanel.setAttribute('aria-label','Today’s reminders');
 const head=el('div',null,'home-reminders-head'),close=btn('✕',closeReminders,'home-reminders-close');close.setAttribute('aria-label','Close reminders');head.append(el('h2','Today’s reminders'),close);reminderPanel.append(head,btn('Reminder Center ›',openReminderCenter,'home-reminder-item reminder-center-link'));
 const items=homeReminders();if(!items.length)reminderPanel.append(el('p','You’re all caught up for today. ♡'));
 for(const item of items)reminderPanel.append(btn(item.label+' ›',()=>{if(item.page==='My Day'&&!item.phase){closeReminders();return}reminderOpen(item)},'home-reminder-item'));
 reminderPanel.append(btn('Open Calendar',()=>go('Calendar'),'home-reminder-item'));reminderPanel.onkeydown=e=>{if(e.key==='Escape')closeReminders()};top.append(reminderPanel);bell.setAttribute('aria-expanded','true');close.focus?.()},'day-wood day-icon day-reminder-bell');
 function closeReminders(){if(reminderPanel){reminderPanel.remove();reminderPanel=null;bell.setAttribute('aria-expanded','false');bell.focus?.()}}
 bell.setAttribute('aria-label','Today’s reminders');bell.setAttribute('aria-expanded','false');function updateDayBell(){bell.textContent='🔔';const reminderCount=homeReminders().length;if(reminderCount&&db.homeReminders!==false)bell.append(el('span',String(Math.min(99,reminderCount)),'day-reminder-count'))}updateDayBell();
 const gear=btn('⚙',()=>{settingsFromGarden=false;settingsFromDay=true;go('Settings')},'day-wood day-icon');gear.setAttribute('aria-label','Settings');
 tools.append(bell,gear);top.append(home,brand,tools);scene.append(top);
 scene.append(el('h1','My Day','day-wood day-title'));
 const layout=el('div',null,'cozy-stack');
 const date=el('div',null,'day-date day-paper');
 const dateLabel=el('span',null,'day-date-label'),clock=el('span',null,'day-clock');
 function clockTick(){updateDayBell();const now=new Date();if(dateKey(now)!==today&&page==='My Day'&&!document.querySelector('dialog[open]')&&!dayEditing&&!dayDraft&&!reminderPanel){render();return}dateLabel.textContent=now.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',weekday:'short'});clock.textContent='◷ '+now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});}
 clockTick();window.homeClockTimer=window.setInterval(()=>{clockTick();if(widgets.agenda&&next.isConnected)updateNext()},30000);date.append(dateLabel,clock);layout.append(date);
 const phases=el('div',null,'day-phases');phases.setAttribute('role','group');phases.setAttribute('aria-label','Routine time of day');
 for(const p of ['Morning','Afternoon','Evening']){
  const b=btn(({Morning:'🌅',Afternoon:'☀️',Evening:'🌙'}[p])+' '+p,()=>{dayPhase=p;dayEditing=null;dayDraft='';dayScheduleOpen=false;dayMessage='';render()},'day-phase day-'+p.toLowerCase());b.setAttribute('aria-pressed',String(p===phase));phases.append(b);
 }
 layout.append(phases);
 const routine=el('section',null,'day-paper day-routine');
 const artwork=el('div',null,'day-art');
 const routineArt=dayCelebrating?'reference-happy-reaction.gif':{Morning:'reference-happy-reaction.gif',Afternoon:'reference-playful-together.gif',Evening:'reference-affectionate-pose.gif'}[phase];
 const artPicture=el('picture'), artStill=el('source');artStill.media='(prefers-reduced-motion: reduce)';artStill.srcset='assets/characters/'+routineArt.replace('.gif','-still.png');
 const artImg=el('img');artImg.src='assets/characters/'+routineArt;artImg.alt='Bubu and Dudu together in the garden';artImg.onerror=()=>{artImg.onerror=null;artImg.src=artStill.srcset};artPicture.append(artStill,artImg);artwork.append(artPicture);
 const picnic=el('section',null,'day-picnic-scene');picnic.setAttribute('aria-label','Bubu and Dudu picnic in the garden');
 const picture=el('picture'), still=el('source');still.media='(prefers-reduced-motion: reduce)';still.srcset='assets/characters/my-day-picnic-still.png';
 const pic=el('img');pic.src='assets/characters/my-day-picnic.webp';pic.alt='Bubu and Dudu sharing tea and cookies on a picnic blanket';pic.width=439;pic.height=390;pic.onerror=()=>{pic.onerror=null;pic.src='assets/characters/my-day-picnic-still.png'};picture.append(still,pic);picnic.append(picture);
 const checklist=el('div',null,'day-checklist');
 const routineTitle=el('h2','📋 Today’s tasks','cozy-head');
 function checkRow(label,checked,update,cls=''){
  const row=el('label',null,'day-check '+cls),box=el('input');box.type='checkbox';box.checked=Boolean(checked);box.onchange=()=>dayCommit(()=>update(box.checked),box.checked?'Little steps make a lovely day. ♡':'Progress updated.');row.append(box,el('span',label));return row;
 }
 routineTemplates[phase].forEach((label,i)=>checklist.append(checkRow(label,done[i],v=>done[i]=v)));
 const visibleTasks=list('Tasks').filter(t=>dayTaskVisible(t,today,phase));
 for(const task of visibleTasks){
  const entry=el('div',null,'day-task-entry');
  entry.append(checkRow(task.values[0],task.done,v=>setTaskDone(task,v)));
  const edit=btn('✎',()=>{dayEditing=task;dayDraft=task.values[0];dayScheduleOpen=true;dayMessage='';render()},'day-task-edit');edit.setAttribute('aria-label','Edit '+task.values[0]);entry.append(edit);checklist.append(entry)
 }
 const form=el('form',null,'day-add');const field=el('input');field.type='text';field.placeholder=dayEditing?'Edit task…':'Add a task…';field.maxLength=100;field.required=true;field.setAttribute('aria-label','Add a task');field.value=dayDraft;field.oninput=()=>dayDraft=field.value;
 const addButton=el('button',dayEditing?'✓':'+','day-add-button');addButton.type='submit';addButton.setAttribute('aria-label',dayEditing?'Save task':'Add task');
 const schedule=btn('📅',()=>{dayDraft=field.value;dayScheduleOpen=dayEditing?true:!dayScheduleOpen;render()},'day-schedule-toggle');schedule.type='button';schedule.setAttribute('aria-label','Schedule task');schedule.setAttribute('aria-expanded',String(dayScheduleOpen));form.append(addButton,field,schedule);
 let due,period;
 if(dayScheduleOpen){
  const opts=el('div',null,'day-schedule-fields');
  due=el('input');due.type='date';due.value=dayEditing?(dayEditing.dayKey||''):today;due.required=false;due.setAttribute('aria-label','Task date');
  period=el('select');for(const val of ['Anytime','Morning','Afternoon','Evening'])period.append(el('option',val));period.value=dayEditing?(dayEditing.period||'Anytime'):phase;period.setAttribute('aria-label','Task routine');
  opts.append(due,period);form.append(opts);
  if(dayEditing){const actions=el('div',null,'day-edit-actions');const cancel=btn('Cancel',()=>{dayEditing=null;dayDraft='';dayScheduleOpen=false;render()});cancel.type='button';const remove=btn('Delete',()=>{if(!confirm('Delete this task?'))return;const item=dayEditing;dayEditing=null;dayDraft='';dayScheduleOpen=false;dayCommit(()=>{db.Tasks=db.Tasks.filter(t=>t!==item)},'Task deleted.')});remove.type='button';actions.append(cancel,remove);form.append(actions)}
 }
 form.onsubmit=e=>{e.preventDefault();const val=field.value.trim();if(!val)return;const targetDate=due?due.value:today,targetPeriod=period?.value||phase;if((targetDate&&!/^\d{4}-\d{2}-\d{2}$/.test(targetDate))||!(targetPeriod==='Anytime'||routineTemplates[targetPeriod])||(!targetDate&&targetPeriod!=='Anytime'))return;
 const editing=dayEditing;dayEditing=null;dayDraft='';dayScheduleOpen=false;
 dayCommit(()=>{if(editing){editing.values[0]=val;editing.dayKey=targetDate;editing.period=targetPeriod==='Anytime'?'':targetPeriod}else list('Tasks').push({values:[val],done:false,dayKey:targetDate,period:targetPeriod==='Anytime'?'':targetPeriod})},targetDate&&targetDate!==today?'Task scheduled for '+targetDate+'.':editing?'Task updated.':'Task added.');};
 const hero=el('section',null,'day-paper cozy-hero'),info=el('div',null,'cozy-info');
 const total=routineTemplates[phase].length+visibleTasks.length;
 const finished=routineTemplates[phase].filter((_,i)=>done[i]).length+visibleTasks.filter(t=>t.done).length;
 const bar=el('progress');bar.value=finished;bar.max=total;bar.setAttribute('aria-label',phase+' checklist');
 info.append(el('strong',greeting(phase)),date);
 date.className='cozy-date';
 if(widgets.routine)info.append(el('b',finished+' of '+total+' done'),bar);
 hero.append(artwork,info);layout.prepend(hero);
 const add=btn('＋ Add task',()=>{form.hidden=false;add.hidden=true;field.focus()},'cozy-action');
 form.hidden=!(dayEditing||dayDraft||dayScheduleOpen);add.hidden=!form.hidden;
 routine.append(routineTitle,checklist,add,form);routine.hidden=!widgets.routine;layout.append(routine);
 if(dayScheduleOpen&&!dayEditing){
  const planned=list('Tasks').filter(t=>t.dayKey&&t.dayKey!==today&&!t.done).sort((a,b)=>a.dayKey.localeCompare(b.dayKey));
  const panel=el('div',null,'day-scheduled-list');panel.append(el('strong','Other scheduled tasks'));
  for(const task of planned){const b=btn(task.values[0]+' · '+task.dayKey+(task.dayKey<today?' (overdue)':'')+' · '+(task.period||'Anytime'),()=>{dayEditing=task;dayDraft=task.values[0];render()},'day-scheduled-item');panel.append(b)}
  if(!planned.length)panel.append(el('p','No other scheduled tasks.'));routine.append(panel)
 }
 const encouragement=el('div',dayCelebrating?'Wonderful work! Keep growing! ♡':'You can do it! Keep going! ♡','day-encourage');picnic.append(encouragement);
 const goalCard=el('section',null,'day-paper day-goals');goalCard.append(el('h2','Today’s Goals 🎯','day-ribbon'));
 dailyGoalTemplates.forEach((label,i)=>goalCard.append(checkRow(label,goals[i],v=>goals[i]=v,'day-goal-check')));
 const progress=el('section',null,'day-paper day-progress');const count=dailyGoalTemplates.filter((_,i)=>goals[i]).length;
 const progressTop=el('div',null,'day-progress-top');progressTop.append(el('h2','My Progress 🌱','day-ribbon'),el('strong',count+' / 3'));const meter=el('progress');meter.max=3;meter.value=count;meter.setAttribute('aria-label','Daily goals completed');const routineCount=Object.keys(routineTemplates).reduce((n,p)=>n+routineTemplates[p].filter((_,i)=>daily[p]?.[i]).length,0);
 const todaysTasks=list('Tasks').filter(t=>!t.dayKey||t.dayKey===today);
 const taskCount=todaysTasks.filter(t=>t.done).length;
 progress.append(progressTop,meter,el('p',count===3?'You did it! ♡':'Every little step counts.'),el('p',routineCount+' / 12 routine steps · '+taskCount+' / '+todaysTasks.length+' tasks','day-progress-detail'));
 const dueHabits=habitDueList(today);if(dueHabits.length){const h=btn('🌱 Habits '+dueHabits.filter(h=>habitChecked(h,today)).length+' / '+dueHabits.length+' ›',()=>go('Habits'),'day-habits-link');progress.append(h)}
 const plansToday=list('Planner').filter(p=>p.planDate===today);if(plansToday.length)progress.append(btn('📝 Planner '+plansToday.filter(p=>p.done).length+' / '+plansToday.length+' ›',()=>{plannerDate=today;go('Planner')},'day-habits-link day-planner-link'));
 const schedulesToday=scheduleDue(today);if(schedulesToday.length)progress.append(btn('🗓️ Schedules '+schedulesToday.filter(s=>scheduleChecked(s,today)).length+' / '+schedulesToday.length+' ›',()=>go('Schedules'),'day-habits-link day-schedules-link'));
 const fs=focusStats(today);if(fs.count||focusState().status!=='idle')progress.append(btn('⏳ Focus '+fs.minutes+' min ›',()=>go('Focus'),'day-habits-link day-focus-link'));
 const debtReminders=debtReminderGroups(today),debtCount=debtReminders.overdue.length+debtReminders.today.length+debtReminders.soon.length;if(debtCount)progress.append(btn('🧾 Debt payments · '+debtCount+' due soon or overdue ›',()=>go('Debt Tracker'),'day-habits-link day-debt-link'));
 const w=wellnessDay(today),wm=wellnessMood(today);progress.append(btn('🌿 Wellness · '+(wm||w.energy||'Check in')+' ›',()=>go('Wellness'),'day-habits-link day-wellness-link'));
 const personalGoals=list('Goals');if(personalGoals.length)goalCard.append(btn('🎯 My goals '+personalGoals.filter(g=>g.done).length+' / '+personalGoals.length+' ›',()=>go('Goals'),'day-habits-link day-personal-goals'));
 goalCard.hidden=!widgets.goals;progress.hidden=!widgets.progress;layout.append(goalCard,progress);
 const attendance=el('section',null,'day-attendance');attendance.setAttribute('aria-label','Daily check-in');attendance.append(el('h2','Daily check-in','day-checkin-label'));
 db.attendance=db.attendance||{};const key=dateKey();const rec=db.attendance[key]||{};
 const row=el('div',null,'attendance-row');
 const timeIn=btn(rec.in?'Time In · '+rec.in:'Time In',()=>{if(rec.in)return;if(dateKey()!==key){render();return}dayCommit(()=>{const n=new Date();db.attendance[key]={in:n.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),inAt:n.toISOString()}},'Checked in. Have a lovely day!')},'primary');timeIn.disabled=Boolean(rec.in);
 const timeOut=btn(rec.out?'Time Out · '+rec.out:'Time Out',()=>{if(!rec.in||rec.out)return;if(dateKey()!==key){render();return}dayCommit(()=>{const n=new Date();rec.out=n.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});rec.outAt=n.toISOString()},'Checked out. Well done today!')});timeOut.disabled=!rec.in||Boolean(rec.out);
 const history=btn('History',()=>{dayHistoryOpen=!dayHistoryOpen;render()},'day-attendance-history');history.setAttribute('aria-expanded',String(dayHistoryOpen));
 if(rec.in)timeIn.textContent='In at '+rec.in;
 if(rec.out)timeOut.textContent='Out at '+rec.out;
 row.append(timeIn);if(rec.in)row.append(timeOut);row.append(history);attendance.append(row);routine.append(attendance);
 if(dayHistoryOpen){
  const panel=el('div',null,'day-checkin-history');panel.append(el('strong','Recent check-ins'));
  for(const [d,entry] of Object.entries(db.attendance).sort(([a],[b])=>b.localeCompare(a)).slice(0,7)){
   const line=el('div',null,'day-history-line');let hours='';if(entry.inAt&&entry.outAt){const mins=Math.max(0,Math.round((Date.parse(entry.outAt)-Date.parse(entry.inAt))/60000));hours=' · '+Math.floor(mins/60)+'h '+mins%60+'m'}
   line.append(el('span',d),el('span',(entry.in||'—')+' – '+(entry.out||'—')+hours));panel.append(line)
  }
  if(!Object.keys(db.attendance).length)panel.append(el('p','No records yet.'));
  routine.append(panel)
 }
 if(dayMessage){const feedback=el('p',dayMessage,'day-feedback');feedback.setAttribute('role','status');routine.append(feedback)}
 const toolsLink=btn('🧰  Everyday Tools  ›',()=>go('Everyday Tools'),'day-wood day-tools-link');
 const agenda=renderDayAgenda(today);agenda.hidden=!widgets.agenda;picnic.hidden=!widgets.picnic;
 const side=el('div',null,'cozy-stack');
 const next=btn('',()=>{dayAgendaOpen=!dayAgendaOpen;render();if(dayAgendaOpen)document.querySelector('.day-sync-agenda')?.scrollIntoView({block:'nearest'})},'day-paper cozy-next');
 function updateNext(){
  const now=new Date(),hhmm=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  const item=syncRows(today).find(r=>!r.done&&r.time&&r.time>=hhmm);
  next.replaceChildren(el('span','⏰ Up next'),el('span',item?item.time+'  '+item.item.values[0]:'View today’s agenda'),el('b','›'));
 }
 if(widgets.agenda){next.setAttribute('aria-expanded',String(dayAgendaOpen));updateNext();side.append(next);if(dayAgendaOpen)side.append(agenda)}
 attendance.classList.add('day-paper');attendance.firstChild.remove();
 side.append(attendance,...routine.querySelectorAll('.day-checkin-history,.day-feedback'),toolsLink);
 const more=el('details',null,'cozy-more');more.open=cozyExpanded;
 more.ontoggle=()=>{if(more.isConnected)cozyExpanded=more.open};
 more.append(el('summary','Goals & progress','day-paper'),goalCard,progress);
 if(widgets.goals||widgets.progress){more.firstChild.textContent=widgets.goals&&widgets.progress?'Goals & progress':widgets.goals?'Today’s goals':'My progress';side.append(more)}

 const columns=el('div',null,'cozy-columns');columns.append(layout,side);
 scene.append(columns,picnic);dashboard.append(scene);root.append(dashboard);
}
function renderEverydayTools(m){
 document.body.dataset.dayPhase=['Morning','Afternoon','Evening'].includes(dayPhase)?dayPhase:(m==='Afternoon'||m==='Evening'?m:'Morning');
 const dashboard=el('section',null,'day-dashboard tools-dashboard cozy'),scene=el('div',null,'day-scene tools-garden');
 const top=el('div',null,'tools-header');
 top.append(btn('‹ My Day',()=>go('My Day'),'day-wood tools-back'),el('div','The AlphaLifaLounge','day-wood day-brand'),btn('Home',()=>go('Home'),'day-wood tools-home'));
 scene.append(top,el('h1','Everyday Tools','day-wood day-title tools-title'));
 const catalog={Planning:['Tasks','Calendar','Planner','Schedules','Focus'],Personal:['Habits','Goals','Wellness'],Money:['Finance','Savings','Debt Tracker']};
 const directory=el('div',null,'cozy-directory');
 const all=groups['My Day'];
 const saved=Array.isArray(db.toolFavorites)?db.toolFavorites:['Tasks','Calendar','Finance'];
 let chosen=[...new Set(saved.filter(v=>all.includes(v)))].slice(0,3);
 function draw(edit=false){
  directory.replaceChildren();
  const message=el('p','Choose up to 3 tools.','cozy-tip');message.setAttribute('role','status');
  for(const [name,items] of Object.entries({'⭐ Favorites':chosen,...catalog})){
   const first=items===chosen;
   const shown=first?chosen:items.filter(v=>!chosen.includes(v));
   if(!first&&!shown.length)continue;
   const card=el('section',null,'day-paper cozy-group'),head=el('div',null,'cozy-heading');
   head.append(el('h2',name,'cozy-head'));card.append(head);
   if(first){
    if(edit){
     head.append(btn('Cancel',()=>{chosen=[...new Set(saved.filter(v=>all.includes(v)))].slice(0,3);draw()},'cozy-edit'),btn('Save',()=>{
      const old=db.toolFavorites;db.toolFavorites=chosen.slice();
      try{save()}catch{db.toolFavorites=old;message.textContent='Could not save. Please check device storage.';return}
      render()
     },'cozy-action'));
     card.append(message)
    }else head.append(btn('✏️ Edit',()=>draw(true),'cozy-edit'));
    if(!chosen.length)card.append(el('p','Use Edit to pin a tool here.','cozy-tip'))
   }
   const grid=el('div',null,'cozy-grid');grid.style.setProperty('--n',Math.min(3,shown.length)||1);
   for(const tool of shown){
    const tile=btn('',()=>{
     if(!edit){go(tool);return}
     if(first)chosen=chosen.filter(t=>t!==tool);
     else if(chosen.length<3)chosen.push(tool);
     else{message.textContent='Remove a favorite first to make room.';message.scrollIntoView({block:'nearest'});return}
     draw(true)
    },'cozy-tile');
    tile.append(cozyIcon(tool),el('span',(edit?(first?'− ':'＋ '):'')+tool));grid.append(tile)
   }
   card.append(grid);directory.append(card)
  }
 }
 scene.append(directory);draw();
 const art=el('div',null,'cozy-picnic');const picture=el('picture'),still=el('source');still.media='(prefers-reduced-motion: reduce)';still.srcset='assets/characters/my-day-picnic-still.png';
 const img=el('img');img.src='assets/characters/my-day-picnic.webp';img.alt='Bubu and Dudu enjoying a garden picnic';img.onerror=()=>{img.onerror=null;img.src=still.srcset};picture.append(still,img);art.append(picture);scene.append(art);
 dashboard.append(scene);$('content').append(dashboard);
}
let settingsFromDay=false;
const toolVisuals={
 Tasks:{cell:0,alt:'Bubu and Dudu checking a task list',label:'Tasks completed'},
 Habits:{cell:1,alt:'Bubu and Dudu watering a seedling',label:'Today’s habits'},
 Goals:{cell:2,alt:'Bubu and Dudu celebrating with a trophy',label:'Goals achieved'},
 Planner:{cell:3,alt:'Bubu and Dudu writing in a planner',label:'Today’s agenda'},
 Calendar:{cell:4,alt:'Bubu and Dudu checking a calendar',label:'Today’s personal events'},
 Schedules:{cell:5,alt:'Bubu and Dudu planning their time',label:'Activities completed'},
 Focus:{cell:6,alt:'Bubu and Dudu quietly studying with an hourglass',label:'Today’s focus sessions'},
 Finance:{cell:7,alt:'Bubu and Dudu sorting coins and tracking expenses',label:'Recorded net (all time)'},
 Savings:{cell:8,alt:'Bubu and Dudu saving coins in a piggy bank',label:'Total saved'},
 'Debt Tracker':{cell:9,alt:'Bubu and Dudu organizing bills and receipts',label:'Total listed balance'},
 Wellness:{cell:10,alt:'Bubu and Dudu stretching with a water bottle',label:'Daily wellness'}
};
// Actual pose-frame WebP loops. The original illustration is the still fallback.
let toolMotionPaused=false;
const toolLoopNames={Tasks:'tasks',Habits:'habits',Goals:'goals',Planner:'planner',Calendar:'calendar',Schedules:'schedules',Focus:'focus',Finance:'finance',Savings:'savings','Debt Tracker':'debt-tracker',Wellness:'wellness'};
function addToolMotion(art,p){
 const name=toolLoopNames[p];
 const loop=el('img');loop.className='feature-tool-loop';loop.alt='';loop.setAttribute('aria-hidden','true');
 art.dataset.motionPaused=String(toolMotionPaused);
 const prefersStill=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const src='assets/tool-loops/'+name+'.webp';
 loop.onerror=()=>{art.dataset.motionUnavailable='true'};
 if(!prefersStill&&!toolMotionPaused)loop.src=src;
 art.append(loop);
 const toggle=btn(toolMotionPaused?'▶':'Ⅱ',()=>{
  toolMotionPaused=!toolMotionPaused;
  art.dataset.motionPaused=String(toolMotionPaused);
  if(!toolMotionPaused&&!prefersStill){art.dataset.motionUnavailable='false';loop.src=src;}
  toggle.textContent=toolMotionPaused?'▶':'Ⅱ';
  toggle.setAttribute('aria-label',toolMotionPaused?'Play illustration animation':'Pause illustration animation');
  toggle.setAttribute('aria-pressed',String(toolMotionPaused));
 },'feature-motion-toggle');
 toggle.setAttribute('aria-label',toolMotionPaused?'Play illustration animation':'Pause illustration animation');
 toggle.setAttribute('aria-pressed',String(toolMotionPaused));
 return toggle;
}
// V2.9.5: one shared task collection, used by My Day, reminders and garden.
let newEntryPage='',expandedGoal=null;
let taskFilter='Today',taskEdit=null,taskDraft=null,taskMessage='',taskBack='My Day';
const taskPriorities=['Low','Normal','High'];
function setTaskDone(item,done){
 item.done=Boolean(done);
 if(done){item.completedAt=new Date().toISOString()}else delete item.completedAt;
}
function taskCommit(action,message){
 const prev=JSON.stringify(db);
 try{gardenSyncRewards();const before=gardenState().earned;action();gardenSyncRewards();const gained=gardenState().earned-before;save();taskMessage=gained?'🌱 '+gained+' seed earned! '+message:message}
 catch{db=JSON.parse(prev);taskEdit=null;taskMessage='Unable to save. Your previous data was kept.';render();return false}
 render();return true
}
function taskMatches(t,filter,today){
 if(filter==='Today')return !t.dayKey||t.dayKey===today;
 if(filter==='Upcoming')return !t.done&&t.dayKey>today;
 if(filter==='Overdue')return !t.done&&Boolean(t.dayKey)&&t.dayKey<today;
 if(filter==='Completed')return Boolean(t.done);
 return true
}
function taskSort(a,b){
 const priority=t=>taskPriorities.indexOf(t.priority||'Normal');
 return Number(Boolean(a.done))-Number(Boolean(b.done))||
 (a.dayKey||'9999-12-31').localeCompare(b.dayKey||'9999-12-31')||priority(b)-priority(a)
}
function renderTasks(){
 const today=dateKey(), items=list('Tasks');
 const formCard=card(taskEdit?'Edit task':'Add a task',true),form=el('form',null,'task-form');
 if(!taskDraft)taskDraft={name:taskEdit?.values?.[0]||'',date:taskEdit?taskEdit.dayKey||'':today,period:taskEdit?.period||'Anytime',priority:taskPriorities.includes(taskEdit?.priority)?taskEdit.priority:'Normal',notes:taskEdit?.notes||''};
 function field(label,key,type,choices){
  const wrap=el('label',null,'task-field task-field-'+key);wrap.append(el('span',label));
  const input=el(choices?'select':type==='textarea'?'textarea':'input');
  if(choices)for(const c of choices)input.append(el('option',c));else if(type!=='textarea')input.type=type;
  input.value=taskDraft[key];input.setAttribute('aria-label',label);
  input.oninput=input.onchange=()=>{taskDraft[key]=input.value};
  wrap.append(input);form.append(wrap);return input;
 }
 const name=field('Task name','name','text');name.required=true;name.maxLength=100;name.placeholder='What would you like to do?';
 const due=field('Due date (optional)','date','date');
 const period=field('Routine','period','select',['Anytime','Morning','Afternoon','Evening']);
 const priority=field('Priority','priority','select',taskPriorities);
 const notes=field('Notes (optional)','notes','textarea');notes.maxLength=600;notes.rows=2;
 const actions=el('div',null,'task-form-actions'),submit=el('button',taskEdit?'Save changes':'Add task','primary');submit.type='submit';actions.append(submit);
 if(taskEdit){const cancel=btn('Cancel',()=>{taskEdit=null;taskDraft=null;taskMessage='';render()});cancel.type='button';actions.append(cancel)}
 form.append(actions);
 form.onsubmit=e=>{
  e.preventDefault();taskDraft={name:name.value,date:due.value,period:period.value,priority:priority.value,notes:notes.value};const title=name.value.trim().slice(0,100);if(!title){taskMessage='Please enter a task name.';render();return}
  const date=due.value,phase=period.value;
  if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date)){taskMessage='Enter a valid date.';render();return}
  if(!date&&phase!=='Anytime'){taskMessage='Choose a due date for a specific routine, or choose Anytime.';render();return}
  newEntryPage='';const editing=taskEdit,values={dayKey:date||'',period:phase==='Anytime'?'':phase,priority:taskPriorities.includes(priority.value)?priority.value:'Normal',notes:notes.value.trim().slice(0,600)};
  taskEdit=null;taskDraft=null;taskFilter=editing?.done?'Completed':date&&date>today?'Upcoming':date&&date<today?'All':'Today';
  taskCommit(()=>{if(editing){editing.values[0]=title;Object.assign(editing,values)}else items.push({values:[title],done:false,createdAt:new Date().toISOString(),...values})},editing?'Task updated.':'Task added.');
 };
 formCard.append(form);
 if(taskMessage){const msg=el('p',taskMessage,'task-status');msg.setAttribute('role','status');formCard.append(msg)}
 const panel=card('My tasks',true),filters=el('div',null,'task-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter tasks');
 for(const f of ['All','Today','Upcoming','Overdue','Completed']){
  const count=items.filter(t=>taskMatches(t,f,today)).length;
  const b=btn(f+' ('+count+')',()=>{taskFilter=f;render()},'task-filter');b.setAttribute('aria-label','Filter '+f);b.setAttribute('aria-pressed',String(f===taskFilter));filters.append(b)
 }
 panel.append(filters);
 const visible=items.filter(t=>taskMatches(t,taskFilter,today)).sort(taskSort);
 if(!visible.length)panel.append(el('p',taskFilter==='All'?'No tasks yet. Tap Add task to begin.':'No '+taskFilter.toLowerCase()+' tasks.','task-empty'));
 let group,groupDone;
 for(const item of visible){
  if(!group||groupDone!==Boolean(item.done)){
   groupDone=Boolean(item.done);group=el('section',null,'day-paper bloom-list');
   group.append(el('h2',groupDone?'✅ Completed':'📋 Still to do','cozy-head'));panel.append(group)
  }
  const row=el('article',null,'task-list-row'),main=el('div',null,'task-row-main'),check=el('input');check.type='checkbox';check.checked=Boolean(item.done);check.setAttribute('aria-label','Complete '+item.values[0]);
  check.onchange=()=>taskCommit(()=>setTaskDone(item,check.checked),check.checked?'Task completed! ♡':'Task reopened.');
  const copy=el('div',null,'task-row-copy'),title=el('strong',item.values[0],item.done?'task-done':'');copy.append(title);
  const meta=el('div',null,'task-meta');meta.append(el('span',item.dayKey?(item.dayKey===today?'Today':item.dayKey):'No due date'),el('span',item.period||'Anytime'));if(item.planTime)meta.append(el('span',item.planTime));
  const pri=taskPriorities.includes(item.priority)?item.priority:'Normal';meta.append(el('span',pri+' priority','task-priority task-priority-'+pri.toLowerCase()));
  if(!item.done&&item.dayKey&&item.dayKey<today)meta.append(el('span','Overdue','task-overdue'));
  copy.append(meta);if(item.notes)copy.append(el('p',item.notes,'task-note'));
  if(item.done&&item.completedAt){const d=new Date(item.completedAt);if(!isNaN(d))copy.append(el('small','Completed '+d.toLocaleDateString(),'task-completed-date'))}
  main.append(check,bloomIcon(item.values[0],'Tasks'),copy);row.append(main);
  const buttons=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{taskEdit=item;taskDraft=null;taskMessage='';render();window.scrollTo(0,0)}),remove=btn('Delete',()=>{if(!confirm('Delete this task?'))return;if(taskEdit===item){taskEdit=null;taskDraft=null}taskCommit(()=>{db.Tasks=db.Tasks.filter(t=>t!==item)},'Task deleted.')});
  edit.setAttribute('aria-label','Edit '+item.values[0]);remove.setAttribute('aria-label','Delete '+item.values[0]);buttons.append(edit,remove);bloomOptions(row,main,buttons,item.values[0]);group.append(row);
 }
}
// V2.9.6: date-based habit history. Legacy done flags retain past rewards.
let habitEdit=null,habitDraft=null,habitMessage='',habitView='Active',habitBack='My Day';
const habitDays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const allHabitDays=[0,1,2,3,4,5,6];
function habitShift(key,n){const d=new Date(key+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d)}
function habitWeekday(key){return new Date(key+'T12:00:00').getDay()}
function habitSchedule(h,key){
 if(!Array.isArray(h.schedules)||!h.schedules.length)return allHabitDays;
 let current=null;for(const schedule of h.schedules){if(schedule.from<=key&&(!current||schedule.from>=current.from))current=schedule}
 return current?.days||[]
}
function habitScheduled(h,key){return key>=(h.habitStart||dateKey())&&!(h.pauses||[]).some(p=>p.from<=key&&(!p.until||key<p.until))&&habitSchedule(h,key).includes(habitWeekday(key))}
function habitChecked(h,key){return h.history?.[key]===true}
function habitDueList(key){return (Array.isArray(db.Habits)?db.Habits:[]).filter(h=>!h.archived&&habitScheduled(h,key))}
function habitStreak(h,key){
 let streak=0,day=key,limit=36600;
 // Today is not treated as a missed occurrence before it ends.
 if(habitScheduled(h,day)&&!habitChecked(h,day))day=habitShift(day,-1);
 const first=h.habitStart||Object.keys(h.history||{}).sort()[0]||key;
 while(day>=first&&limit--){if(habitChecked(h,day))streak++;else if(habitScheduled(h,day))break;day=habitShift(day,-1)}
 return streak
}
function habitWeek(h,today){
 const days=Array.from({length:7},(_,i)=>habitShift(today,i-6));
 const scheduled=days.filter(d=>habitScheduled(h,d)||habitChecked(h,d)),complete=scheduled.filter(d=>habitChecked(h,d)).length;
 return {days,scheduled:scheduled.length,complete}
}
function habitCommit(action,message){
 const prev=JSON.stringify(db);
 try{gardenSyncRewards();const before=gardenState().earned;action();gardenSyncRewards();const gained=gardenState().earned-before;save();habitMessage=gained?'🌱 '+gained+' seed earned! '+message:message}
 catch{db=JSON.parse(prev);habitEdit=null;habitDraft=null;habitMessage='Unable to save. Your previous data was kept.';render();return false}
 render();return true
}
function renderHabits(){
 const today=dateKey(),items=list('Habits'),formCard=card(habitEdit?'Edit habit':'Add a habit',true),form=el('form',null,'habit-form');
 if(!habitDraft)habitDraft={name:habitEdit?.values?.[0]||'',days:habitEdit?[...habitSchedule(habitEdit,today)]:[...allHabitDays],notes:habitEdit?.notes||''};
 const name=el('input');name.type='text';name.required=true;name.maxLength=100;name.value=habitDraft.name;name.placeholder='e.g. Read for 10 minutes';name.setAttribute('aria-label','Habit name');name.oninput=()=>habitDraft.name=name.value;
 const nameLabel=el('label',null,'task-field');nameLabel.append(el('span','Habit name'),name);form.append(nameLabel);
 const schedule=el('div',null,'habit-schedule');schedule.append(el('strong','Repeat on'));const days=el('div',null,'habit-days');days.setAttribute('role','group');days.setAttribute('aria-label','Repeat days');
 const controls=[];
 habitDays.forEach((label,i)=>{const b=btn(label,()=>{habitDraft.name=name.value;habitDraft.days=habitDraft.days.includes(i)?habitDraft.days.filter(d=>d!==i):[...habitDraft.days,i];b.setAttribute('aria-pressed',String(habitDraft.days.includes(i)))},'habit-day');b.type='button';b.setAttribute('aria-label','Repeat '+label);b.setAttribute('aria-pressed',String(habitDraft.days.includes(i)));controls.push(b);days.append(b)});
 const presets=el('div',null,'habit-presets');
 for(const [label,values] of [['Every day',allHabitDays],['Weekdays',[1,2,3,4,5]],['Weekends',[0,6]]]){const b=btn(label,()=>{habitDraft.days=[...values];controls.forEach((x,i)=>x.setAttribute('aria-pressed',String(values.includes(i))))});b.type='button';presets.append(b)}
 schedule.append(presets,days);form.append(schedule);
 const notes=el('textarea');notes.value=habitDraft.notes;notes.maxLength=500;notes.rows=2;notes.setAttribute('aria-label','Habit notes');notes.placeholder='Optional reminder or motivation';notes.oninput=()=>habitDraft.notes=notes.value;
 const notesLabel=el('label',null,'task-field');notesLabel.append(el('span','Notes (optional)'),notes);form.append(notesLabel);
 const actions=el('div',null,'task-form-actions'),submit=el('button',habitEdit?'Save changes':'Add habit','primary');submit.type='submit';actions.append(submit);
 if(habitEdit){const cancel=btn('Cancel',()=>{habitEdit=null;habitDraft=null;habitMessage='';render()});cancel.type='button';actions.append(cancel)}form.append(actions);
 form.onsubmit=e=>{
  e.preventDefault();habitDraft.name=name.value;habitDraft.notes=notes.value;
  const title=name.value.trim().slice(0,100),selected=[...habitDraft.days].sort((a,b)=>a-b);
  if(!title||!selected.length){habitMessage='Enter a habit name and choose at least one repeat day.';render();return}
  newEntryPage='';const editing=habitEdit;habitEdit=null;habitDraft=null;habitView='Active';
  habitCommit(()=>{if(editing){
   const prior=habitSchedule(editing,today);editing.values[0]=title;editing.notes=notes.value.trim().slice(0,500);
   if(!editing.habitStart)editing.habitStart=today;
   if(!Array.isArray(editing.schedules))editing.schedules=[{from:editing.habitStart,days:[...prior]}];
   if(JSON.stringify([...prior].sort((a,b)=>a-b))!==JSON.stringify(selected)){editing.schedules=editing.schedules.filter(x=>x.from!==today);editing.schedules.push({from:today,days:selected})}
  }else items.push({values:[title],done:false,habitStart:today,schedules:[{from:today,days:selected}],history:{},notes:notes.value.trim().slice(0,500)})},editing?'Habit updated.':'Habit added.');
 };
 formCard.append(form);
 if(habitMessage){const status=el('p',habitMessage,'task-status');status.setAttribute('role','status');formCard.append(status)}
 const panel=card('My habits',true),filters=el('div',null,'task-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Habit view');
 for(const f of ['Active','Archived']){const b=btn(f+' ('+items.filter(h=>Boolean(h.archived)===(f==='Archived')).length+')',()=>{habitView=f;render()},'task-filter');b.setAttribute('aria-label','Show '+f+' habits');b.setAttribute('aria-pressed',String(habitView===f));filters.append(b)}
 panel.append(filters);
 const visible=items.filter(h=>Boolean(h.archived)===(habitView==='Archived'));
 if(!visible.length)panel.append(el('p',habitView==='Archived'?'No archived habits.':'No habits yet. Start with a little step.','task-empty'));
 for(const h of visible){
  const row=el('article',null,'habit-card'),head=el('div',null,'habit-head'),copy=el('div',null,'habit-copy');copy.append(el('strong',h.values[0]),el('small',habitSchedule(h,today).map(d=>habitDays[d]).join(' · ')));
  if(h.notes)copy.append(el('p',h.notes,'task-note'));
  head.append(bloomIcon(h.values[0],'Habits'),copy);
  if(!h.archived){
   const checked=habitChecked(h,today),due=habitScheduled(h,today);
   const toggle=btn(checked?'✓ Done':due?'Mark done':'Rest day',()=>{if(dateKey()!==today){render();return}if(!due&&!checked)return;habitCommit(()=>{if(!h.habitStart)h.habitStart=today;if(!h.history)h.history={};if(checked)delete h.history[today];else h.history[today]=true},checked?'Today’s check-off removed.':'Habit completed! ♡')},checked?'habit-done':'primary');
   if(checked||due)toggle.textContent=checked?'✓':'○';toggle.disabled=!due&&!checked;toggle.setAttribute('aria-label',(checked?'Undo today: ':'Complete today: ')+h.values[0]);toggle.setAttribute('aria-pressed',String(checked));head.append(toggle)
  }
  row.append(head);
  const streak=habitStreak(h,today);
  copy.append(el('span','🔥 '+streak+' day streak','bloom-streak'));
  const history=el('div',null,'habit-week');history.setAttribute('aria-label','This week, Monday to Sunday');
  for(let i=0;i<7;i++){
   const d=habitShift(plannerWeekStart(today),i),checked=habitChecked(h,d),due=habitScheduled(h,d)&&!h.archived;
   const status=checked?'Completed':!due?'Rest day':d>today?'Upcoming':d===today?'Not yet':'Missed';
   const cell=el('span',habitDays[habitWeekday(d)][0],'bloom-day '+(checked?'hit':!due?'rest':d<today?'missed':''));
   cell.title=d+' · '+status;cell.setAttribute('aria-label',cell.title);cell.setAttribute('role','img');
   if(d===today)cell.setAttribute('aria-current','date');history.append(cell)
  }
  row.append(history);
  const buttons=el('div',null,'task-row-actions');
  if(!h.archived){const edit=btn('Edit',()=>{habitEdit=h;habitDraft=null;habitMessage='';render();window.scrollTo(0,0)});edit.setAttribute('aria-label','Edit '+h.values[0]);buttons.append(edit)}
  const archive=btn(h.archived?'Restore':'Archive',()=>habitCommit(()=>{if(!h.habitStart)h.habitStart=today;
   h.pauses=Array.isArray(h.pauses)?h.pauses:[];
   if(h.archived){const last=h.pauses[h.pauses.length-1];if(last&&!last.until)last.until=today;h.archived=false}else{h.pauses.push({from:today});h.archived=true}
   habitView=h.archived?'Archived':'Active'},h.archived?'Habit restored.':'Habit archived. History retained.'));archive.setAttribute('aria-label',(h.archived?'Restore ':'Archive ')+h.values[0]);buttons.append(archive);
  if(h.archived){const remove=btn('Delete',()=>{if(confirm('Permanently delete this habit and its history? Earned seeds will be kept.'))habitCommit(()=>{db.Habits=db.Habits.filter(x=>x!==h)},'Habit deleted.')});remove.setAttribute('aria-label','Delete '+h.values[0]);buttons.append(remove)}
  bloomOptions(row,head,buttons,h.values[0]);panel.append(row);
 }
}
// V2.9.7: personal goals separate from the three daily goal checkboxes.
let goalEdit=null,goalDraft=null,goalMilestoneEdit=null,goalMessage='',goalFilter='All',goalBack='My Day';
const goalTerms=['Short-term','Long-term'];
function goalMilestones(g){return Array.isArray(g.milestones)?g.milestones:[]}
function goalCanAchieve(g){return goalMilestones(g).every(m=>m.done===true)}
function setGoalDone(g,done){g.done=Boolean(done);if(done)g.achievedAt=new Date().toISOString();else delete g.achievedAt}
function goalMatches(g,filter,today){
 if(filter==='Active')return !g.done;
 if(filter==='Achieved')return Boolean(g.done);
 if(filter==='Overdue')return !g.done&&g.targetDate&&g.targetDate<today;
 if(filter==='Short-term'||filter==='Long-term')return (g.term||'Short-term')===filter;
 return true
}
function goalCommit(action,message){
 const prev=JSON.stringify(db);
 try{gardenSyncRewards();const before=gardenState().earned;action();gardenSyncRewards();const gained=gardenState().earned-before;save();goalMessage=gained?'🌱 '+gained+' seed earned! '+message:message}
 catch{db=JSON.parse(prev);goalEdit=null;goalDraft=null;goalMilestoneEdit=null;goalMessage='Unable to save. Your previous data was kept.';render();return false}
 render();return true
}
function renderGoals(){
 const today=dateKey(),items=list('Goals'),formCard=card(goalEdit?'Edit goal':'Add a goal',true),form=el('form',null,'goal-form');
 if(!goalDraft)goalDraft={name:goalEdit?.values?.[0]||'',term:goalEdit?.term||'Short-term',date:goalEdit?.targetDate||'',notes:goalEdit?.notes||''};
 function field(label,k,type,opts){
  const wrap=el('label',null,'task-field goal-field-'+k);wrap.append(el('span',label));const input=el(opts?'select':type==='textarea'?'textarea':'input');
  if(opts)for(const v of opts)input.append(el('option',v));else if(type!=='textarea')input.type=type;
  input.value=goalDraft[k];input.setAttribute('aria-label',label);input.oninput=input.onchange=()=>goalDraft[k]=input.value;wrap.append(input);form.append(wrap);return input;
 }
 const name=field('Goal name','name','text');name.required=true;name.maxLength=100;name.placeholder='What would you like to achieve?';
 const term=field('Goal type','term','select',goalTerms),date=field('Target date (optional)','date','date'),notes=field('Motivation or notes (optional)','notes','textarea');notes.maxLength=600;notes.rows=2;
 const actions=el('div',null,'task-form-actions'),submit=el('button',goalEdit?'Save changes':'Add goal','primary');submit.type='submit';actions.append(submit);
 if(goalEdit){const cancel=btn('Cancel',()=>{goalEdit=null;goalDraft=null;goalMessage='';render()});cancel.type='button';actions.append(cancel)}form.append(actions);
 form.onsubmit=e=>{
  e.preventDefault();goalDraft={name:name.value,term:term.value,date:date.value,notes:notes.value};
  const title=name.value.trim().slice(0,100);if(!title){goalMessage='Enter a goal name.';render();return}
  if(date.value&&!/^\d{4}-\d{2}-\d{2}$/.test(date.value)){goalMessage='Enter a valid target date.';render();return}
  const fields={term:goalTerms.includes(term.value)?term.value:'Short-term',targetDate:date.value,notes:notes.value.trim().slice(0,600)};
  newEntryPage='';const editing=goalEdit;goalEdit=null;goalDraft=null;goalFilter='All';
  goalCommit(()=>{if(editing){editing.values[0]=title;Object.assign(editing,fields)}else items.push({values:[title],done:false,createdAt:new Date().toISOString(),milestones:[],...fields})},editing?'Goal updated.':'Goal added. Open it to add milestones.');
 };
 formCard.append(form);
 if(goalMessage){const msg=el('p',goalMessage,'task-status');msg.setAttribute('role','status');formCard.append(msg)}
 const panel=card('My goals',true),filters=el('div',null,'task-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter goals');
 for(const f of ['All','Active','Achieved','Overdue','Short-term','Long-term']){const b=btn(f+' ('+items.filter(g=>goalMatches(g,f,today)).length+')',()=>{goalFilter=f;goalMilestoneEdit=null;render()},'task-filter');b.setAttribute('aria-label','Filter '+f+' goals');b.setAttribute('aria-pressed',String(f===goalFilter));filters.append(b)}
 panel.append(filters);
 const visible=items.filter(g=>goalMatches(g,goalFilter,today)).sort((a,b)=>Number(Boolean(a.done))-Number(Boolean(b.done))||(a.targetDate||'9999-12-31').localeCompare(b.targetDate||'9999-12-31'));
 if(!visible.length)panel.append(el('p',goalFilter==='All'?'No goals yet. Start with something meaningful.':'No matching goals.','task-empty'));
 for(const g of visible){
  const row=el('article',null,'goal-card'),head=el('div',null,'goal-head'),copy=el('div',null,'goal-copy');copy.append(el('strong',g.values[0]));
  const meta=el('div',null,'task-meta');meta.append(el('span',g.term||'Short-term'),el('span',g.targetDate?g.targetDate===today?'Due today':'Target: '+g.targetDate:'No target date'));
  if(!g.done&&g.targetDate&&g.targetDate<today)meta.append(el('span','Overdue','task-overdue'));if(g.done)meta.append(el('span','🏆 Achieved','goal-achieved-badge'));copy.append(meta);
  if(g.notes)copy.append(el('p',g.notes,'task-note'));
  head.append(bloomIcon(g.values[0],g.done?'Trophy':'Goals'),copy);row.append(head);
  const steps=goalMilestones(g),n=steps.filter(x=>x.done).length,percentage=steps.length?Math.round(n/steps.length*100):g.done?100:0;
  const progress=el('div',null,'goal-meter'),caption=el('div',null,'goal-meter-label');caption.append(el('span',steps.length?n+' / '+steps.length+' milestones':'Goal progress'),el('strong',percentage+'%'));
  const meter=el('progress');meter.max=100;meter.value=percentage;meter.setAttribute('aria-label','Progress for '+g.values[0]);progress.append(caption,meter);row.append(progress);
  const nextStep=steps.find(x=>!x.done);
  const expand=btn('›',()=>{expandedGoal=expandedGoal===g?null:g;goalMilestoneEdit=null;render()},'bloom-more');
  expand.setAttribute('aria-expanded',String(expandedGoal===g));expand.setAttribute('aria-label','Milestones and options for '+g.values[0]);head.append(expand);
  if(expandedGoal!==g){
   if(nextStep){
    const quick=el('label',null,'bloom-next'),tick=el('input');tick.type='checkbox';
    tick.onchange=()=>goalCommit(()=>{nextStep.done=tick.checked},'Milestone completed!');
    quick.append(tick,el('span','Next: '+nextStep.title));row.append(quick)
   }else if(!g.done){
    row.append(btn(steps.length?'🏆 Mark achieved':'＋ Add milestones or finish goal',()=>{
     if(steps.length)goalCommit(()=>setGoalDone(g,true),'Goal achieved! ♡');else expand.onclick()
    },'bloom-link'))
   }
   panel.append(row);continue
  }
  if(steps.length){
   const listBox=el('div',null,'goal-milestones');
   for(const step of steps){
    const line=el('div',null,'goal-milestone'),label=el('label'),check=el('input');check.type='checkbox';check.checked=Boolean(step.done);check.setAttribute('aria-label','Complete milestone '+step.title);
    check.onchange=()=>goalCommit(()=>{step.done=check.checked;if(!step.done&&g.done)setGoalDone(g,false)},check.checked?'Milestone completed!':'Milestone reopened.');
    label.append(check,el('span',step.title,step.done?'task-done':''));line.append(label);
    const edit=btn('✎',()=>{goalMilestoneEdit={goal:g,step};render()},'goal-mini');edit.setAttribute('aria-label','Edit milestone '+step.title);
    const remove=btn('×',()=>{if(!confirm('Delete this milestone?'))return;goalMilestoneEdit=null;goalCommit(()=>{g.milestones=steps.filter(x=>x!==step)},'Milestone deleted.')},'goal-mini');remove.setAttribute('aria-label','Delete milestone '+step.title);line.append(edit,remove);listBox.append(line)
   }
   row.append(listBox)
  }
  const msForm=el('form',null,'goal-milestone-form'),msInput=el('input');msInput.type='text';msInput.required=true;msInput.maxLength=100;
  const active=goalMilestoneEdit?.goal===g?goalMilestoneEdit.step:null;msInput.value=active?.title||'';msInput.placeholder=active?'Edit milestone…':'Add a milestone…';msInput.setAttribute('aria-label','Milestone for '+g.values[0]);const plus=el('button',active?'Save':'+');plus.type='submit';plus.setAttribute('aria-label',active?'Save milestone':'Add milestone');msForm.append(msInput,plus);
  if(active){const cancel=btn('Cancel',()=>{goalMilestoneEdit=null;render()});cancel.type='button';msForm.append(cancel)}
  msForm.onsubmit=e=>{e.preventDefault();const title=msInput.value.trim().slice(0,100);if(!title)return;goalMilestoneEdit=null;goalCommit(()=>{if(active)active.title=title;else{if(!Array.isArray(g.milestones))g.milestones=[];g.milestones.push({title,done:false});if(g.done)setGoalDone(g,false)}},active?'Milestone updated.':'Milestone added.')};
  row.append(msForm);
  const buttons=el('div',null,'goal-actions'),achieve=btn(g.done?'Reopen goal':'🏆 Mark achieved',()=>{if(!g.done&&!goalCanAchieve(g))return;const done=!g.done;goalCommit(()=>setGoalDone(g,done),done?'Goal achieved! Celebrate your progress. ♡':'Goal reopened.')},g.done?'':'primary');
  achieve.disabled=!g.done&&!goalCanAchieve(g);achieve.setAttribute('aria-label',(g.done?'Reopen ':'Achieve ')+g.values[0]);buttons.append(achieve);
  if(!g.done&&!goalCanAchieve(g))row.append(el('p','Complete every milestone to mark the goal achieved.','goal-hint'));
  const edit=btn('Edit',()=>{goalEdit=g;goalDraft=null;goalMessage='';render();window.scrollTo(0,0)});edit.setAttribute('aria-label','Edit '+g.values[0]);
  const remove=btn('Delete',()=>{if(!confirm('Delete this goal and its milestones? Earned seeds will be kept.'))return;if(goalEdit===g){goalEdit=null;goalDraft=null}goalMilestoneEdit=null;goalCommit(()=>{db.Goals=db.Goals.filter(x=>x!==g)},'Goal deleted.')});remove.setAttribute('aria-label','Delete '+g.values[0]);buttons.append(edit,remove);row.append(buttons);
  if(g.done&&g.achievedAt){const d=new Date(g.achievedAt);if(!isNaN(d))row.append(el('small','Achieved '+d.toLocaleDateString(),'task-completed-date'))}
  panel.append(row)
 }
}
// V2.9.8: dated planning and a unified agenda, without duplicating source records.
const organizerPages=['Calendar','Planner','Schedules'];
let plannerDate='',plannerView='Day',plannerEdit=null,plannerDraft=null,plannerMessage='',plannerBack='My Day',calendarBack='My Day';
const plannerPriorities=['Low','Normal','High'];
function plannerDateLabel(key){return new Date(key+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}
function plannerWeekStart(key){return habitShift(key,-((habitWeekday(key)+6)%7))}
// V2.11.4: a dated view of the existing records, never a second data store.
function syncRows(key,{undated=false,overdue=false}={}){
 const rows=[];
 const add=(kind,item,time='',done=Boolean(item.done),date=key)=>rows.push({kind,item,time,done:Boolean(done),date});
 const dateMatch=d=>d===key||(undated&&key===dateKey()&&!d);
 const dueMatch=(d,done)=>dateMatch(d)||(overdue&&validCalendarDate(d)&&d<key&&!done);
 for(const t of db.Tasks||[])if(dueMatch(t.dayKey||'',t.done))add('Task',t,t.planTime||'',t.done,t.dayKey||'');
 for(const p of db.Planner||[])if(dueMatch(p.planDate||'',p.done))add('Plan',p,p.planTime||'',p.done,p.planDate||'');
 if(validCalendarDate(key)){
  for(const h of habitDueList(key))add('Habit',h,'',habitChecked(h,key));
  for(const g of db.Goals||[])if(validCalendarDate(g.targetDate)&&dueMatch(g.targetDate,g.done))add('Goal',g,'',g.done,g.targetDate);
  for(const e of calendarEventsFor(key))add('Event',e,e.planTime||'',false);
  for(const a of scheduleDue(key))add('Schedule',a,scheduleStart(a),scheduleChecked(a,key));
  for(const d of debtRecords())if(!debtClosed(d)&&validCalendarDate(d.debtDue)){
   if(dueMatch(d.debtDue,false))add('Debt',d,'',false,d.debtDue);
   else if(key>d.debtDue&&d.debtMonths&&debtPlan(d).some(r=>r.date===key&&r.left))add('Debt',d,'',false,key)
  }
  for(const g of savingsRecords())if(validCalendarDate(g.savingsDue)&&dueMatch(g.savingsDue,savingsReached(g)))add('Savings',g,'',savingsReached(g),g.savingsDue);
  for(const h of holidaysFor(key))add('Holiday',{values:[h.name],holidayType:h.type},'',false);
 }
 return rows.sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||Number(a.done)-Number(b.done)||plannerPriorities.indexOf(b.item.priority||'Normal')-plannerPriorities.indexOf(a.item.priority||'Normal'));
}
function plannerRows(key){return syncRows(key)}
const syncPages={Task:'Tasks',Plan:'Planner',Habit:'Habits',Goal:'Goals',Schedule:'Schedules',Debt:'Debt Tracker',Savings:'Savings',Event:'Calendar',Holiday:'Calendar'};
function syncCanToggle(r,key){
 return ['Task','Plan','Schedule'].includes(r.kind)||(r.kind==='Habit'&&key===dateKey()&&habitDueList(key).includes(r.item))||(r.kind==='Goal'&&(r.done||goalCanAchieve(r.item)));
}
function syncSetDone(r,key,checked){
 const item=r.item;
 if(r.kind==='Task')setTaskDone(item,checked);
 else if(r.kind==='Plan')item.done=checked;
 else if(r.kind==='Goal')setGoalDone(item,checked);
 else if(r.kind==='Habit'){if(!item.habitStart)item.habitStart=key;if(!item.history)item.history={};if(checked)item.history[key]=true;else delete item.history[key]}
 else if(r.kind==='Schedule'){if(!item.scheduleDate){scheduleMigrate(item);if(key<item.scheduleDate)item.scheduleDate=key}if(!item.scheduleHistory)item.scheduleHistory={};if(checked)item.scheduleHistory[key]=true;else delete item.scheduleHistory[key]}
}
function syncOpen(r,key){
 const target=syncPages[r.kind];if(!target)return;
 if(organizerPages.includes(page)&&organizerPages.includes(target)&&validCalendarDate(key)){organizerSwitch(target,key);return}
 const origin=page,originDate=origin==='Planner'?plannerDate:origin==='Calendar'?calendarDate:'';
 const originBack=origin==='Planner'?plannerBack:calendarBack,originView=plannerView,originFilter=calendarFilter;
 if(target==='Calendar'){calendarDate=key;calendarFilter='All entries'}
 if(target==='Schedules'&&page==='Planner')plannerDate=key;
 go(target);
 if(target==='Tasks'&&r.item){const d=r.item.dayKey;taskFilter=r.item.done?'Completed':d&&d>dateKey()?'Upcoming':d&&d<dateKey()?'Overdue':'Today';render()}
 if(target==='Planner'&&validCalendarDate(key)&&plannerDate!==key){plannerDate=key;plannerView='Day';plannerDraft=null;render()}
 if(target==='Schedules'&&validCalendarDate(key)&&scheduleDate!==key){scheduleDate=key;scheduleDraft=null;render()}
 if(target==='Calendar'&&validCalendarDate(key)&&calendarDate!==key){calendarDate=key;calendarDraft=null;render()}
 if(['Planner','Calendar'].includes(origin)&&['Habits','Goals','Savings'].includes(target))syncBackContext={target,origin,originDate,originBack,originView,originFilter};
 if(target==='Savings'&&savingsRecords().includes(r.item))savingsOpen(r.item);
 if(target==='Debt Tracker'&&debtRecords().includes(r.item))debtOpen(r.item);
}
let syncBackContext=null;
function syncBackAction(){const c=syncBackContext;if(!c||c.target!==page)return null;syncBackContext=null;go(c.origin);if(c.origin==='Planner'){plannerDate=c.originDate;plannerBack=c.originBack;plannerView=c.originView;plannerDraft=null}else{calendarDate=c.originDate;calendarBack=c.originBack;calendarFilter=c.originFilter;calendarDraft=null}render();return true}
function syncLabel(r,key){
 const parts=[r.kind];
 if(r.kind==='Schedule')parts.push(scheduleRange(r.item));else if(r.time)parts.push(r.time);
 if(r.kind==='Holiday')parts.push(holidayTypes[r.item.holidayType]);
 if(r.kind==='Debt')parts.push('Payment due');
 if(r.kind==='Savings')parts.push('Target date');
 if(r.kind==='Goal')parts.push('Target date');
 if(r.date&&r.date<key&&!r.done)parts.push('Overdue · '+r.date);
 return parts.join(' · ');
}
function syncCheckbox(r,key,commit){
 if(!syncCanToggle(r,key))return null;
 const ch=el('input');ch.type='checkbox';ch.checked=r.done;
 ch.setAttribute('aria-label','Complete '+r.kind.toLowerCase()+' '+r.item.values[0]);
 ch.onchange=()=>{if((page==='My Day'&&dateKey()!==key)||!syncCanToggle(r,key)){render();return}commit(()=>syncSetDone(r,key,ch.checked),ch.checked?r.kind+' completed.':r.kind+' reopened.')};
 return ch
}
let dayAgendaOpen=false;
function renderDayAgenda(key){
 const panel=el('section',null,'day-paper day-sync-agenda');
 const rows=syncRows(key,{undated:true,overdue:true});
 const actionable=rows.filter(r=>['Task','Plan','Habit','Goal','Schedule'].includes(r.kind));
 const pending=actionable.filter(r=>!r.done).length,completed=actionable.length-pending;
 const notices=rows.length-actionable.length;
 const heading=el('div',null,'day-sync-heading');
 heading.append(el('h2','Today’s agenda','day-ribbon'),btn(dayAgendaOpen?'Hide agenda ▴':'Show agenda ▾',()=>{dayAgendaOpen=!dayAgendaOpen;render()},'day-sync-toggle'));
 heading.children[1].setAttribute('aria-expanded',String(dayAgendaOpen));panel.append(heading);
 panel.append(el('p',completed+' / '+actionable.length+' activities completed · '+pending+' pending'+(notices?' · '+notices+' events / deadlines':''),'day-sync-summary'));
 const links=el('div',null,'day-sync-links');
 links.append(btn('Calendar ›',()=>syncOpen({kind:'Event'},key)),btn('Planner ›',()=>syncOpen({kind:'Plan'},key)));
 panel.append(links);
 const visible=dayAgendaOpen?rows:rows.filter(r=>!r.done).slice(0,2);
 if(!rows.length)panel.append(el('p','Nothing listed for today.','day-sync-empty'));
 if(visible.length){const list=el('div',null,'day-sync-list');for(const r of visible){
  const line=el('div',null,'day-sync-row'),check=syncCheckbox(r,key,dayCommit);
  if(check)line.append(check);
  const copy=el('div',null,'day-sync-copy');copy.append(el('strong',r.item.values[0],r.done?'task-done':''),el('small',syncLabel(r,key)));line.append(copy);
  const open=btn('›',()=>syncOpen(r,r.date||key),'day-sync-open');open.setAttribute('aria-label','Open agenda '+r.kind.toLowerCase()+' '+r.item.values[0]);line.append(open);list.append(line)
 }panel.append(list)}
 if(!dayAgendaOpen&&rows.length>visible.length)panel.append(el('p','Show agenda to see all '+rows.length+' items.','day-sync-empty'));
 const through=habitShift(key,7),future=[];
 for(const [kind,items,dateOf,doneOf] of [
  ['Task',db.Tasks||[],x=>x.dayKey,x=>x.done],['Plan',db.Planner||[],x=>x.planDate,x=>x.done],
  ['Goal',db.Goals||[],x=>x.targetDate,x=>x.done],['Debt',debtRecords(),x=>x.debtDue,debtClosed],['Savings',savingsRecords(),x=>x.savingsDue,savingsReached]
 ])for(const item of items){const date=dateOf(item);if(validCalendarDate(date)&&date>key&&date<=through&&!doneOf(item))future.push({kind,item,date})}
 future.sort((a,b)=>a.date.localeCompare(b.date));
 if(future.length){
  panel.append(el('p','Next 7 days: '+future.length+' upcoming tasks, plans or targets.','day-sync-summary'));
  if(dayAgendaOpen){const up=el('div',null,'day-sync-list');for(const r of future.slice(0,4)){const b=btn(r.date+' · '+r.item.values[0]+' · '+r.kind+' ›',()=>syncOpen(r,r.date),'day-sync-upcoming');up.append(b)}if(future.length>4)up.append(btn('View next due date in Planner ›',()=>syncOpen({kind:'Plan'},future[4].date),'day-sync-upcoming'));panel.append(up)}
 }
 return panel;
}
function plannerCommit(action,message){
 const prev=JSON.stringify(db);
 try{gardenSyncRewards();const before=gardenState().earned;action();gardenSyncRewards();const gained=gardenState().earned-before;save();plannerMessage=gained?'🌱 '+gained+' seed earned! '+message:message}
 catch{db=JSON.parse(prev);plannerEdit=null;plannerDraft=null;plannerMessage='Unable to save. Your previous data was kept.';render();return false}
 render();return true
}
function plannerSetDate(key){if(!key||!/^\d{4}-\d{2}-\d{2}$/.test(key))return;plannerDate=key;if(!plannerEdit&&!plannerDraft?.name)plannerDraft=null;render()}
function renderPlanner(){
 const today=dateKey();if(!plannerDate)plannerDate=today;
 const formCard=card(plannerEdit?'Edit plan':'Add a plan',true),form=el('form',null,'planner-form');
 if(!plannerDraft)plannerDraft={name:plannerEdit?.values?.[0]||'',date:plannerEdit?(plannerEdit.planDate||''):plannerDate,time:plannerEdit?.planTime||'',priority:plannerEdit?.priority||'Normal',notes:plannerEdit?.notes||''};
 function field(label,k,type,opts){
  const wrap=el('label',null,'task-field planner-field-'+k);wrap.append(el('span',label));const input=el(opts?'select':type==='textarea'?'textarea':'input');
  if(opts)for(const v of opts)input.append(el('option',v));else if(type!=='textarea')input.type=type;
  input.value=plannerDraft[k];input.setAttribute('aria-label',label);input.oninput=input.onchange=()=>plannerDraft[k]=input.value;wrap.append(input);form.append(wrap);return input;
 }
 const name=field('Plan name','name','text');name.required=true;name.maxLength=100;name.placeholder='What are you planning?';
 const date=field('Plan date (optional)','date','date'),time=field('Time (optional)','time','time'),priority=field('Priority','priority','select',plannerPriorities),notes=field('Plan notes (optional)','notes','textarea');notes.maxLength=600;notes.rows=2;
 const actions=el('div',null,'task-form-actions'),submit=el('button',plannerEdit?'Save changes':'Add plan','primary');submit.type='submit';actions.append(submit);
 if(plannerEdit){const cancel=btn('Cancel',()=>{plannerEdit=null;plannerDraft=null;plannerMessage='';render()});cancel.type='button';actions.append(cancel)}
 form.append(actions);
 function readPlan(){
  plannerDraft={name:name.value,date:date.value,time:time.value,priority:priority.value,notes:notes.value};
  const title=name.value.trim().slice(0,100),d=date.value,t=time.value;
  if(!title){plannerMessage='Enter a plan name.';render();return null}
  if(d&&!/^\d{4}-\d{2}-\d{2}$/.test(d)){plannerMessage='Enter a valid date.';render();return null}
  if(t&&!d){plannerMessage='Choose a date before adding a time.';render();return null}
  if(t&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)){plannerMessage='Enter a valid time.';render();return null}
  return {title,planDate:d,planTime:t,priority:plannerPriorities.includes(priority.value)?priority.value:'Normal',notes:notes.value.trim().slice(0,600)}
 }
 form.onsubmit=e=>{
  e.preventDefault();const data=readPlan();if(!data)return;newEntryPage='';const editing=plannerEdit;plannerEdit=null;plannerDraft=null;if(data.planDate)plannerDate=data.planDate;
  plannerCommit(()=>{if(editing){editing.values[0]=data.title;Object.assign(editing,data);delete editing.title}else list('Planner').push({values:[data.title],done:false,planDate:data.planDate,planTime:data.planTime,priority:data.priority,notes:data.notes,createdAt:new Date().toISOString()})},editing?'Plan updated.':'Plan added.');
 };
 if(plannerEdit&&!plannerEdit.done){
  const convert=el('div',null,'planner-convert');convert.append(el('p','Move this plan to another tool without duplicating it.'));
  for(const to of ['Tasks','Calendar']){const b=btn(to==='Tasks'?'Move to Tasks':'Move to Calendar',()=>{
   const data=readPlan();if(!data)return;if(to==='Calendar'&&!data.planDate){plannerMessage='Choose a date before moving to Calendar.';render();return}
   if(!confirm('Move this plan to '+to+'? It will no longer be a standalone plan.'))return;
   const editing=plannerEdit;plannerEdit=null;plannerDraft=null;if(data.planDate)plannerDate=data.planDate;
   plannerCommit(()=>{if(to==='Tasks')list('Tasks').push({values:[data.title],done:false,dayKey:data.planDate,period:data.planTime?(+data.planTime.slice(0,2)<12?'Morning':+data.planTime.slice(0,2)<18?'Afternoon':'Evening'):'',planTime:data.planTime,priority:data.priority,notes:data.notes,createdAt:new Date().toISOString()});
    else list('Calendar').push({values:[data.title,data.planDate],done:false,planTime:data.planTime,priority:data.priority,notes:data.notes});
    db.Planner=db.Planner.filter(x=>x!==editing)},'Plan moved to '+to+'.');
  });b.type='button';convert.append(b)}form.append(convert)
 }
 formCard.append(form);
 if(plannerMessage){const msg=el('p',plannerMessage,'task-status');msg.setAttribute('role','status');formCard.append(msg)}
 const agenda=card('My agenda',true),controls=el('div',null,'planner-controls'),views=el('div',null,'planner-views');
 for(const view of ['Day','Week']){const b=btn(view,()=>{plannerView=view;render()},'task-filter');b.setAttribute('aria-label',view+' view');b.setAttribute('aria-pressed',String(view===plannerView));views.append(b)}
 const jump=btn('Today',()=>plannerSetDate(today),'task-filter');views.append(jump);controls.append(views);
 const nav=el('div',null,'planner-nav'),prev=btn('‹',()=>plannerSetDate(habitShift(plannerDate,plannerView==='Week'?-7:-1))),next=btn('›',()=>plannerSetDate(habitShift(plannerDate,plannerView==='Week'?7:1)));prev.setAttribute('aria-label','Previous '+plannerView.toLowerCase());next.setAttribute('aria-label','Next '+plannerView.toLowerCase());
 const picker=el('input');picker.type='date';picker.value=plannerDate;picker.setAttribute('aria-label','Agenda date');picker.onchange=()=>plannerSetDate(picker.value);nav.append(prev,picker,next);controls.append(nav);agenda.append(controls);
 const dates=plannerView==='Week'?Array.from({length:7},(_,i)=>habitShift(plannerWeekStart(plannerDate),i)):[plannerDate];
 function renderGroup(key,rows){
  const group=el('section',null,'planner-date-group'),heading=el('h3',key?(key===today?'Today · ':'')+plannerDateLabel(key):'Unscheduled');group.append(heading);
  if(!rows.length)group.append(el('p','Nothing planned.','task-empty'));
  for(const entry of rows){const {item,kind,time,done}=entry;
   const row=el('article',null,'planner-row'),main=el('div',null,'planner-row-main'),copy=el('div',null,'planner-copy');
   const check=syncCheckbox(entry,key,plannerCommit);if(check)main.append(check);
   copy.append(el('strong',item.values[0],done?'task-done':''));
   const meta=el('div',null,'task-meta');meta.append(el('span',kind,'planner-kind planner-kind-'+kind.toLowerCase()));if(time&&kind!=='Schedule')meta.append(el('span',organizerTime(time)));if(kind==='Schedule')meta.append(el('span',organizerRange(item)));if(kind==='Debt')meta.append(el('span','Payment due'));if(kind==='Goal'||kind==='Savings')meta.append(el('span','Target date'));if(kind==='Holiday')meta.append(el('span',holidayTypes[item.holidayType]));if(kind==='Task'&&item.period)meta.append(el('span',item.period));if(item.priority)meta.append(el('span',item.priority+' priority','task-priority task-priority-'+item.priority.toLowerCase()));copy.append(meta);
   if(item.notes)copy.append(el('p',item.notes,'task-note'));main.append(organizerIcon(kind,item.values[0]),copy);row.append(main);
   const buttons=el('div',null,'task-row-actions');
   if(kind==='Plan'){const edit=btn('Edit',()=>{plannerEdit=item;plannerDraft=null;plannerMessage='';render();window.scrollTo(0,0)});edit.setAttribute('aria-label','Edit plan '+item.values[0]);const del=btn('Delete',()=>{if(!confirm('Delete this plan?'))return;if(plannerEdit===item){plannerEdit=null;plannerDraft=null}plannerCommit(()=>{db.Planner=db.Planner.filter(p=>p!==item)},'Plan deleted.')});del.setAttribute('aria-label','Delete plan '+item.values[0]);buttons.append(edit,del)}
   else{const open=btn('Open '+syncPages[kind],()=>syncOpen(entry,key));open.setAttribute('aria-label','Open '+kind.toLowerCase()+' '+item.values[0]);buttons.append(open)}
   bloomOptions(row,main,buttons,item.values[0]);group.append(row)
  }
  agenda.append(group);
 }
 for(const key of dates)renderGroup(key,plannerRows(key));
 const unscheduled=plannerRows('');if(unscheduled.length)renderGroup('',unscheduled);
}
// Philippine nationwide holidays: official annual proclamations, plus a provisional online fallback for other years.
const phHolidayDates={
 2026:{regular:{'01-01':'New Year’s Day','03-20':'Eid al-Fitr','04-02':'Maundy Thursday','04-03':'Good Friday','04-09':'Araw ng Kagitingan','05-01':'Labor Day','05-27':'Eid al-Adha','06-12':'Independence Day','08-31':'National Heroes Day','11-30':'Bonifacio Day','12-25':'Christmas Day','12-30':'Rizal Day'},special:{'02-17':'Chinese New Year','04-04':'Black Saturday','08-21':'Ninoy Aquino Day','11-01':'All Saints’ Day','11-02':'All Souls’ Day','12-08':'Feast of the Immaculate Conception','12-24':'Christmas Eve','12-31':'Last Day of the Year'},working:{'02-25':'EDSA People Power Revolution Anniversary'}},
 2027:{regular:{'01-01':'New Year’s Day','03-25':'Maundy Thursday','03-26':'Good Friday','04-09':'Araw ng Kagitingan','05-01':'Labor Day','06-12':'Independence Day','08-30':'National Heroes Day','11-30':'Bonifacio Day','12-25':'Christmas Day','12-30':'Rizal Day'},special:{'02-06':'Chinese New Year','03-27':'Black Saturday','08-21':'Ninoy Aquino Day','11-01':'All Saints’ Day','11-02':'All Souls’ Day','12-08':'Feast of the Immaculate Conception','12-24':'Christmas Eve','12-31':'Last Day of the Year'},working:{'02-25':'EDSA People Power Revolution Anniversary'}}
};
const holidayTypes={regular:'Regular holiday',special:'Special non-working day',working:'Special working day',provisional:'Unverified holiday'};
let calendarDate='',calendarEdit=null,calendarDraft=null,calendarMessage='',calendarFilter='All entries',calendarView='Month',holidayCache={},holidayRequests={};
try{holidayCache=JSON.parse(localStorage.getItem('alpha-ph-holiday-cache'))||{}}catch{}
function validCalendarDate(key){return typeof key==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(key)&&!isNaN(new Date(key+'T12:00:00').getTime())&&dateKey(new Date(key+'T12:00:00'))===key}
function phHolidays(year){
 if(phHolidayDates[year])return Object.entries(phHolidayDates[year]).flatMap(([type,dates])=>Object.entries(dates).map(([day,name])=>({date:year+'-'+day,name,type}))).sort((a,b)=>a.date.localeCompare(b.date));
 return Array.isArray(holidayCache[year]?.rows)?holidayCache[year].rows.filter(h=>validCalendarDate(h.date)&&h.date.startsWith(year+'-')&&typeof h.name==='string').map(h=>({...h,type:'provisional'})):[];
}
function holidaysFor(key){return key?phHolidays(+key.slice(0,4)).filter(h=>h.date===key):[]}
function parseHolidayFeed(payload,year){
 if(!Array.isArray(payload))throw Error('Invalid holiday response');
 return payload.filter(h=>h&&validCalendarDate(h.date)&&h.date.startsWith(year+'-')&&h.nationalHoliday===true&&h.countryCode==='PH'&&!(Array.isArray(h.subdivisionCodes)&&h.subdivisionCodes.length)&&typeof (h.localName||h.name)==='string')
 .map(h=>({date:h.date,name:(h.localName||h.name).trim().slice(0,160),type:'provisional'})).filter(h=>h.name)
}
async function syncHolidayYear(year,force=false){
 if(phHolidayDates[year]||holidayRequests[year]==='loading')return;
 if(!force&&(holidayRequests[year]||Date.now()-(holidayCache[year]?.saved||0)<86400000))return;
 if(typeof fetch!=='function'){holidayRequests[year]='unavailable';return}
 holidayRequests[year]='loading';
 try{const response=await fetch('https://nagerholidays.com/api/v4/Holidays/PH/'+year,{cache:'no-store'});if(!response.ok)throw Error('Holiday service unavailable');const rows=parseHolidayFeed(await response.json(),year);holidayCache[year]={saved:Date.now(),rows};try{localStorage.setItem('alpha-ph-holiday-cache',JSON.stringify(holidayCache))}catch{}holidayRequests[year]='ready'}catch{holidayRequests[year]='unavailable'}
 if(page==='Calendar'&&+calendarDate.slice(0,4)===year)render();
}

function calendarRepeatRule(e){return ['Once','Daily','Weekly','Monthly','Yearly'].includes(e.repeatRule)?e.repeatRule:(e.repeatYearly===true?'Yearly':'Once')}
function calendarEventOccurs(e,key){
 const start=e.values?.[1],rule=calendarRepeatRule(e),until=validCalendarDate(e.repeatUntil)?e.repeatUntil:'';
 if(!validCalendarDate(start)||!validCalendarDate(key)||key<start||until&&key>until)return false;
 if(rule==='Once')return key===start;
 if(rule==='Daily')return true;
 const a=new Date(start+'T12:00:00'),b=new Date(key+'T12:00:00');
 if(rule==='Weekly')return a.getDay()===b.getDay();
 if(rule==='Monthly')return a.getDate()===b.getDate();
 if(rule==='Yearly')return start.slice(5)===key.slice(5);
 return false;
}
function calendarEventsFor(key){return key?(Array.isArray(db.Calendar)?db.Calendar:[]).filter(e=>calendarEventOccurs(e,key)):[]}
function calendarIcsEscape(value){return String(value||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')}
function calendarIcsUnescape(value){return String(value||'').replace(/\\n/gi,'\n').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\')}
function calendarIcsDate(value){
 const raw=String(value||'').trim();
 const m=raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
 if(!m)return null;
 const date=m[1]+'-'+m[2]+'-'+m[3];
 if(!validCalendarDate(date))return null;
 let time='';
 if(m[4])time=m[4]+':'+m[5];
 if(m[7]){const utc=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||'0')));return {date:dateKey(utc),time:utc.getHours().toString().padStart(2,'0')+':'+utc.getMinutes().toString().padStart(2,'0')}}
 return {date,time};
}
function calendarParseICS(source){
 if(typeof source!=='string'||source.length>2*1024*1024)throw Error('The calendar file is too large or unreadable (maximum 2 MB).');
 const lines=source.replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n'),unfolded=[];
 for(const line of lines){if(/^[ \t]/.test(line)&&unfolded.length)unfolded[unfolded.length-1]+=line.slice(1);else unfolded.push(line)}
 const events=[];let current=null;
 for(const line of unfolded){
  if(line==='BEGIN:VEVENT'){current={};continue}
  if(line==='END:VEVENT'&&current){
   const start=calendarIcsDate(current.DTSTART),summary=calendarIcsUnescape(current.SUMMARY||'Untitled event').trim();
   if(start&&summary){
    const ruleLine=current.RRULE||'',freq=(ruleLine.match(/(?:^|;)FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;|$)/i)||[])[1]||'';
    const untilRaw=(ruleLine.match(/(?:^|;)UNTIL=([^;]+)/i)||[])[1]||'';
    const untilParsed=calendarIcsDate(untilRaw);
    const cats=(current.CATEGORIES||'').toLowerCase();
    const eventType=/birthday/.test(cats)?'Birthday':/anniversary/.test(cats)?'Anniversary':'Event';
    events.push({
     values:[summary.slice(0,100),start.date],
     planTime:start.time,
     eventType,
     notes:calendarIcsUnescape(current.DESCRIPTION||'').slice(0,600),
     repeatRule:freq?({DAILY:'Daily',WEEKLY:'Weekly',MONTHLY:'Monthly',YEARLY:'Yearly'}[freq]):'Once',
     repeatYearly:freq==='YEARLY',
     repeatUntil:untilParsed?.date||'',
     sourceUid:(current.UID||'').slice(0,180)
    });
   }
   current=null;
   if(events.length>500)throw Error('The calendar file contains more than 500 events.');
   continue;
  }
  if(!current)continue;
  const p=line.indexOf(':');if(p<0)continue;
  const key=line.slice(0,p).split(';')[0].toUpperCase(),value=line.slice(p+1);
  if(['DTSTART','SUMMARY','DESCRIPTION','RRULE','UID','CATEGORIES'].includes(key))current[key]=value;
 }
 return events;
}
function calendarExportICS(){
 const year=Number(calendarDate.slice(0,4)),events=(Array.isArray(db.Calendar)?db.Calendar:[]).map(e=>({...e}));
 const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AlphaLifaLounge//Smart Calendar 3.0.6//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 const add=(name,date,time,rule,until,notes,uid,type)=>{
  rows.push('BEGIN:VEVENT','UID:'+calendarIcsEscape(uid||('alpha-'+date+'-'+Math.random().toString(36).slice(2)+'@alphalifa.local')),'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''));
  rows.push('DTSTART'+(time?':'+date.replace(/-/g,'')+'T'+time.replace(':','')+'00':';VALUE=DATE:'+date.replace(/-/g,'')));
  rows.push('SUMMARY:'+calendarIcsEscape(name));
  if(notes)rows.push('DESCRIPTION:'+calendarIcsEscape(notes));
  if(rule&&rule!=='Once')rows.push('RRULE:FREQ='+({Daily:'DAILY',Weekly:'WEEKLY',Monthly:'MONTHLY',Yearly:'YEARLY'}[rule]||'YEARLY')+(until?';UNTIL='+until.replace(/-/g,''):''));
  if(type)rows.push('CATEGORIES:'+calendarIcsEscape(type.toUpperCase()));
  rows.push('END:VEVENT');
 };
 for(const e of events){
  const date=e.values?.[1];if(!validCalendarDate(date))continue;
  add(e.values?.[0]||'Event',date,scheduleTimeValid(e.planTime)?e.planTime:'',calendarRepeatRule(e),e.repeatUntil,e.notes,e.sourceUid||'',e.eventType||'Event');
 }
 for(const h of phHolidays(year))add(h.name,h.date,'','Once','','','holiday-'+h.date+'@alphalifa.local','Holiday');
 rows.push('END:VCALENDAR');
 return rows.join('\r\n')+'\r\n';
}
function calendarDownloadICS(){
 const blob=new Blob([calendarExportICS()],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');
 a.href=url;a.download='AlphaLifaLounge-Calendar-'+calendarDate.slice(0,4)+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function calendarEntries(key){return syncRows(key).map(r=>({name:r.item.values[0],kind:r.kind==='Holiday'?r.item.holidayType:r.kind==='Event'?(r.item.eventType==='Birthday'?'birthday':'event'):r.kind.toLowerCase(),holiday:r.kind==='Holiday'?true:undefined,event:r.kind==='Event'?r.item:undefined,item:r.kind!=='Holiday'&&r.kind!=='Event'?r.item:undefined,row:r,done:r.done}))}
function calendarSyncCommit(action,message){
 const previous=JSON.stringify(db);try{gardenSyncRewards();action();gardenSyncRewards();save();calendarMessage=message}catch{db=JSON.parse(previous);calendarEdit=null;calendarDraft=null;calendarMessage='Unable to save. Your previous data was kept.'}render()
}
function calendarVisibleEntries(key){return calendarEntries(key).filter(e=>calendarFilter==='All entries'||(calendarFilter==='Holidays'&&e.holiday)||(calendarFilter==='Personal events'&&e.event)||(calendarFilter==='Activities'&&['task','habit','plan','schedule'].includes(e.kind))||(calendarFilter==='Deadlines'&&['debt','goal','savings'].includes(e.kind)))}
function calendarChoose(key){if(!validCalendarDate(key))return;calendarDate=key;if(!calendarEdit){if(calendarDraft)calendarDraft.date=key}calendarMessage='';render()}
function renderCalendar(){
 if(!validCalendarDate(calendarDate))calendarDate=dateKey();
 const today=dateKey(),d=new Date(calendarDate+'T12:00:00'),year=d.getFullYear(),month=d.getMonth(),monthText=d.toLocaleDateString(undefined,{month:'long',year:'numeric'}),monthKey=calendarDate.slice(0,7);
 const c=card('Philippine calendar 🇵🇭',true),nav=el('div',null,'calendar-nav');
 function shiftCalendar(delta){
  const date=new Date(calendarDate+'T12:00:00');
  if(calendarView==='Week')date.setDate(date.getDate()+delta*7);
  else{const last=new Date(year,month+delta+1,0,12).getDate();date.setFullYear(year,month+delta,Math.min(d.getDate(),last))}
  calendarChoose(dateKey(date))
 }
 const prev=btn('‹',()=>shiftCalendar(-1)),next=btn('›',()=>shiftCalendar(1));prev.setAttribute('aria-label','Previous '+calendarView.toLowerCase());next.setAttribute('aria-label','Next '+calendarView.toLowerCase());
 let viewLabel=monthText;
 if(calendarView==='Week'){
  const ws=new Date(calendarDate+'T12:00:00');ws.setDate(ws.getDate()-((ws.getDay()+6)%7));
  const we=new Date(ws);we.setDate(we.getDate()+6);
  viewLabel=ws.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' – '+we.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
 }
 nav.append(prev,el('strong',viewLabel),next);c.append(nav);
 const viewControls=el('div',null,'calendar-view-controls');
 for(const view of ['Month','Week']){const b=btn(view,()=>{calendarView=view;render()},'task-filter');b.setAttribute('aria-pressed',String(calendarView===view));viewControls.append(b)}
 c.append(viewControls);
 const jump=el('div',null,'calendar-jump'),picker=el('input');picker.type='date';picker.value=calendarDate;picker.setAttribute('aria-label','Calendar date');picker.onchange=()=>calendarChoose(picker.value);jump.append(btn('Today',()=>calendarChoose(today)),picker);c.append(jump);
 const filterRow=el('label',null,'calendar-filter'),filter=el('select');filter.setAttribute('aria-label','Calendar entries filter');
 for(const option of ['All entries','Holidays','Personal events','Activities','Deadlines'])filter.append(el('option',option));
 filter.value=calendarFilter;filter.onchange=()=>{calendarFilter=filter.value;render()};filterRow.append(el('span','Show'),filter);c.append(filterRow);
 const exchange=el('div',null,'calendar-tools');
 exchange.append(btn('Export calendar (.ics)',calendarDownloadICS,'task-filter'));
 const importLabel=el('label',null,'calendar-import-button');importLabel.append(el('span','Import calendar (.ics)'));
 const importFile=el('input');importFile.type='file';importFile.accept='.ics,text/calendar';importFile.setAttribute('aria-label','Import an iCalendar file');importLabel.append(importFile);exchange.append(importLabel);c.append(exchange);
 importFile.onchange=async()=>{
  const file=importFile.files?.[0];if(!file)return;
  try{
   const imported=calendarParseICS(await file.text());
   if(!imported.length)throw Error('No valid calendar events were found in this file.');
   const old=JSON.stringify(db),existing=new Set((db.Calendar||[]).map(e=>e.sourceUid).filter(Boolean));
   const fresh=imported.filter(e=>{if(!e.sourceUid)e.sourceUid='import-'+reminderHash(JSON.stringify(e));if(existing.has(e.sourceUid))return false;existing.add(e.sourceUid);return true});
   if(!fresh.length){calendarMessage='No new events imported; these events may already be in your calendar.';render();return}
   try{list('Calendar').push(...fresh);save();calendarMessage=fresh.length+' calendar event'+(fresh.length===1?'':'s')+' imported. Existing events were kept.'}
   catch{db=JSON.parse(old);calendarMessage='Import could not be saved. Your existing calendar was kept.'}
  }catch(err){calendarMessage=err.message||'Unable to import this calendar file.'}
  importFile.value='';render()
 };
 const grid=el('div',null,'calendar-grid'+(calendarView==='Week'?' calendar-week-view':''));
 for(const w of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])grid.append(el('span',w,'calendar-weekday'));
 const addCalendarCell=(key,label)=>{
  const entries=calendarVisibleEntries(key),b=btn(label,()=>calendarChoose(key),'calendar-cell'+(key===today?' calendar-today':'')+(key===calendarDate?' calendar-selected':''));
  b.setAttribute('aria-label','Select '+key+(entries.length?' · '+entries.map(e=>e.name).join(', '):''));b.setAttribute('aria-pressed',String(key===calendarDate));
  if(entries.length){const dots=el('span',null,'calendar-dots');for(const k of [...new Set(entries.map(e=>e.kind))])dots.append(el('i',null,'calendar-dot cal-'+k));b.append(dots)}
  grid.append(b)
 };
 if(calendarView==='Month'){
  const offset=(new Date(year,month,1,12).getDay()+6)%7,days=new Date(year,month+1,0,12).getDate();
  for(let i=0;i<offset;i++)grid.append(el('span',null,'calendar-blank'));
  for(let i=1;i<=days;i++)addCalendarCell(dateKey(new Date(year,month,i,12)),String(i));
 }else{
  const weekStart=new Date(calendarDate+'T12:00:00');weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));
  for(let i=0;i<7;i++){const date=new Date(weekStart);date.setDate(date.getDate()+i);const key=dateKey(date);addCalendarCell(key,date.toLocaleDateString(undefined,{day:'numeric'}))}
 }
 c.append(grid);const legend=el('div',null,'calendar-legend');
 for(const [k,label] of [...Object.entries(holidayTypes),['event','Event'],['birthday','Birthday'],['task','Task'],['plan','Plan'],['schedule','Schedule'],['debt','Debt due'],['habit','Habit'],['goal','Goal due'],['savings','Savings target']]){if(k==='provisional'&&phHolidayDates[year])continue;const x=el('span',null,'calendar-key');x.append(el('i',null,'calendar-dot cal-'+k),el('span',label));legend.append(x)}c.append(legend);
 const holidays=card('National holidays · '+monthText,true),monthHolidays=phHolidays(year).filter(h=>h.date.startsWith(monthKey));
 for(const h of monthHolidays){const b=btn('',()=>calendarChoose(h.date),'calendar-holiday-row');b.append(el('strong',h.date.slice(-2)),el('span',h.name),el('span',holidayTypes[h.type],'calendar-tag cal-'+h.type));holidays.append(b)}
 if(!monthHolidays.length)holidays.append(el('p','No listed nationwide holidays this month.','task-empty'));
 if(phHolidayDates[year])holidays.append(el('p',year===2026?'Official: Proclamations 1006, 1189 and 1264. Nationwide dates only.':'Official: Proclamation 1427. Eid dates will be declared separately; local holidays are not included.','calendar-source'));
 else{syncHolidayYear(year);const state=holidayRequests[year];holidays.append(el('p',state==='loading'?'Checking online holiday service…':state==='unavailable'?'Online holiday service unavailable. Any cached dates are provisional.':'Third-party dates (Nager.Date); verify official Philippine proclamations. Some holidays may be missing.','calendar-source'));const refresh=btn('Refresh holiday dates',()=>{syncHolidayYear(year,true);render()});refresh.disabled=state==='loading';holidays.append(refresh)}
 const agenda=card('Selected day · '+plannerDateLabel(calendarDate),true);
 const entries=calendarVisibleEntries(calendarDate);if(!entries.length)agenda.append(el('p','No matching entries for this date.','task-empty'));
 for(const e of entries){const r=el('article',null,'calendar-entry'),copy=el('div',null,'calendar-entry-copy');copy.append(el('strong',e.name,e.done?'task-done':''),el('span',e.holiday?holidayTypes[e.kind]:e.event?(e.event.eventType||'Event')+(calendarRepeatRule(e.event)!=='Once'?' · '+calendarRepeatRule(e.event):'')+(e.event.planTime?' · '+organizerTime(e.event.planTime):''):e.kind==='task'?'Task':e.kind==='schedule'?'Schedule · '+organizerRange(e.item):e.kind==='debt'?'Debt payment due':e.kind==='habit'?'Habit':e.kind==='goal'?'Goal target':e.kind==='savings'?'Savings target':'Plan','calendar-tag cal-'+e.kind));if(e.event?.notes)copy.append(el('p',e.event.notes,'task-note'));if(e.row.time&&!e.event&&e.kind!=='schedule')copy.append(el('span',organizerTime(e.row.time),'schedule-time'));r.append(organizerIcon(e.row.kind,e.name),copy);
 if(e.event){const edit=btn('Edit',()=>{calendarEdit=e.event;calendarDraft=null;calendarMessage='';render()});edit.setAttribute('aria-label','Edit event '+e.name);const del=btn('Delete',()=>{if(!confirm('Delete this event (including recurring dates)?'))return;db.Calendar=db.Calendar.filter(x=>x!==e.event);if(calendarEdit===e.event){calendarEdit=null;calendarDraft=null}save();calendarMessage='Event deleted.';render()});del.setAttribute('aria-label','Delete event '+e.name);const buttons=el('div',null,'task-row-actions');buttons.append(edit,del);bloomOptions(r,r,buttons,e.name)}
 else if(e.item){const check=syncCheckbox(e.row,calendarDate,calendarSyncCommit);if(check)r.append(check);r.append(btn('Open '+syncPages[e.row.kind],()=>syncOpen(e.row,calendarDate)))}agenda.append(r)}
 const fcard=card(calendarEdit?'Edit event':'Add personal event',true),f=el('form',null,'calendar-form');
 if(!calendarDraft)calendarDraft={name:calendarEdit?.values?.[0]||'',date:calendarEdit?.values?.[1]||calendarDate,time:calendarEdit?.planTime||'',type:calendarEdit?.eventType||'Event',notes:calendarEdit?.notes||'',repeat:calendarRepeatRule(calendarEdit||{}),repeatUntil:calendarEdit?.repeatUntil||''};
 function field(label,k,type,opts){const w=el('label',null,'task-field');w.append(el('span',label));const input=el(opts?'select':type==='textarea'?'textarea':'input');if(opts)for(const v of opts)input.append(el('option',v));else if(type!=='textarea')input.type=type;input.value=calendarDraft[k]??'';input.setAttribute('aria-label',label);input.oninput=input.onchange=()=>calendarDraft[k]=input.value;w.append(input);f.append(w);return input}
 const name=field('Event name','name','text'),date=field('Event date','date','date'),time=field('Time (optional)','time','time'),type=field('Event type','type','select',['Event','Birthday','Appointment','Reminder','Anniversary']),repeat=field('Repeat','repeat','select',['Once','Daily','Weekly','Monthly','Yearly']),repeatUntil=field('Repeat until (optional)','repeatUntil','date'),notes=field('Notes (optional)','notes','textarea');
 name.required=date.required=true;name.maxLength=100;notes.maxLength=600;notes.rows=2;
 type.onchange=()=>{calendarDraft.type=type.value;if(['Birthday','Anniversary'].includes(type.value)&&calendarDraft.repeat==='Once'){calendarDraft.repeat='Yearly';repeat.value='Yearly'}};
 const actions=el('div',null,'task-form-actions'),submit=el('button',calendarEdit?'Save changes':'Add event','primary');submit.type='submit';actions.append(submit);if(calendarEdit){const cancel=btn('Cancel',()=>{calendarEdit=null;calendarDraft=null;calendarMessage='';render()});cancel.type='button';actions.append(cancel)}f.append(actions);
 f.onsubmit=e=>{e.preventDefault();const title=name.value.trim().slice(0,100),rule=repeat.value;if(!title||!validCalendarDate(date.value)||time.value&&!scheduleTimeValid(time.value)||repeatUntil.value&&(!validCalendarDate(repeatUntil.value)||repeatUntil.value<date.value)){calendarMessage='Enter a valid name, date, time and recurrence end date.';render();return}newEntryPage='';calendarFilter='All entries';const item={values:[title,date.value],planTime:time.value,eventType:type.value,notes:notes.value.trim().slice(0,600),repeatRule:rule,repeatUntil:repeatUntil.value,repeatYearly:rule==='Yearly',done:false};const old=JSON.stringify(db);try{if(calendarEdit)Object.assign(calendarEdit,item);else list('Calendar').push(item);save();calendarMessage=calendarEdit?'Event updated.':'Event added.';calendarDate=date.value;calendarEdit=null;calendarDraft=null}catch{db=JSON.parse(old);calendarEdit=null;calendarDraft=null;calendarMessage='Unable to save. Please try again.'}render()};
 fcard.append(f);if(calendarMessage){const msg=el('p',calendarMessage,'task-status');msg.setAttribute('role','status');fcard.append(msg)}
}

// V2.10.0 — recurring schedules and independent per-day activity history.
let scheduleDate='',scheduleView='Day',scheduleEdit=null,scheduleDraft=null,scheduleMessage='',scheduleBack='My Day';
const scheduleRepeats=['Once','Daily','Weekdays','Weekly','Custom'];
const scheduleCategories=['Personal','Work','Study','Home','Wellness','Other'];
const scheduleDayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function scheduleTimeValid(t){return typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)}
function scheduleRecords(){return Array.isArray(db.Schedules)?db.Schedules:[]}
function scheduleOccurs(s,key){
 if(!validCalendarDate(key))return false;
 // Legacy time-only entries represented recurring daily activities.
 if(!s.scheduleDate)return true;
 if(key<s.scheduleDate||s.scheduleEndDate&&key>s.scheduleEndDate)return false;
 const day=habitWeekday(key);
 switch(s.scheduleRepeat){case 'Daily':return true;case 'Weekdays':return day>=1&&day<=5;case 'Weekly':return day===habitWeekday(s.scheduleDate);case 'Custom':return Array.isArray(s.scheduleDays)&&s.scheduleDays.includes(day);default:return key===s.scheduleDate}
}
function scheduleChecked(s,key){return !!(s.scheduleHistory?.[key]||(!s.scheduleDate&&s.done&&key===dateKey()))}
function scheduleStart(s){return scheduleTimeValid(s.scheduleStart)?s.scheduleStart:scheduleTimeValid(s.values?.[1])?s.values[1]:''}
function scheduleDue(key){return scheduleRecords().filter(s=>scheduleOccurs(s,key)).sort((a,b)=>(scheduleStart(a)||'99:99').localeCompare(scheduleStart(b)||'99:99'))}
function scheduleRepeatLabel(s){return !s.scheduleDate?'Daily (legacy)':s.scheduleRepeat==='Custom'?s.scheduleDays.map(d=>scheduleDayNames[d]).join(', '):s.scheduleRepeat||'Once'}
function scheduleRange(s){return scheduleStart(s)?scheduleStart(s)+(s.scheduleEnd?' – '+s.scheduleEnd:''):'Anytime'}
function scheduleMigrate(s){
 if(!s.scheduleDate){s.scheduleDate=dateKey();s.scheduleRepeat='Daily';s.scheduleStart=scheduleStart(s);s.scheduleEnd='';s.scheduleHistory=s.done?{[dateKey()]:true}:{};s.done=false}
}
function scheduleCommit(action,message){
 const previous=JSON.stringify(db);
 try{action();save();scheduleMessage=message;render()}catch{db=JSON.parse(previous);scheduleEdit=null;scheduleDraft=null;scheduleMessage='Unable to save. Your previous data was kept.';render()}
}
function scheduleToggle(s,key,checked){
 if(!scheduleOccurs(s,key))return;
 scheduleCommit(()=>{if(!s.scheduleDate){scheduleMigrate(s);if(key<s.scheduleDate)s.scheduleDate=key}if(!s.scheduleHistory||typeof s.scheduleHistory!=='object')s.scheduleHistory={};if(checked)s.scheduleHistory[key]=true;else delete s.scheduleHistory[key]},checked?'Activity completed.':'Activity reopened.')
}
function scheduleSelect(key){if(!validCalendarDate(key))return;scheduleDate=key;if(!scheduleEdit&&scheduleDraft)scheduleDraft.date=key;scheduleMessage='';render()}
function scheduleOverlap(a,b){const x=scheduleStart(a),y=scheduleStart(b);return !!(x&&y&&a.scheduleEnd&&b.scheduleEnd&&x<b.scheduleEnd&&y<a.scheduleEnd)}
function renderSchedules(){
 if(!validCalendarDate(scheduleDate))scheduleDate=dateKey();
 const today=dateKey(),agenda=card('My timetable',true),controls=el('div',null,'planner-controls'),views=el('div',null,'planner-views');
 for(const view of ['Day','Week']){const b=btn(view,()=>{scheduleView=view;render()},'task-filter');b.setAttribute('aria-label',view+' timetable');b.setAttribute('aria-pressed',String(view===scheduleView));views.append(b)}
 views.append(btn('Today',()=>scheduleSelect(today),'task-filter'));controls.append(views);
 const nav=el('div',null,'planner-nav'),prev=btn('‹',()=>scheduleSelect(habitShift(scheduleDate,scheduleView==='Week'?-7:-1))),next=btn('›',()=>scheduleSelect(habitShift(scheduleDate,scheduleView==='Week'?7:1))),picker=el('input');
 prev.setAttribute('aria-label','Previous timetable '+scheduleView.toLowerCase());next.setAttribute('aria-label','Next timetable '+scheduleView.toLowerCase());picker.type='date';picker.value=scheduleDate;picker.setAttribute('aria-label','Timetable date');picker.onchange=()=>scheduleSelect(picker.value);nav.append(prev,picker,next);controls.append(nav);agenda.append(controls);
 const dates=scheduleView==='Week'?Array.from({length:7},(_,i)=>habitShift(plannerWeekStart(scheduleDate),i)):[scheduleDate];
 for(const key of dates){
  const group=el('section',null,'planner-date-group schedule-day'),activities=scheduleDue(key);
  const heading=el('div',null,'schedule-heading');heading.append(el('h3',(key===today?'Today · ':'')+plannerDateLabel(key)),el('span',activities.filter(s=>scheduleChecked(s,key)).length+' / '+activities.length,'schedule-count'));group.append(heading);
  for(const h of holidaysFor(key))group.append(el('p',h.name+' · '+holidayTypes[h.type],'schedule-holiday'));
  if(!activities.length)group.append(el('p','No scheduled activities.','task-empty'));
  for(const item of activities){
   const r=el('article',null,'schedule-row'),main=el('div',null,'schedule-main'),ch=el('input');ch.type='checkbox';ch.checked=scheduleChecked(item,key);ch.setAttribute('aria-label','Complete '+item.values[0]+' on '+key);ch.onchange=()=>scheduleToggle(item,key,ch.checked);
   const copy=el('div',null,'schedule-copy'),time=el('span',organizerRange(item),'schedule-time');copy.append(time,el('strong',item.values[0],ch.checked?'task-done':''));
   const meta=el('div',null,'task-meta');meta.append(el('span',item.scheduleCategory||'Personal','schedule-category'),el('span',scheduleRepeatLabel(item)));copy.append(meta);
   if(item.notes)copy.append(el('p',item.notes,'task-note'));
   if(activities.some(o=>o!==item&&scheduleOverlap(item,o)))copy.append(el('p','Time overlaps another activity.','schedule-warning'));
   main.append(ch,organizerIcon('Schedule',item.values[0]),copy);r.append(main);
   const actions=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{scheduleEdit=item;scheduleDraft=null;scheduleMessage='';render();$('schedule-editor')?.scrollIntoView?.({block:'start'})}),del=btn('Delete',()=>{if(!confirm('Delete this activity and its recurring instances?'))return;if(scheduleEdit===item){scheduleEdit=null;scheduleDraft=null}scheduleCommit(()=>{db.Schedules=scheduleRecords().filter(x=>x!==item)},'Activity deleted.')});
   edit.setAttribute('aria-label','Edit schedule '+item.values[0]);del.setAttribute('aria-label','Delete schedule '+item.values[0]);actions.append(edit,del);bloomOptions(r,main,actions,item.values[0]);group.append(r)
  }
  agenda.append(group)
 }
 const fcard=card(scheduleEdit?'Edit scheduled activity':'Add scheduled activity',true),f=el('form',null,'schedule-form');fcard.id='schedule-editor';
 if(!scheduleDraft)scheduleDraft={name:scheduleEdit?.values?.[0]||'',date:scheduleEdit?.scheduleDate||scheduleDate,start:scheduleEdit?scheduleStart(scheduleEdit):'',end:scheduleEdit?.scheduleEnd||'',until:scheduleEdit?.scheduleEndDate||'',repeat:scheduleEdit?(scheduleEdit.scheduleRepeat||'Daily'):'Once',days:scheduleEdit?.scheduleDays||[],category:scheduleEdit?.scheduleCategory||'Personal',notes:scheduleEdit?.notes||''};
 function field(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=scheduleDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>scheduleDraft[k]=v.value;w.append(v);f.append(w);return v}
 const name=field('Activity name','name','text'),date=field('Start date','date','date'),start=field('Start time (optional)','start','time'),end=field('End time (optional)','end','time'),repeat=field('Repeat','repeat','select',scheduleRepeats),until=field('Repeat until (optional)','until','date'),category=field('Category','category','select',scheduleCategories),notes=field('Activity notes (optional)','notes','textarea');
 name.required=date.required=true;name.maxLength=100;notes.maxLength=600;notes.rows=2;
 const days=el('div',null,'schedule-days');days.append(el('strong','Repeat on'));
 for(const day of [1,2,3,4,5,6,0]){const w=el('label',null,'schedule-day-option'),ch=el('input');ch.type='checkbox';ch.checked=scheduleDraft.days.includes(day);ch.setAttribute('aria-label','Repeat '+scheduleDayNames[day]);ch.onchange=()=>{scheduleDraft.days=scheduleDraft.days.filter(d=>d!==day);if(ch.checked)scheduleDraft.days.push(day)};w.append(ch,el('span',scheduleDayNames[day]));days.append(w)}
 days.hidden=repeat.value!=='Custom';until.disabled=repeat.value==='Once';repeat.onchange=()=>{scheduleDraft.repeat=repeat.value;days.hidden=repeat.value!=='Custom';until.disabled=repeat.value==='Once'};f.append(days);
 const actions=el('div',null,'task-form-actions'),submit=el('button',scheduleEdit?'Save changes':'Add activity','primary');submit.type='submit';actions.append(submit);
 if(scheduleEdit){const cancel=btn('Cancel',()=>{scheduleEdit=null;scheduleDraft=null;scheduleMessage='';render()});cancel.type='button';actions.append(cancel)}f.append(actions);
 f.onsubmit=e=>{
  e.preventDefault();
  Object.assign(scheduleDraft,{name:name.value,date:date.value,start:start.value,end:end.value,until:until.value,repeat:repeat.value,category:category.value,notes:notes.value});
  const title=name.value.trim().slice(0,100),key=date.value,from=start.value,to=end.value,rep=repeat.value,stop=rep==='Once'?'':until.value;
  if(!title||!validCalendarDate(key)||!scheduleRepeats.includes(rep)||(from&&!scheduleTimeValid(from))||(to&&(!from||!scheduleTimeValid(to)||to<=from))||(stop&&(!validCalendarDate(stop)||stop<key))||(rep==='Custom'&&!scheduleDraft.days.length)){scheduleMessage='Enter a valid name, date, same-day time range, and repeat days.';render();return}
  const data={values:[title,from],scheduleDate:key,scheduleStart:from,scheduleEnd:to,scheduleRepeat:rep,scheduleDays:rep==='Custom'?[...new Set(scheduleDraft.days)].sort():[],scheduleEndDate:stop,scheduleCategory:scheduleCategories.includes(category.value)?category.value:'Other',notes:notes.value.trim().slice(0,600)};
  newEntryPage='';const editing=scheduleEdit;scheduleEdit=null;scheduleDraft=null;scheduleDate=key;
  scheduleCommit(()=>{if(editing){scheduleMigrate(editing);Object.assign(editing,data)}else list('Schedules').push({...data,done:false,scheduleHistory:{}})},editing?'Activity updated.':'Activity added.')
 };
 fcard.append(f);if(scheduleMessage){const msg=el('p',scheduleMessage,'task-status');msg.setAttribute('role','status');fcard.append(msg)}
 // Show saved templates independently so future/expired activities can still be edited.
 const templatesCard=card('All saved activities',true),templates=el('details',null,'schedule-template-list');templates.append(el('summary','Manage '+scheduleRecords().length+' saved activities'));templatesCard.append(templates);
 for(const item of scheduleRecords()){const r=el('div',null,'calendar-entry'),copy=el('div',null,'calendar-entry-copy');copy.append(el('strong',item.values[0]),el('span',scheduleRange(item)+' · '+scheduleRepeatLabel(item)+(item.scheduleDate?' · From '+item.scheduleDate:'')+(item.scheduleEndDate?' until '+item.scheduleEndDate:''),'schedule-time'));const edit=btn('Edit',()=>{scheduleEdit=item;scheduleDraft=null;scheduleMessage='';render();$('schedule-editor')?.scrollIntoView?.({block:'start'})});edit.setAttribute('aria-label','Manage schedule '+item.values[0]);const del=btn('Delete',()=>{if(!confirm('Delete this activity and its recurring instances?'))return;if(scheduleEdit===item){scheduleEdit=null;scheduleDraft=null}scheduleCommit(()=>{db.Schedules=scheduleRecords().filter(x=>x!==item)},'Activity deleted.')});del.setAttribute('aria-label','Remove saved schedule '+item.values[0]);r.append(copy,edit,del);templates.append(r)}
 if(!scheduleRecords().length)templates.append(el('p','No saved activities yet.','task-empty'));
}

// V2.10.1 — deadline-based Pomodoro, persisted locally across navigation/reloads.
const focusModes=['Focus','Short break','Long break'];
const focusDefaults={focus:25,short:5,long:15,cycle:4,goal:60};
let focusNotice='',focusInterval=null,focusBack='My Day';
function focusConfig(){
 if(!db.focusSettings||typeof db.focusSettings!=='object'||Array.isArray(db.focusSettings))db.focusSettings={};
 const cfg=db.focusSettings;
 for(const [key,max] of Object.entries({focus:180,short:60,long:90,cycle:10,goal:720})){
  const n=Number(cfg[key]);cfg[key]=Number.isInteger(n)&&n>=1&&n<=max?n:focusDefaults[key];
 }return cfg
}
function focusDuration(phase){const c=focusConfig();return (phase==='Short break'?c.short:phase==='Long break'?c.long:c.focus)*60000}
function focusState(){
 const s=db.focusTimer;
 if(!s||!focusModes.includes(s.phase)||!['idle','running','paused'].includes(s.status)||!Number.isFinite(s.duration)||s.duration<60000||s.duration>10800000||!Number.isFinite(s.remaining)||s.remaining<0||s.remaining>s.duration||(s.status==='running'&&!Number.isFinite(s.endAt))){
  db.focusTimer={phase:'Focus',status:'idle',duration:focusDuration('Focus'),remaining:focusDuration('Focus'),endAt:null,cycleCount:0,label:'',id:''};
 }
 const t=db.focusTimer;t.cycleCount=Math.max(0,Math.floor(Number(t.cycleCount)||0));t.label=typeof t.label==='string'?t.label.slice(0,100):'';return t
}
function focusHistory(){return Array.isArray(db.focusHistory)?db.focusHistory:[]}
function focusStats(key){const rows=focusHistory().filter(h=>h.date===key);return {count:rows.length,minutes:rows.reduce((n,h)=>n+(Number(h.minutes)||0),0)}}
function focusRemaining(t=focusState(),now=Date.now()){return t.status==='running'?Math.max(0,Math.min(t.duration,t.endAt-now)):t.remaining}
function focusClock(ms){const sec=Math.ceil(ms/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function focusFresh(phase,count=0,label=''){const duration=focusDuration(phase);db.focusTimer={phase,status:'idle',duration,remaining:duration,endAt:null,cycleCount:count,label,id:''};return db.focusTimer}
function focusSave(action,message){
 const old=JSON.stringify(db);
 try{action();save();focusNotice=message;focusEnsureInterval();render();return true}catch{db=JSON.parse(old);focusNotice='Unable to save. Your previous timer data was kept.';focusEnsureInterval();render();return false}
}
function focusFinish(now=Date.now()){
 const s=focusState();if(s.status!=='running'||now<s.endAt)return false;
 const old=JSON.stringify(db);
 try{
  const completed=s.phase==='Focus',count=s.cycleCount+(completed?1:0),cfg=focusConfig(),finished=new Date(s.endAt);
  if(completed){
   if(!Array.isArray(db.focusHistory))db.focusHistory=[];
   if(!db.focusHistory.some(h=>h.id===s.id)){
    db.focusHistory.push({id:s.id,date:dateKey(finished),finishedAt:finished.toISOString(),minutes:s.duration/60000,label:s.label||'Focus session'});
    db.focus=(Number(db.focus)||0)+1;
   }
  }
  const next=completed?(count%cfg.cycle===0?'Long break':'Short break'):'Focus';
  focusFresh(next,count,s.label);save();
  focusNotice=completed?'Wonderful work! Your focus session was saved. Time for a '+next.toLowerCase()+'.':'Break complete. Ready for another focus session?';
  try{reminderFocusFinished(s.phase,s.endAt,now)}catch{}return true
 }catch{db=JSON.parse(old);focusNotice='Session finished, but saving failed. The timer will retry.';return false}
}
function focusEnsureInterval(){
 const running=focusState().status==='running';
 if(running&&focusInterval===null)focusInterval=setInterval(focusTick,250);
 else if(!running&&focusInterval!==null){clearInterval(focusInterval);focusInterval=null}
}
function focusTick(){
 const finished=focusFinish();focusEnsureInterval();
 if(finished&&page==='Focus'){render();return}
 if(page==='Focus'){
  const s=focusState(),remaining=focusRemaining(s),clock=$('focus-clock'),meter=$('focus-meter');
  if(clock)clock.textContent=focusClock(remaining);if(meter)meter.value=Math.max(0,s.duration-remaining)
 }
}
function focusSelect(phase){
 if(!focusModes.includes(phase))return;const s=focusState();if(s.phase===phase)return;
 if(s.status!=='idle'&&!confirm('Switch modes and discard this unfinished session?'))return;
 focusSave(()=>focusFresh(phase,s.cycleCount,s.label),'')
}
function focusStart(label){
 const s=focusState();if(s.status==='running')return;
 focusSave(()=>{const t=focusState();if(t.status==='idle'){t.label=String(label||'').trim().slice(0,100);t.id='f'+(db.focusSequence=(Number(db.focusSequence)||0)+1)+'-'+Date.now()}t.status='running';t.endAt=Date.now()+t.remaining},'Timer running.')
}
function focusPause(){
 const t=focusState();if(t.status!=='running')return;if(focusFinish()){focusEnsureInterval();render();return}
 focusSave(()=>{t.remaining=focusRemaining(t);t.endAt=null;t.status='paused'},'Timer paused.')
}
function renderFocus(){
 focusFinish();focusEnsureInterval();const s=focusState(),config=focusConfig(),today=dateKey(),stats=focusStats(today);
 const c=card('Pomodoro timer',true),tabs=el('div',null,'focus-modes');
 for(const phase of focusModes){const b=btn(phase,()=>focusSelect(phase),'focus-mode');b.setAttribute('aria-pressed',String(s.phase===phase));tabs.append(b)}c.append(tabs);
 const ring=el('div',null,'focus-timer-face'),label=el('p',s.phase==='Focus'?'Time to focus 🌿':s.phase==='Short break'?'A little breather ☕':'Take a longer break 🌸','focus-phase-label'),clock=el('div',focusClock(focusRemaining(s)),'focus-clock');clock.id='focus-clock';clock.setAttribute('aria-label','Time remaining');
 const meter=el('progress');meter.id='focus-meter';meter.max=s.duration;meter.value=s.duration-focusRemaining(s);meter.setAttribute('aria-label','Session progress');ring.append(label,clock,meter,el('p',s.status==='running'?'In progress':s.status==='paused'?'Paused':'Ready when you are','focus-state'));c.append(ring);
 const input=el('input');input.type='text';input.placeholder='What are you focusing on?';input.maxLength=100;input.value=s.label;input.disabled=s.status!=='idle';input.setAttribute('aria-label','Focus activity (optional)');
 const activity=el('label',null,'task-field focus-activity');activity.append(el('span','Focus activity (optional)'),input);c.append(activity);
 const tasks=(db.Tasks||[]).filter(t=>!t.done);if(s.phase==='Focus'&&s.status==='idle'&&tasks.length){const w=el('label',null,'task-field');w.append(el('span','Choose an open task (optional)'));const select=el('select');select.setAttribute('aria-label','Choose a focus task');select.append(el('option','Choose a task'));tasks.forEach(t=>{const o=el('option',t.values[0]);o.value=t.values[0];select.append(o)});select.onchange=()=>{if(select.value!=='Choose a task')input.value=select.value};w.append(select);c.append(w)}
 // Persist edited activity when leaving the field; starting also reads the current input.
 input.onchange=()=>{if(s.status==='idle'){s.label=input.value.trim().slice(0,100);try{save()}catch{focusNotice='Unable to save activity.'}}};
 const controls=el('div',null,'focus-controls'),startBtn=btn(s.status==='paused'?'Resume':'Start',()=>focusStart(input.value),'primary'),pause=btn('Pause',focusPause),reset=btn('Reset',()=>{if(s.status!=='idle'&&!confirm('Reset this unfinished session?'))return;focusSave(()=>focusFresh(s.phase,s.cycleCount,input.value.trim().slice(0,100)),'Timer reset.')});
 startBtn.disabled=s.status==='running';pause.disabled=s.status!=='running';controls.append(startBtn,pause,reset);c.append(controls);
 const cycle=el('p','Completed in this cycle: '+(s.phase==='Long break'&&s.cycleCount%config.cycle===0?config.cycle:s.cycleCount%config.cycle)+' / '+config.cycle,'focus-cycle');c.append(cycle);
 if(focusNotice){const feedback=el('p',focusNotice,'task-status focus-feedback');feedback.setAttribute('role','status');c.append(feedback)}
 const summary=card('Today’s focus',true),weekDays=Array.from({length:7},(_,i)=>habitShift(today,-6+i)),weekMinutes=weekDays.reduce((n,k)=>n+focusStats(k).minutes,0);
 const grid=el('div',null,'focus-stat-grid');for(const [value,title] of [[stats.minutes+' min','Focused today'],[String(stats.count),'Completed sessions'],[weekMinutes+' min','Last 7 days']]){const box=el('div',null,'focus-stat-box');box.append(el('strong',value),el('span',title));grid.append(box)}summary.append(grid);
 const goal=el('progress');goal.max=config.goal;goal.value=Math.min(config.goal,stats.minutes);goal.setAttribute('aria-label','Daily focus minutes goal');summary.append(el('p',stats.minutes+' / '+config.goal+' min daily goal','focus-goal-label'),goal);
 const graph=el('div',null,'focus-week');for(const key of weekDays){const mins=focusStats(key).minutes,col=el('div',null,'focus-week-day'),bar=el('div',null,'focus-bar-track'),fill=el('div',null,'focus-bar-fill');fill.style.height=Math.min(100,100*mins/Math.max(config.goal,...weekDays.map(d=>focusStats(d).minutes)))+'%';bar.append(fill);col.append(el('span',String(mins)),bar,el('span',new Date(key+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})));col.setAttribute('aria-label',key+': '+mins+' focus minutes');graph.append(col)}summary.append(graph);
 const settings=card('Timer settings',true),f=el('form',null,'focus-settings');const fields={};
 for(const [k,title,max] of [['focus','Focus minutes',180],['short','Short break minutes',60],['long','Long break minutes',90],['cycle','Sessions before long break',10],['goal','Daily goal (minutes)',720]]){const w=el('label',null,'task-field'),n=el('input');n.type='number';n.min=1;n.max=max;n.step=1;n.required=true;n.value=String(config[k]);n.disabled=s.status!=='idle';n.setAttribute('aria-label',title);w.append(el('span',title),n);f.append(w);fields[k]={n,max}}
 const saveBtn=el('button','Save timer settings','primary');saveBtn.type='submit';saveBtn.disabled=s.status!=='idle';f.append(saveBtn);
 f.onsubmit=e=>{e.preventDefault();if(focusState().status!=='idle')return;const values={};for(const [k,{n,max}] of Object.entries(fields)){const v=Number(n.value);if(!Number.isInteger(v)||v<1||v>max){focusNotice='Enter valid whole numbers within the allowed ranges.';render();return}values[k]=v}focusSave(()=>{db.focusSettings=values;focusFresh(s.phase,s.cycleCount,input.value.trim().slice(0,100))},'Timer settings saved.')};
 settings.append(f);if(s.status!=='idle')settings.append(el('p','Reset or finish the current timer to change durations.','hint'));
 const history=card('Recent focus sessions',true),records=[...focusHistory()].sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt))).slice(0,30);
 if(!records.length)history.append(el('p','No timed sessions recorded yet.','task-empty'));
 for(const rec of records){const r=el('div',null,'focus-history-row'),copy=el('div');copy.append(el('strong',rec.label||'Focus session'),el('span',plannerDateLabel(rec.date)+' · '+new Date(rec.finishedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})));r.append(copy,el('strong',rec.minutes+' min'));history.append(r)}
 const old=Math.max(0,(Number(db.focus)||0)-focusHistory().length);if(old)history.append(el('p',old+' earlier completed session'+(old===1?'':'s')+' preserved; no duration or date was recorded.','hint'));
 history.append(el('p','Timers use your device clock. Completed sessions are recovered when you reopen the app; no background alarm or automatic session start.','hint'));
}

// V2.10.2 — local PHP transaction ledger and monthly spending budget.
let financeMonth='',financeScope='Month',financeFilter='All',financeEdit=null,financeDraft=null,financeMessage='',financeBack='My Day';
let financeView='Overview',financeEditorReturn='Overview',financeSearch='',financeWalletOpen='',financeHistoryAccount='All';
const financeCategories={Income:['Salary','Allowance','Business','Gift','Refund','Other income'],Expense:['Food','Transport','Groceries','Bills','Housing','Shopping','Education','Health','Entertainment','Bank fees','Other expense']};
const financeMethods=['Cash','Bank','E-wallet','Card','Other'];
const financeAccounts=['Cash','Bank','E-wallet'];
function financeCustomAccounts(){return Array.isArray(db.financeCustomAccounts)?db.financeCustomAccounts.filter(a=>a&&typeof a.name==='string'&&a.name.trim()&&['Bank','E-wallet'].includes(a.kind)):[]}
function financeAllAccounts(){return [...financeAccounts,...financeCustomAccounts().map(a=>a.name)]}
function financePaymentMethods(){return [...financeAllAccounts(),'Card','Other']}

const financeLimit=99999999999;
const peso=cents=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(cents/100);
function financeParse(raw){
 const m=String(raw).trim().match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
 if(!m)return null;const n=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));return Number.isSafeInteger(n)&&n<=financeLimit?n:null
}
function financeRecords(){return Array.isArray(db.Finance)?db.Finance:[]}
function financeCents(r){
 if(r.financeType==='Transfer')return null; // Internal movements never affect spending or income.
 if(Number.isSafeInteger(r.amountCents)&&r.amountCents>=0&&r.amountCents<=financeLimit&&['Income','Expense'].includes(r.financeType))return r.financeType==='Expense'?-r.amountCents:r.amountCents;
 const raw=r.values?.[1];const v=raw===undefined||String(raw).trim()===''?NaN:Number(raw);return Number.isFinite(v)&&Math.abs(v)<=financeLimit/100?Math.round(v*100):null
}
function financeType(r){return ['Income','Expense','Transfer'].includes(r.financeType)?r.financeType:(financeCents(r)<0?'Expense':'Income')}
function financeDate(r){return validCalendarDate(r.financeDate)?r.financeDate:''}
function financeCategory(r){const type=financeType(r);if(type==='Transfer')return 'Transfer';return financeCategories[type].includes(r.financeCategory)?r.financeCategory:(type==='Income'?'Other income':'Other expense')}
function financeTotals(rows){
 let income=0,expense=0,transferFees=0,transfers=0;
 for(const r of rows){
  const c=financeCents(r);
  if(c!==null){if(c>=0)income+=c;else expense-=c}
  if(financeType(r)==='Transfer'){
   transfers+=Number.isSafeInteger(r.amountCents)?r.amountCents:0;
   const fee=Number.isSafeInteger(r.feeCents)&&r.feeCents>0?r.feeCents:0;
   transferFees+=fee;expense+=fee;
  }
 }
 return {income,expense,net:income-expense,transferFees,transfers}
}
function financeAccountBalances(){
 const names=financeAllAccounts();
 const balances=Object.fromEntries(names.map(k=>[k,db.financeOpening?.[k]||0]));
 for(const r of financeRecords()){
  if(financeType(r)==='Transfer'){
   if(names.includes(r.financeFrom)&&names.includes(r.financeTo)&&r.financeFrom!==r.financeTo&&Number.isSafeInteger(r.amountCents)&&r.amountCents>0){
    const fee=Number.isSafeInteger(r.feeCents)&&r.feeCents>0?r.feeCents:0;
    balances[r.financeFrom]-=r.amountCents+fee;balances[r.financeTo]+=r.amountCents;
   }
  }else{const c=financeCents(r);if(c!==null&&names.includes(r.financeMethod))balances[r.financeMethod]+=c}
 }
 return balances
}
function financeForMonth(key){return financeRecords().filter(r=>financeDate(r).slice(0,7)===key)}
function financeBudget(key){const b=db.financeBudgets?.[key];return Number.isSafeInteger(b)&&b>0&&b<=financeLimit?b:0}
function financeCommit(action,message){
 const old=JSON.stringify(db);try{action();save();financeMessage=message;render();return true}catch{db=JSON.parse(old);financeEdit=null;financeDraft=null;financeMessage='Unable to save. Your previous finance data was kept.';render();return false}
}
function financeMonthLabel(key){return new Date(key+'-01T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'})}
function financeSelectMonth(key){
 if(!/^\d{4}-\d{2}$/.test(key)||!validCalendarDate(key+'-01'))return;financeMonth=key;financeScope='Month';if(!financeEdit&&financeDraft&&!financeDraft.description)financeDraft=null;financeMessage='';render()
}
// V3.1.1.5 — denomination calculator; all movements remain normal Cash transactions.
const financeCoinDenominations=[2000,1000,500,100,25,5,1];
function financeCoinTotal(counts){
 if(!Array.isArray(counts)||counts.length!==financeCoinDenominations.length||counts.some(n=>!Number.isSafeInteger(n)||n<0))return null;
 const total=counts.reduce((sum,n,i)=>sum+n*financeCoinDenominations[i],0);
 return Number.isSafeInteger(total)&&total<=financeLimit?total:null
}
function renderFinanceCoinCounter(accounts,today){
 const details=el('details',null,'finance-opening finance-coins');
 details.append(el('summary','🪙 Count coins'),el('p','Coins are part of Cash, not a separate account. Count only the coins you want to record. Already recorded cash does not need to be added again.','hint'));
 const grid=el('div',null,'finance-coin-grid'),inputs=[],subtotals=[];
 for(const d of financeCoinDenominations){
  const name=d>=100?'₱'+d/100:d+'¢',wrap=el('label',null,'finance-coin-row'),v=el('input'),sub=el('span',peso(0),'finance-coin-subtotal');
  v.type='number';v.min='0';v.max=String(Math.floor(financeLimit/d));v.step='1';v.inputMode='numeric';v.placeholder='0';v.setAttribute('aria-label',name+' coin quantity');
  wrap.append(el('span',name),v,sub);grid.append(wrap);inputs.push(v);subtotals.push(sub)
 }
 const total=el('strong',peso(0),'finance-coin-total'),totalRow=el('div',null,'finance-coin-total-row'),status=el('p','','hint');
 total.setAttribute('aria-live','polite');status.setAttribute('role','status');totalRow.append(el('span','Total coins'),total);
 const actions=el('div',null,'finance-coin-actions');
 function read(){return inputs.map(v=>v.validity?.badInput?NaN:v.value.trim()===''?0:/^\d+$/.test(v.value)?Number(v.value):NaN)}
 function use(kind){
  const counts=read(),cents=financeCoinTotal(counts);if(!cents)return;
  if(financeEdit||(financeDraft&&(financeDraft.description||financeDraft.amount||financeDraft.notes))){if(!confirm('Replace the unfinished transaction with this coin amount?'))return}
  financeEdit=null;financeDraft={description:kind==='Transfer'?'Coin deposit':kind==='Income'?'Coins received':'Coins spent',type:kind,amount:(cents/100).toFixed(2),fee:'0',date:today,category:kind==='Income'?'Other income':kind==='Expense'?'Other expense':'Food',method:'Cash',from:'Cash',to:'Bank',notes:'Coins: '+counts.map((n,i)=>n? (financeCoinDenominations[i]>=100?'₱'+financeCoinDenominations[i]/100:financeCoinDenominations[i]+'¢')+' × '+n:'').filter(Boolean).join(', ')};
  financeEditorReturn='Wallets';financeView='Editor';financeMessage='Review the coin amount below and save only if it is not already recorded.';render();$('finance-editor')?.scrollIntoView?.({block:'start'})
 }
 const received=btn('Record received',()=>use('Income'),'primary'),spent=btn('Record spent',()=>use('Expense')),transfer=btn('Transfer coins',()=>use('Transfer'));
 const opening=btn('Add to starting cash',()=>{
  const cents=financeCoinTotal(read());if(!cents)return;
  const field=accounts.querySelector('[aria-label="Cash starting balance"]');if(!field)return;
  const prior=financeParse(field.value);if(prior===null||prior+cents>financeLimit){status.textContent='Enter a valid starting balance first.';return}
  if(!confirm('Include these coins in the opening Cash balance only if they were held before your first recorded transaction and are not already included. Continue?'))return;
  field.value=((prior+cents)/100).toFixed(2);field.closest('details').open=true;field.scrollIntoView?.({block:'center'});field.focus();
  inputs.forEach(v=>v.value='');update();status.textContent='Coins added to the editable starting amount. Save starting balances to apply.'
 });
 const clear=btn('Clear count',()=>{inputs.forEach(v=>v.value='');update()});
 function update(){
  const counts=read(),cents=financeCoinTotal(counts);
  counts.forEach((n,i)=>{subtotals[i].textContent=Number.isSafeInteger(n)&&n>=0&&n*financeCoinDenominations[i]<=financeLimit?peso(n*financeCoinDenominations[i]):'—'});
  total.textContent=cents===null?'—':peso(cents);status.textContent=cents===null?'Use whole, non-negative coin quantities within the supported amount.':'';
  for(const b of [received,spent,transfer,opening])b.disabled=!cents
 }
 inputs.forEach(v=>v.oninput=update);actions.append(received,spent,transfer,opening,clear);
 details.append(grid,totalRow,status,actions,el('p','Counting alone never changes Cash. Review and save the transaction or starting balance to apply the amount.','hint'));accounts.append(details);if(financeWalletOpen==='coins')details.open=true;update()
}
// V3.1.2 — separate Finance views over the same ledger.
function financeDirty(){return Boolean(financeView==='Editor'&&(financeEdit||financeDraft&&(financeDraft.description||financeDraft.amount||financeDraft.notes||Number(financeDraft.fee))))}
function financeNavigate(view,open=''){
 if(financeDirty()&&!confirm('Discard this unfinished transaction?'))return;
 financeDraft=null;financeEdit=null;financeView=view;financeWalletOpen=open;financeMessage='';render();window.scrollTo(0,0);
}
function financeStart(kind,account='Cash'){
 if(financeDirty()&&!confirm('Replace this unfinished transaction?'))return;
 const prev=financeView==='Editor'?financeEditorReturn:financeView;
 financeEditorReturn=prev;financeView='Editor';financeEdit=null;financeMessage='';
 financeDraft={description:'',type:kind,amount:'',date:dateKey(),category:kind==='Income'?'Other income':'Food',method:account,from:account,to:account==='Bank'?'Cash':'Bank',fee:'0',notes:''};
 render();window.scrollTo(0,0)
}
function financeIconButton(icon,label,fn,cls=''){
 const b=btn('',fn,cls);b.setAttribute('aria-label',label);const i=el('span',icon,'finance-ui-icon');i.setAttribute('aria-hidden','true');b.append(i,el('span',label));return b
}
function financeQuickActions(){
 const row=el('div',null,'finance-quick-actions');
 for(const [icon,label] of [['💰','Income'],['💸','Expense'],['⇄','Transfer'],['🪙','Coins']])row.append(financeIconButton(icon,label,()=>label==='Coins'?financeNavigate('Wallets','coins'):financeStart(label),'finance-tile'));
 return row
}
function financeWalletTiles(balances,interactive=true){
 const grid=el('div',null,'finance-dashboard-wallets');
 for(const k of financeAllAccounts()){
  const kind=financeCustomAccounts().find(a=>a.name===k)?.kind||k;
  const b=financeIconButton(kind==='Cash'?'👛':kind==='Bank'?'🏦':'📱',k,()=>{
   if(!interactive)return;financeHistoryAccount=k;financeScope='All dates';financeFilter='All';financeSearch='';financeNavigate('History')
  },'finance-tile finance-wallet-tile');
  b.setAttribute('aria-label','View '+k+' transactions');b.append(el('strong',peso(balances[k]),balances[k]<0?'negative':'finance-wallet-amount'));grid.append(b);
 }
 return grid
}
function financeRecentRows(parent,records){
 for(const r of records){
  const t=financeType(r),c=financeCents(r),row=el('div',null,'finance-recent-row'),copy=el('div',null,'finance-recent-copy');
  const i=el('span',t==='Transfer'?'⇄':t==='Income'?'💰':'🧾','finance-recent-icon');i.setAttribute('aria-hidden','true');
  copy.append(el('strong',r.values?.[0]||'Untitled transaction'),el('small',(financeDate(r)||'Undated')+' · '+(t==='Transfer'?r.financeFrom+' → '+r.financeTo:r.financeMethod||financeCategory(r))));
  row.append(i,copy,el('strong',t==='Transfer'?'⇄ '+peso(r.amountCents):c===null?'Check amount':(c>=0?'+':'−')+peso(Math.abs(c)),t==='Transfer'?'transfer-amount':c<0?'negative':'positive'));parent.append(row);
 }
 if(!records.length)parent.append(el('p','No transactions recorded yet.','task-empty'))
}
function renderFinance(){
 const today=dateKey();if(!financeMonth)financeMonth=today.slice(0,7);
 const month=financeMonth,rows=financeForMonth(month),data=financeTotals(rows),all=financeTotals(financeRecords()),budget=financeBudget(month),undated=financeRecords().filter(r=>!financeDate(r));
 const summary=card('My money overview',true),nav=el('div',null,'calendar-nav');
 function shift(n){const d=new Date(month+'-01T12:00:00');d.setMonth(d.getMonth()+n);financeSelectMonth(dateKey(d).slice(0,7))}
 const prev=btn('‹',()=>shift(-1)),next=btn('›',()=>shift(1));prev.setAttribute('aria-label','Previous finance month');next.setAttribute('aria-label','Next finance month');nav.append(prev,el('strong',financeMonthLabel(month)),next);summary.append(nav);
 const jump=el('div',null,'calendar-jump'),picker=el('input');picker.type='month';picker.value=month;picker.setAttribute('aria-label','Finance month');picker.onchange=()=>financeSelectMonth(picker.value);jump.append(btn('This month',()=>financeSelectMonth(today.slice(0,7))),picker);summary.append(jump);
 const overview=el('div',null,'finance-summary');for(const [label,value,cls] of [['Income',data.income,'positive'],['Expenses',data.expense,'negative'],['Monthly net',data.net,data.net<0?'negative':'positive']]){
  const box=el('div',null,'finance-amount-box');box.append(el('span',label),el('strong',peso(value),cls));overview.append(box)
 }summary.append(overview);
 summary.append(el('p','All recorded net: '+peso(all.net),'finance-total'));
 if(undated.length)summary.append(el('p',undated.length+' older undated transaction'+(undated.length===1?'':'s')+' included in all-time totals only. You can assign dates in All transactions.','hint'));
 summary.append(el('p','Totals reflect your recorded entries, not a bank balance.','hint'));
 const accounts=card('Where my money is',true),balanceGrid=el('div',null,'finance-account-grid'),balances=financeAccountBalances(),accountNames=financeAllAccounts();
 for(const k of accountNames){
  const box=el('div',null,'finance-amount-box');box.append(el('span',k),el('strong',peso(balances[k]),balances[k]<0?'negative':'positive'));box.setAttribute('data-account',k);balanceGrid.append(box)
 }
 accounts.append(balanceGrid);
 renderFinanceCoinCounter(accounts,today);
 accounts.append(el('p','Balances include starting amounts, recorded income and expenses, transfers and transfer fees. They are estimates based on the entries you record.','hint'));
 const transferButton=btn('⇄ Record transfer',()=>financeStart('Transfer'),'primary');
 accounts.append(transferButton);
 const customDetails=el('details',null,'finance-opening'),customSummary=el('summary','Add another bank account or e-wallet');
 customDetails.append(customSummary,el('p','Add a named account such as BDO, BPI, GCash or Maya. These are manual tracking accounts, not live bank connections. Its opening balance can be used in income, expense and transfer entries.','hint'));
 const customForm=el('form',null,'finance-custom-account-form'),customName=el('input'),customKind=el('select'),customOpening=el('input');
 for(const [labelText,input] of [['Account name',customName],['Account type',customKind],['Starting balance (PHP)',customOpening]]){const w=el('label',null,'task-field');w.append(el('span',labelText));w.append(input);customForm.append(w)}
 customName.type='text';customName.maxLength=32;customName.required=true;customName.placeholder='e.g. GCash or BDO';
 customKind.append(el('option','Bank'),el('option','E-wallet'));
 customOpening.type='number';customOpening.min='0';customOpening.max='999999999.99';customOpening.step='0.01';customOpening.required=true;customOpening.value='0';
 const addAccount=el('button','Add account','primary');addAccount.type='submit';customForm.append(addAccount);
 customForm.onsubmit=e=>{e.preventDefault();const name=customName.value.trim().replace(/\s+/g,' '),kind=customKind.value,openingCents=financeParse(customOpening.value);
  if(!name||name.length>32||!['Bank','E-wallet'].includes(kind)||openingCents===null){financeMessage='Enter a name and valid non-negative opening balance.';render();return}
  if(financeAllAccounts().some(x=>x.toLowerCase()===name.toLowerCase())){financeMessage='That account name already exists.';render();return}
  financeCommit(()=>{if(!Array.isArray(db.financeCustomAccounts))db.financeCustomAccounts=[];db.financeCustomAccounts.push({name,kind});if(!db.financeOpening||typeof db.financeOpening!=='object'||Array.isArray(db.financeOpening))db.financeOpening={};db.financeOpening[name]=openingCents},name+' account added.')
 };
 customDetails.append(customForm);accounts.append(customDetails);if(financeWalletOpen==='custom')customDetails.open=true;
 const opening=el('details',null,'finance-opening'),openingSummary=el('summary','Edit starting balances');
 opening.append(openingSummary,el('p','Enter amounts held before your first recorded transaction in each account. Do not include money already recorded as income.','hint'));
 const openingForm=el('form',null,'finance-opening-form'),fields={};
 for(const k of accountNames){const w=el('label',null,'task-field'),v=el('input');w.append(el('span',k+' (PHP)'));v.type='number';v.min='0';v.max='999999999.99';v.step='0.01';v.required=true;v.value=String((db.financeOpening?.[k]||0)/100);v.setAttribute('aria-label',k+' starting balance');w.append(v);openingForm.append(w);fields[k]=v}
 const openingSave=el('button','Save starting balances','primary');openingSave.type='submit';openingForm.append(openingSave);
 openingForm.onsubmit=e=>{e.preventDefault();const vals=Object.fromEntries(accountNames.map(k=>[k,financeParse(fields[k].value)]));if(Object.values(vals).some(v=>v===null)){openingForm.append(el('p','Enter valid non-negative amounts.','task-status'));return}financeCommit(()=>{db.financeOpening={...(db.financeOpening||{}),...vals}},'Starting balances saved.')};
 opening.append(openingForm);accounts.append(opening);if(financeWalletOpen==='opening')opening.open=true;
 const reconcile=el('details',null,'finance-opening'),reconcileSummary=el('summary','Reconcile with actual account balances');
 reconcile.append(reconcileSummary,el('p','Compare the app estimate with the balance shown by your bank or e-wallet. Reconciliation records the difference for reference; it does not silently change your ledger.','hint'));
 const reconciliationForm=el('form',null,'finance-reconcile-form'),reconcileFields={};
 for(const k of accountNames){
  const w=el('label',null,'task-field'),v=el('input');w.append(el('span',k+' actual balance (PHP)'));v.type='number';v.min='0';v.max='999999999.99';v.step='0.01';v.required=true;
  const saved=db.financeReconciliations?.[k];v.value=saved?String(saved.actualCents/100):String(Math.max(0,balances[k])/100);v.setAttribute('aria-label',k+' actual balance');w.append(v);reconciliationForm.append(w);reconcileFields[k]=v;
  if(saved){const difference=saved.actualCents-balances[k];reconciliationForm.append(el('small',k+' last reconciled '+saved.date+' · current difference '+peso(difference),'finance-reconcile-diff'))}
 }
 const reconcileSave=el('button','Save reconciliation','primary');reconcileSave.type='submit';reconciliationForm.append(reconcileSave);
 reconciliationForm.onsubmit=e=>{e.preventDefault();const vals=Object.fromEntries(accountNames.map(k=>[k,financeParse(reconcileFields[k].value)]));if(Object.values(vals).some(v=>v===null)){reconciliationForm.append(el('p','Enter valid non-negative balances.','task-status'));return}
  financeCommit(()=>{if(!db.financeReconciliations||typeof db.financeReconciliations!=='object'||Array.isArray(db.financeReconciliations))db.financeReconciliations={};for(const k of accountNames)db.financeReconciliations[k]={date:today,actualCents:vals[k],calculatedCents:Math.max(0,balances[k])}},'Account balances reconciled for '+today+'.')
 };
 reconcile.append(reconciliationForm);accounts.append(reconcile);if(financeWalletOpen==='reconcile')reconcile.open=true;
 
 const budgetCard=card('Monthly spending budget',true);budgetCard.id='finance-budget';
 if(budget){const bar=el('progress');bar.max=budget;bar.value=Math.min(budget,data.expense);bar.setAttribute('aria-label','Monthly budget used');budgetCard.append(el('p',peso(data.expense)+' of '+peso(budget),'finance-budget-used'),bar,el('p',data.expense>budget?'Over budget by '+peso(data.expense-budget):peso(budget-data.expense)+' remaining',data.expense>budget?'finance-budget-over':'finance-budget-ok'))}
 else budgetCard.append(el('p','No spending budget set for '+financeMonthLabel(month)+'.','task-empty'));
 const budgetForm=el('form',null,'finance-budget-form'),bw=el('label',null,'task-field'),bi=el('input');bw.append(el('span','Budget amount (PHP)'));bi.type='number';bi.min='0.01';bi.step='0.01';bi.max='999999999.99';bi.required=true;bi.value=budget?String(budget/100):'';bi.setAttribute('aria-label','Monthly budget amount');bw.append(bi);
 const bs=el('button','Save budget','primary');bs.type='submit';budgetForm.append(bw,bs);
 budgetForm.onsubmit=e=>{e.preventDefault();const cents=financeParse(bi.value);if(!cents){financeMessage='Enter a positive budget amount (up to two decimal places).';render();return}financeCommit(()=>{if(!db.financeBudgets||typeof db.financeBudgets!=='object'||Array.isArray(db.financeBudgets))db.financeBudgets={};db.financeBudgets[month]=cents},'Budget saved for '+financeMonthLabel(month)+'.')};
 if(budget){const clear=btn('Remove budget',()=>{if(confirm('Remove this month’s budget? Transactions will be kept.'))financeCommit(()=>delete db.financeBudgets[month],'Budget removed.')});clear.type='button';budgetForm.append(clear)}budgetCard.append(budgetForm);
 const breakdown=card('Spending by category',true);const buckets={};for(const r of rows){const cents=financeCents(r);if(cents<0)buckets[financeCategory(r)]=(buckets[financeCategory(r)]||0)-cents;if(financeType(r)==='Transfer'&&Number.isSafeInteger(r.feeCents)&&r.feeCents>0)buckets['Bank fees']=(buckets['Bank fees']||0)+r.feeCents}
 const ordered=Object.entries(buckets).sort((a,b)=>b[1]-a[1]);
 for(const [label,cents] of ordered){const item=el('div',null,'finance-breakdown-row'),head=el('div',null,'finance-category-head'),bar=el('progress');head.append(el('strong',label),el('span',peso(cents)));bar.max=data.expense;bar.value=cents;bar.setAttribute('aria-label',label+' share of expenses');item.append(head,bar);breakdown.append(item)}
 if(!ordered.length)breakdown.append(el('p','No expenses recorded this month.','task-empty'));
 const statement=card('Monthly statement',true);
 statement.append(el('p','A downloadable record of this month’s income, spending, transfers, transfer fees and account balances. Transfers are listed separately and are not counted as income.','hint'));
 const statementStats=el('div',null,'finance-summary');
 for(const [label,value] of [['Transfers moved',data.transfers],['Transfer fees',data.transferFees],['Net after fees',data.net]]){const box=el('div',null,'finance-amount-box');box.append(el('span',label),el('strong',peso(value),value<0?'negative':'positive'));statementStats.append(box)}
 statement.append(statementStats);
 const exportStatement=btn('Download monthly statement (CSV)',()=>{
  const rowsOut=[
   ['AlphaLifaLounge monthly finance statement'],
   ['Month',financeMonthLabel(month)],
   ['Income (PHP)',(data.income/100).toFixed(2)],
   ['Expenses including transfer fees (PHP)',(data.expense/100).toFixed(2)],
   ['Net cash flow (PHP)',(data.net/100).toFixed(2)],
   ['Transfers moved (PHP)',(data.transfers/100).toFixed(2)],
   ['Transfer fees (PHP)',(data.transferFees/100).toFixed(2)],
   [],
   ['Account','Calculated balance (PHP)']
  ];
  const statementBalances=financeAccountBalances();
  for(const k of financeAllAccounts())rowsOut.push([k,(statementBalances[k]/100).toFixed(2)]);
  rowsOut.push([],['Date','Type','Description','Amount (PHP)','Account','From','To','Transfer fee (PHP)','Category','Notes']);
  for(const r of rows){
   const type=financeType(r),c=financeCents(r);
   rowsOut.push([financeDate(r),type,r.values?.[0]||'',type==='Transfer'?(r.amountCents/100).toFixed(2):c===null?'':(Math.abs(c)/100).toFixed(2),r.financeMethod||'',r.financeFrom||'',r.financeTo||'',((r.feeCents||0)/100).toFixed(2),financeCategory(r),r.notes||'']);
  }
  const csv=rowsOut.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='AlphaLifaLounge-Finance-'+month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 },'primary');
 statement.append(exportStatement);
 const fcard=card(financeEdit?'Edit transaction':'Add transaction',true),f=el('form',null,'finance-form');fcard.id='finance-editor';
 if(!financeDraft)financeDraft={description:financeEdit?.values?.[0]||'',type:financeEdit?financeType(financeEdit):'Expense',amount:financeEdit?.financeType==='Transfer'?String(financeEdit.amountCents/100):financeEdit&&financeCents(financeEdit)!==null?String(Math.abs(financeCents(financeEdit))/100):'',date:financeEdit?financeDate(financeEdit):(month===today.slice(0,7)?today:month+'-01'),category:financeEdit?financeCategory(financeEdit):'Food',method:financePaymentMethods().includes(financeEdit?.financeMethod)?financeEdit.financeMethod:'Cash',from:financeEdit?.financeFrom||'Cash',to:financeEdit?.financeTo||'Bank',fee:financeEdit&&Number.isSafeInteger(financeEdit.feeCents)?String(financeEdit.feeCents/100):'0',notes:financeEdit?.notes||''};
 function field(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=financeDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>financeDraft[k]=v.value;w.append(v);f.append(w);return v}
 const desc=field('Description','description','text'),type=field('Transaction type','type','select',['Expense','Income','Transfer']),amount=field('Amount (PHP)','amount','number'),date=field('Transaction date','date','date'),category=field('Category','category','select',financeCategories[financeDraft.type]||financeCategories.Expense),method=field('Payment method','method','select',financePaymentMethods()),from=field('Transfer from','from','select',financeAllAccounts()),to=field('Transfer to','to','select',financeAllAccounts()),fee=field('Transfer fee (PHP)','fee','number'),notes=field('Transaction notes (optional)','notes','textarea');
 amount.required=date.required=true;desc.maxLength=100;amount.min='0.01';amount.step='0.01';amount.max='999999999.99';fee.min='0';fee.step='0.01';fee.max='999999999.99';fee.placeholder='0.00';notes.maxLength=600;notes.rows=2;
 function syncKind(){const transfer=type.value==='Transfer';desc.required=!transfer;desc.placeholder=transfer?'Optional transfer description':'';for(const v of [category,method]){v.parentElement.hidden=transfer;v.disabled=transfer}for(const v of [from,to,fee]){v.parentElement.hidden=!transfer;v.disabled=!transfer}submit.textContent=financeEdit?'Save changes':transfer?'Save transfer':'Add transaction'}
 type.onchange=()=>{financeDraft.type=type.value;if(type.value!=='Transfer'){const options=financeCategories[type.value];category.replaceChildren(...options.map(x=>el('option',x)));category.value=options[0];financeDraft.category=category.value}syncKind()};
 const actions=el('div',null,'task-form-actions'),submit=el('button',financeEdit?'Save changes':'Add transaction','primary');submit.type='submit';actions.append(submit);
 {const cancel=btn('Cancel',()=>financeNavigate(financeEditorReturn));cancel.type='button';actions.append(cancel)}f.append(actions);syncKind();notes.parentElement.classList.add('finance-notes-field');
 f.onsubmit=e=>{e.preventDefault();Object.assign(financeDraft,{description:desc.value,type:type.value,amount:amount.value,fee:fee.value,date:date.value,category:category.value,method:method.value,from:from.value,to:to.value,notes:notes.value});
  const kind=type.value,transfer=kind==='Transfer',name=desc.value.trim().slice(0,100)||(transfer?'Money transfer':''),cents=financeParse(amount.value),feeCents=transfer?financeParse(fee.value||'0'):0,day=date.value;
  if(!name||!cents||feeCents===null||!validCalendarDate(day)||(!transfer&&!financeCategories[kind])){financeMessage='Enter a description, valid date, and positive amount (up to two decimal places).';render();return}
  if(transfer&&(!financeAllAccounts().includes(from.value)||!financeAllAccounts().includes(to.value)||from.value===to.value)){financeMessage='Choose two different accounts.';render();return}
  const newData=transfer?{values:[name,'0'],amountCents:cents,financeType:'Transfer',financeDate:day,financeCategory:'Transfer',financeMethod:'',financeFrom:from.value,financeTo:to.value,feeCents,notes:notes.value.trim().slice(0,600)}:{values:[name,String((kind==='Expense'?-cents:cents)/100)],amountCents:cents,financeType:kind,financeDate:day,financeCategory:financeCategories[kind].includes(category.value)?category.value:financeCategories[kind].at(-1),financeMethod:financePaymentMethods().includes(method.value)?method.value:'Other',notes:notes.value.trim().slice(0,600)};
  const editing=financeEdit;financeEdit=null;financeDraft=null;financeMonth=day.slice(0,7);financeView='History';financeScope='Month';financeFilter='All';financeSearch='';financeHistoryAccount='All';
  financeCommit(()=>{if(editing){delete editing.financeFrom;delete editing.financeTo;delete editing.feeCents;Object.assign(editing,newData)}else list('Finance').push({...newData,done:false})},editing?'Transaction updated.':transfer?'Transfer recorded.':'Transaction added.')
 };fcard.append(f);
 
 const ledger=card('Transaction history',true),filters=el('div',null,'finance-filters');
 const search=el('input');search.type='search';search.value=financeSearch;search.placeholder='Search description, category, account…';search.setAttribute('aria-label','Search transactions');ledger.append(search);
 const accountFilter=el('select');accountFilter.setAttribute('aria-label','Filter by wallet');for(const name of ['All',...financeAllAccounts(),'Card','Other']){const o=el('option',name==='All'?'All wallets':name);o.value=name;accountFilter.append(o)}accountFilter.value=financeHistoryAccount;accountFilter.onchange=()=>{financeHistoryAccount=accountFilter.value;render()};ledger.append(accountFilter);
 const createRow=el('div',null,'finance-history-create');createRow.append(btn('+ Income',()=>financeStart('Income')),btn('+ Expense',()=>financeStart('Expense')),btn('⇄ Transfer',()=>financeStart('Transfer')));ledger.append(createRow);
 for(const scope of ['Month','All dates']){const b=btn(scope==='Month'?'Selected month':'All transactions',()=>{financeScope=scope;render()},'task-filter');b.setAttribute('aria-label','Show '+scope+' transactions');b.setAttribute('aria-pressed',String(financeScope===scope));filters.append(b)}
 ledger.append(filters);const types=el('div',null,'finance-filters');
 for(const kind of ['All','Income','Expense','Transfer']){const b=btn(kind,()=>{financeFilter=kind;render()},'task-filter');b.setAttribute('aria-label','Filter '+kind+' transactions');b.setAttribute('aria-pressed',String(financeFilter===kind));types.append(b)}ledger.append(types);
 const shown=(financeScope==='Month'?rows:financeRecords()).filter(r=>(financeFilter==='All'||financeType(r)===financeFilter)&&(financeHistoryAccount==='All'||(financeType(r)==='Transfer'?[r.financeFrom,r.financeTo].includes(financeHistoryAccount):r.financeMethod===financeHistoryAccount))).slice().reverse().sort((a,b)=>financeDate(b).localeCompare(financeDate(a)));
 const count=el('p','','finance-ledger-count'),searchEntries=[];ledger.append(count);
 for(const r of shown){const entry=el('article',null,'finance-entry'),top=el('div',null,'finance-entry-top'),copy=el('div',null,'finance-entry-copy'),cents=financeCents(r),transfer=financeType(r)==='Transfer';copy.append(el('strong',r.values[0]||'Untitled transaction'),el('span',(financeDate(r)||'Undated')+' · '+(transfer?'Transfer · '+r.financeFrom+' → '+r.financeTo:financeCategory(r)+(r.financeMethod?' · '+r.financeMethod:'')),'finance-entry-meta'));if(transfer&&r.feeCents>0)copy.append(el('small','Transfer fee: '+peso(r.feeCents),'finance-entry-meta'));if(r.notes)copy.append(el('p',r.notes,'task-note'));top.append(copy,el('strong',transfer?'⇄ '+peso(r.amountCents):cents===null?'Check amount':(cents>=0?'+':'−')+peso(Math.abs(cents)),transfer?'transfer-amount':cents===null?'':cents<0?'negative':'positive'));entry.append(top);
 const actions=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{financeEditorReturn='History';financeView='Editor';financeEdit=r;financeDraft=null;financeMessage='';render();window.scrollTo(0,0)}),del=btn('Delete',()=>{if(!confirm('Delete this transaction?'))return;if(financeEdit===r){financeEdit=null;financeDraft=null}financeCommit(()=>{db.Finance=financeRecords().filter(x=>x!==r)},'Transaction deleted.')});edit.setAttribute('aria-label','Edit transaction '+r.values[0]);del.setAttribute('aria-label','Delete transaction '+r.values[0]);actions.append(edit,del);entry.append(actions);ledger.append(entry);searchEntries.push([entry,[r.values?.[0],financeDate(r),financeType(r),financeCategory(r),r.financeMethod,r.financeFrom,r.financeTo,r.notes].join(' ').toLowerCase()])}
 const empty=el('p','No matching transactions.','task-empty');ledger.append(empty);
 function applySearch(){financeSearch=search.value;const q=financeSearch.trim().toLowerCase();let n=0;for(const [entry,haystack] of searchEntries){entry.hidden=!haystack.includes(q);if(!entry.hidden)n++}count.textContent=n+' transaction'+(n===1?'':'s');empty.hidden=Boolean(n)}
 search.oninput=applySearch;applySearch();
 // Compact dashboard is built from the same live balances; all other cards are displayed only in their own view.
 const overviewWallets=card('My wallets',true);overviewWallets.classList.add('finance-wallet-overview');overviewWallets.append(financeWalletTiles(balances),btn('Manage wallets ›',()=>financeNavigate('Wallets'),'finance-link'));
 const currentMonth=today.slice(0,7),currentData=financeTotals(financeForMonth(currentMonth)),currentBudget=financeBudget(currentMonth);
 const miniBudget=card('Monthly budget',true);miniBudget.classList.add('finance-mini-budget');
 if(currentBudget){const meter=el('progress');meter.max=currentBudget;meter.value=Math.min(currentBudget,currentData.expense);meter.setAttribute('aria-label','Current month budget used');miniBudget.append(el('strong',((currentData.expense/currentBudget)*100).toFixed(1)+'% used'),meter,el('p',currentData.expense>currentBudget?'Over budget by '+peso(currentData.expense-currentBudget):peso(currentBudget-currentData.expense)+' remaining',currentData.expense>currentBudget?'negative':'positive'))}else miniBudget.append(el('p','No budget set for this month.','hint'));
 miniBudget.append(btn(currentBudget?'Edit budget ›':'Set budget ›',()=>{financeMonth=currentMonth;financeNavigate('Reports');$('finance-budget')?.scrollIntoView?.({block:'start'})} ,'finance-link'));
 const recent=card('Recent transactions',true);recent.classList.add('finance-recent');financeRecentRows(recent,financeRecords().slice().reverse().sort((a,b)=>financeDate(b).localeCompare(financeDate(a))).slice(0,3));recent.append(btn('View all ›',()=>{financeHistoryAccount='All';financeFilter='All';financeScope='All dates';financeSearch='';financeNavigate('History')},'finance-link'));
 const related=card('Savings and debts',true);related.append(el('p','Savings: '+peso(savingsTotal())+' · Debts: '+peso(debtTotal()),'hint'),btn('Savings ›',()=>go('Savings')),btn('Debt Tracker ›',()=>go('Debt Tracker')));
 const quick=financeQuickActions();$('content').append(quick);
 const compactMonth=el('div',null,'finance-history-month');if(financeView==='History')compactMonth.append(nav,jump); // reuse the existing month controls
 const selection=financeView==='Overview'?[quick,overviewWallets,miniBudget,recent]:financeView==='Wallets'?[accounts,related]:financeView==='History'?[compactMonth,ledger]:financeView==='Reports'?[summary,budgetCard,breakdown,statement,related]:[fcard];
 if(financeView==='Wallets'){const children=Array.from(accounts.children);accounts.replaceChildren(...children.map(c=>c===balanceGrid?financeWalletTiles(balances):c));}
 if(financeMessage){const msg=el('p',financeMessage,'finance-global-status');msg.setAttribute('role','status');selection.unshift(msg)}
 $('content').replaceChildren(...selection);
}

// V2.10.3 — separate savings envelopes, exact centavo ledger and target progress.
let savingsSelected=null,savingsEdit=null,savingsDraft=null,savingsTxEdit=null,savingsTxDraft=null,savingsMessage='',savingsMessageAt='goal',savingsFilter='All',savingsBack='My Day';
const savingsCategories=['Emergency','Travel','Education','Home','Purchase','Personal','Other'];
function savingsRecords(){return Array.isArray(db.Savings)?db.Savings:[]}
function savingsOpening(g){
 if(Number.isSafeInteger(g.savingsOpening)&&g.savingsOpening>=0&&g.savingsOpening<=financeLimit)return g.savingsOpening;
 const raw=g.values?.[1],n=raw===undefined||String(raw).trim()===''?NaN:Number(raw);
 return Number.isFinite(n)&&n>=0&&n<=financeLimit/100?Math.round(n*100):null
}
function savingsHistory(g){return Array.isArray(g.savingsEntries)?g.savingsEntries:[]}
function savingsBalance(g){const opening=savingsOpening(g);if(opening===null)return null;return savingsHistory(g).reduce((n,e)=>n+(e.kind==='Deposit'?e.cents:-e.cents),opening)}
function savingsTarget(g){return Number.isSafeInteger(g.savingsTarget)&&g.savingsTarget>0&&g.savingsTarget<=financeLimit?g.savingsTarget:0}
function savingsReached(g){return savingsTarget(g)>0&&savingsBalance(g)!==null&&savingsBalance(g)>=savingsTarget(g)}
function savingsTotal(){return savingsRecords().reduce((n,g)=>n+(savingsBalance(g)||0),0)}
function savingsValidLedger(opening,entries){
 if(!Number.isSafeInteger(opening)||opening<0||opening>financeLimit)return false;
 let balance=opening;for(const e of [...entries].sort((a,b)=>a.date.localeCompare(b.date))){if(!['Deposit','Withdrawal'].includes(e.kind)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>financeLimit||!validCalendarDate(e.date))return false;balance+=e.kind==='Deposit'?e.cents:-e.cents;if(balance<0||balance>financeLimit)return false}return true
}
function savingsCommit(action,message){
 const old=JSON.stringify(db);
 try{action();save();savingsMessage=message;render();return true}
 catch{const idx=savingsRecords().indexOf(savingsSelected);db=JSON.parse(old);savingsSelected=savingsRecords()[idx]||null;savingsEdit=null;savingsDraft=null;savingsTxEdit=null;savingsTxDraft=null;savingsMessage='Unable to save. Your previous savings data was kept.';render();return false}
}
function savingsNormalize(g){if(!Number.isSafeInteger(g.savingsOpening))g.savingsOpening=savingsOpening(g);if(!Array.isArray(g.savingsEntries))g.savingsEntries=[]}
function savingsUpdateBalance(g){g.values[1]=String(savingsBalance(g)/100);g.done=savingsReached(g)}
function savingsOpen(g){savingsSelected=g;savingsTxEdit=null;savingsTxDraft=null;savingsMessage='';render();$('savings-detail')?.scrollIntoView?.({block:'start'})}
function savingsEditGoal(g){savingsEdit=g;savingsDraft=null;savingsMessage='';render();$('savings-editor')?.scrollIntoView?.({block:'start'})}
function renderSavings(){
 const today=dateKey(),records=savingsRecords(),month=today.slice(0,7);
 if(savingsSelected&&!records.includes(savingsSelected)){savingsSelected=null;savingsTxEdit=null;savingsTxDraft=null}
 const overview=card('My savings overview',true),targets=records.filter(g=>savingsTarget(g)),reached=records.filter(savingsReached).length;
 const monthAdded=records.flatMap(savingsHistory).filter(e=>e.kind==='Deposit'&&e.date.startsWith(month)).reduce((n,e)=>n+e.cents,0),monthTaken=records.flatMap(savingsHistory).filter(e=>e.kind==='Withdrawal'&&e.date.startsWith(month)).reduce((n,e)=>n+e.cents,0);
 const boxes=el('div',null,'savings-summary');for(const [label,value] of [['Total saved',peso(savingsTotal())],['Goals reached',reached+' / '+targets.length],['Deposited this month',peso(monthAdded)],['Withdrawn this month',peso(monthTaken)]]){const box=el('div',null,'finance-amount-box');box.append(el('span',label),el('strong',value));boxes.append(box)}overview.append(boxes);
 overview.append(el('p','Savings are tracked separately from your Finance ledger.','hint'));
 const goals=card('Savings goals',true),filters=el('div',null,'finance-filters');
 for(const kind of ['All','In progress','Reached']){const b=btn(kind,()=>{savingsFilter=kind;render()},'task-filter');b.setAttribute('aria-label','Filter '+kind+' savings goals');b.setAttribute('aria-pressed',String(savingsFilter===kind));filters.append(b)}goals.append(filters);
 const shown=records.filter(g=>savingsFilter==='All'||(savingsFilter==='Reached'?savingsReached(g):!savingsReached(g)));
 for(const g of shown){
  const balance=savingsBalance(g),target=savingsTarget(g),done=savingsReached(g),r=el('article',null,'savings-goal-card'),head=el('div',null,'savings-goal-head'),title=el('div');
  title.append(el('strong',g.values[0]||'Untitled goal'),el('span',(g.savingsCategory||'Personal')+(g.savingsDue?' · '+plannerDateLabel(g.savingsDue):''),'finance-entry-meta'));head.append(title,el('span',done?'Reached ♡':target&&g.savingsDue&&g.savingsDue<today?'Past target date':'In progress',done?'savings-reached':'savings-status'));r.append(head);
  r.append(el('p',balance===null?'Previous amount needs correction':peso(balance)+(target?' of '+peso(target):' saved'),'savings-goal-amount'));
  if(target&&balance!==null){const meter=el('progress');meter.max=target;meter.value=Math.min(target,balance);meter.setAttribute('aria-label','Savings progress '+g.values[0]);r.append(meter,el('p',Math.round(100*balance/target)+'% · '+(done?'Target reached!':peso(target-balance)+' to go'),'finance-entry-meta'))}
  else r.append(el('p','Edit this goal to set a target amount.','hint'));
  if(g.notes)r.append(el('p',g.notes,'task-note'));
  const buttons=el('div',null,'task-row-actions'),manage=btn('Open goal',()=>savingsOpen(g),'primary'),edit=btn('Edit',()=>savingsEditGoal(g)),del=btn('Delete',()=>{if(!confirm('Delete this goal and all its deposit/withdrawal history?'))return;if(savingsSelected===g){savingsSelected=null;savingsTxEdit=null;savingsTxDraft=null}if(savingsEdit===g){savingsEdit=null;savingsDraft=null}savingsCommit(()=>db.Savings=savingsRecords().filter(x=>x!==g),'Goal deleted.')});
  manage.setAttribute('aria-label','Open savings goal '+g.values[0]);edit.setAttribute('aria-label','Edit savings goal '+g.values[0]);del.setAttribute('aria-label','Delete savings goal '+g.values[0]);buttons.append(manage,edit,del);r.append(buttons);goals.append(r)
 }
 if(!shown.length)goals.append(el('p','No matching savings goals.','task-empty'));
 const fresh=btn('+ Add savings goal',()=>{savingsEdit=null;savingsDraft=null;savingsMessage='';render();$('savings-editor')?.scrollIntoView?.({block:'start'})});goals.append(fresh);
 if(savingsSelected){
  const g=savingsSelected,dc=card(g.values[0]+' · savings activity',true);dc.id='savings-detail';
  dc.append(el('p','Current savings: '+(savingsBalance(g)===null?'Check previous amount':peso(savingsBalance(g))),'finance-total'),btn('Close goal',()=>{savingsSelected=null;savingsTxEdit=null;savingsTxDraft=null;render()}));
  if(savingsOpening(g)!==null){
   const f=el('form',null,'savings-transaction-form');
   if(!savingsTxDraft)savingsTxDraft={kind:savingsTxEdit?.kind||'Deposit',amount:savingsTxEdit?String(savingsTxEdit.cents/100):'',date:savingsTxEdit?.date||today,note:savingsTxEdit?.note||''};
   function txField(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=savingsTxDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>savingsTxDraft[k]=v.value;w.append(v);f.append(w);return v}
   const kind=txField('Savings transaction type','kind','select',['Deposit','Withdrawal']),amount=txField('Savings transaction amount (PHP)','amount','number'),date=txField('Savings transaction date','date','date'),note=txField('Savings transaction note (optional)','note','textarea');amount.required=date.required=true;amount.min='0.01';amount.max='999999999.99';amount.step='0.01';date.max=today;note.maxLength=300;note.rows=2;
   const controls=el('div',null,'task-form-actions'),submit=el('button',savingsTxEdit?'Save activity':'Record activity','primary');submit.type='submit';controls.append(submit);
   if(savingsTxEdit){const cancel=btn('Cancel activity edit',()=>{savingsTxEdit=null;savingsTxDraft=null;savingsMessage='';render()});cancel.type='button';controls.append(cancel)}f.append(controls);
   f.onsubmit=e=>{e.preventDefault();savingsMessageAt='activity';Object.assign(savingsTxDraft,{kind:kind.value,amount:amount.value,date:date.value,note:note.value});
    const cents=financeParse(amount.value),key=date.value;if(!cents||!validCalendarDate(key)||key>today||!['Deposit','Withdrawal'].includes(kind.value)){savingsMessage='Enter a positive amount and a valid date that is not in the future.';render();return}
    const entry={kind:kind.value,cents,date:key,note:note.value.trim().slice(0,300)},history=savingsHistory(g),updated=savingsTxEdit?history.map(x=>x===savingsTxEdit?entry:x):[...history,entry];
    if(!savingsValidLedger(savingsOpening(g),updated)){savingsMessage='This activity would create a negative balance or exceed the supported amount. Check the dates and amounts.';render();return}
    const editing=!!savingsTxEdit;savingsTxEdit=null;savingsTxDraft=null;savingsCommit(()=>{savingsNormalize(g);g.savingsEntries=updated;savingsUpdateBalance(g)},editing?'Savings activity updated.':kind.value+' recorded.')
   };dc.append(f)
  }else dc.append(el('p','Edit this goal and correct its starting amount before recording activity.','hint'));
  dc.append(el('h3','Activity history'),el('p','Starting savings: '+(savingsOpening(g)===null?'Needs correction':peso(savingsOpening(g)))+' (before recorded activity)','finance-entry-meta'));
  const history=[...savingsHistory(g)].reverse().sort((a,b)=>b.date.localeCompare(a.date));
  for(const e of history){const row=el('article',null,'finance-entry'),top=el('div',null,'finance-entry-top'),copy=el('div',null,'finance-entry-copy');copy.append(el('strong',e.kind),el('span',plannerDateLabel(e.date),'finance-entry-meta'));if(e.note)copy.append(el('p',e.note,'task-note'));top.append(copy,el('strong',(e.kind==='Deposit'?'+':'−')+peso(e.cents),e.kind==='Deposit'?'positive':'negative'));row.append(top);
   const actions=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{savingsTxEdit=e;savingsTxDraft=null;savingsMessage='';render();$('savings-detail')?.scrollIntoView?.({block:'start'})}),remove=btn('Delete',()=>{if(!confirm('Delete this savings activity?'))return;savingsMessageAt='activity';const updated=savingsHistory(g).filter(x=>x!==e);if(!savingsValidLedger(savingsOpening(g),updated)){savingsMessage='Cannot remove this activity because a later balance would become negative.';render();return}if(savingsTxEdit===e){savingsTxEdit=null;savingsTxDraft=null}savingsCommit(()=>{savingsNormalize(g);g.savingsEntries=updated;savingsUpdateBalance(g)},'Savings activity deleted.')});edit.setAttribute('aria-label','Edit '+e.kind+' '+e.date+' '+peso(e.cents));remove.setAttribute('aria-label','Delete '+e.kind+' '+e.date+' '+peso(e.cents));actions.append(edit,remove);row.append(actions);dc.append(row)
  }if(!history.length)dc.append(el('p','No activity yet.','task-empty'))
 }
 const editor=card(savingsEdit?'Edit savings goal':'Create savings goal',true),form=el('form',null,'savings-goal-form');editor.id='savings-editor';
 if(!savingsDraft)savingsDraft={name:savingsEdit?.values?.[0]||'',target:savingsEdit&&savingsTarget(savingsEdit)?String(savingsTarget(savingsEdit)/100):'',opening:savingsEdit?(savingsOpening(savingsEdit)===null?'':String(savingsOpening(savingsEdit)/100)):'0',due:savingsEdit?.savingsDue||'',category:savingsEdit?.savingsCategory||'Personal',notes:savingsEdit?.notes||''};
 function field(label,k,type,opts){const wrap=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');wrap.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=savingsDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>savingsDraft[k]=v.value;wrap.append(v);form.append(wrap);return v}
 const name=field('Savings goal name','name','text'),target=field('Target amount (PHP)','target','number'),opening=field('Starting savings (PHP)','opening','number'),due=field('Target date (optional)','due','date'),category=field('Savings category','category','select',savingsCategories),notes=field('Savings goal notes (optional)','notes','textarea');name.required=target.required=opening.required=true;name.maxLength=100;for(const [v,min] of [[target,'0.01'],[opening,'0']]){v.min=min;v.max='999999999.99';v.step='0.01'}notes.maxLength=600;notes.rows=2;
 const actions=el('div',null,'task-form-actions'),submit=el('button',savingsEdit?'Save goal':'Create goal','primary');submit.type='submit';actions.append(submit);if(savingsEdit){const cancel=btn('Cancel goal edit',()=>{savingsEdit=null;savingsDraft=null;savingsMessage='';render()});cancel.type='button';actions.append(cancel)}form.append(actions);
 form.onsubmit=e=>{e.preventDefault();savingsMessageAt='goal';Object.assign(savingsDraft,{name:name.value,target:target.value,opening:opening.value,due:due.value,category:category.value,notes:notes.value});const label=name.value.trim().slice(0,100),goal=financeParse(target.value),start=financeParse(opening.value),end=due.value;
  if(!label||!goal||start===null||end&&!validCalendarDate(end)||!savingsValidLedger(start,savingsEdit?savingsHistory(savingsEdit):[])){savingsMessage='Enter a name, positive target, valid starting amount and optional date. The activity history must remain nonnegative.';render();return}
  const editing=savingsEdit,record=editing||{values:[label,'0'],done:false,savingsEntries:[]};savingsEdit=null;savingsDraft=null;savingsSelected=record;savingsTxEdit=null;savingsTxDraft=null;
  savingsCommit(()=>{record.values[0]=label;record.savingsOpening=start;record.savingsTarget=goal;record.savingsDue=end;record.savingsCategory=savingsCategories.includes(category.value)?category.value:'Other';record.notes=notes.value.trim().slice(0,600);savingsNormalize(record);savingsUpdateBalance(record);if(!editing)list('Savings').push(record)},editing?'Savings goal updated.':'Savings goal created.')
 };editor.append(form);
 if(savingsMessage){const status=el('p',savingsMessage,'task-status');status.setAttribute('role','status');(savingsMessageAt==='activity'&&savingsSelected?$('savings-detail')||editor:editor).append(status)}
}

// V2.10.4 — manual debt ledger; no automatic interest or bank transfers.
let debtSelected=null,debtEdit=null,debtDraft=null,debtTxEdit=null,debtTxDraft=null,debtMessage='',debtMessageAt='goal',debtFilter='All',debtBack='My Day';
const debtTypes=['Personal loan','Credit card','Installment','Family / friend','Other'];
// Dates are anchored to the first payment day, even after a short month.
function installmentDate(first,offset){
 const [y,m,d]=first.split('-').map(Number),month=(m-1+offset)%12,year=y+Math.floor((m-1+offset)/12);
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const last=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month];
 return String(year).padStart(4,'0')+'-'+String(month+1).padStart(2,'0')+'-'+String(Math.min(last,d)).padStart(2,'0')
}
function termValid(g){
 const n=g.debtMonths;
 return Number.isInteger(n)&&n>=1&&n<=12&&debtOpening(g)>=n&&validCalendarDate(g.debtFirstDue)&&validCalendarDate(installmentDate(g.debtFirstDue,n-1))
}
function debtPlan(g){
 if(!termValid(g))return [];
 const n=g.debtMonths,start=debtOpening(g),base=Math.floor(start/n),extra=start%n,fees=debtCharges(g);
 let paid=debtPaid(g);
 return Array.from({length:n},(_,i)=>{
  const amount=base+(i<extra?1:0)+(i===n-1?fees:0),applied=Math.min(paid,amount);
  paid-=applied;
  return {month:i+1,date:installmentDate(g.debtFirstDue,i),amount,left:amount-applied}
 })
}
function debtNext(g){return debtPlan(g).find(r=>r.left>0)}
function debtReserve(g){
 const saved=g.debtReserved;
 return Number.isSafeInteger(saved)&&saved>0?Math.min(saved,debtBalance(g)):0
}
function dailyTarget(next,today,saved){
 const days=(Date.parse(next.date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000+1;
 const gap=Math.max(0,next.left-saved);
 return {days,gap,daily:days>0?Math.ceil(gap/days):null}
}
function dailyCard(g,next,today,full){
 const box=el('div',null,'daily-debt'),title=el('strong'),note=el('small');
 box.append(el('span','Daily Savings Plan','daily-heading'),title,note);
 function show(saved){
  const {days,gap,daily}=dailyTarget(next,today,saved);
  title.textContent=!gap?'Fully set aside · payment still due':days<=0?'Overdue · '+peso(gap)+' still needed':days===1?'Set aside '+peso(gap)+' today':'Save '+peso(daily)+' per day';
  note.textContent=(saved?peso(saved)+' set aside · ':'')+(gap&&days>1?peso(gap)+' needed over '+days+' days, including today and the due date.':days<1?'Payment overdue':days===1?'Due today':'Ready for the next payment')
 }
 const saved=debtReserve(g);
 show(saved);
 if(full){
  const form=el('form',null,'daily-form'),label=el('label',null,'task-field'),input=el('input'),submit=el('button','Save total','primary'),feedback=el('small');
  input.type='number';input.min='0';input.max=(debtBalance(g)/100).toFixed(2);input.step='0.01';input.required=true;input.value=(saved/100).toFixed(2);
  input.setAttribute('aria-label','Already set aside (PHP)');submit.type='submit';
  label.append(el('span','Already set aside (PHP)'),input);form.append(label,submit);
  feedback.setAttribute('aria-live','polite');
  input.oninput=()=>{
   const total=financeParse(input.value);
   if(total===null||total>debtBalance(g)){feedback.textContent='Enter a total from ₱0 to '+peso(debtBalance(g));show(saved);return}
   feedback.textContent=total===saved?'':'Preview · save your new total to keep it.';show(total)
  };
  form.onsubmit=e=>{
   e.preventDefault();const total=financeParse(input.value);
   if(total===null||total>debtBalance(g))return;
   debtMessageAt='activity';debtCommit(()=>{g.debtReserved=total},'Savings total updated. No payment recorded.')
  };
  box.append(form,feedback,el('small','Enter the total saved for this debt. Recording a payment uses these savings first. No money moves.'))
 }
 return box
}
function debtPlanCard(g,full=false){
 const rows=debtPlan(g),next=rows.find(r=>r.left),paid=rows.filter(r=>!r.left).length;
 const box=el('section',null,'term-card'),today=dateKey();
 const past=rows.filter(r=>r.left&&r.date<today).reduce((sum,r)=>sum+r.left,0);
 box.append(el('strong',paid+' of '+rows.length+' installments paid','term-count'));
 if(next)box.append(el('div',peso(next.left)+' due '+plannerDateLabel(next.date),'term-next'));
 if(next)box.append(dailyCard(g,next,today,full));
 if(past)box.append(el('strong',peso(past)+' total overdue','debt-overdue'));
 if(full){
  const detail=el('details',null,'term-table');detail.open=true;
  detail.append(el('summary','Payment schedule'));
  for(const r of rows){
   const row=el('div',null,'term-line');
   const state=!r.left?'Paid':r.date<today?'Overdue':r.date===today?'Due today':'Upcoming';
   row.append(el('span',r.month+'. '+plannerDateLabel(r.date)),el('strong',peso(r.amount)),el('small',state+(r.left&&r.left<r.amount?' · '+peso(r.left)+' left':''),!r.left?'term-paid':r.date<today?'debt-overdue':''));
   detail.append(row)
  }
  box.append(detail,el('small','Payments cover the earliest installment first. Added charges go on the final installment.'))
 }
 return box
}

function debtRecords(){return Array.isArray(db['Debt Tracker'])?db['Debt Tracker']:[]}
function debtOpening(g){
 if(Number.isSafeInteger(g.debtOpening)&&g.debtOpening>=0&&g.debtOpening<=financeLimit)return g.debtOpening;
 const raw=g.values?.[1],n=raw===undefined||String(raw).trim()===''?NaN:Number(raw);return Number.isFinite(n)&&n>=0&&n<=financeLimit/100?Math.round(n*100):null
}
function debtHistory(g){return Array.isArray(g.debtEntries)?g.debtEntries:[]}
function debtBalance(g){const start=debtOpening(g);if(start===null)return null;return debtHistory(g).reduce((n,e)=>n+(e.kind==='Charge'?e.cents:-e.cents),start)}
function debtPaid(g){return debtHistory(g).filter(e=>e.kind==='Payment').reduce((n,e)=>n+e.cents,0)}
function debtCharges(g){return debtHistory(g).filter(e=>e.kind==='Charge').reduce((n,e)=>n+e.cents,0)}
function debtClosed(g){return debtBalance(g)===0}
function debtTotal(){return debtRecords().reduce((n,g)=>n+(debtBalance(g)||0),0)}
function debtDueOn(key){return key?debtRecords().filter(g=>debtBalance(g)>0&&(g.debtDue===key||debtPlan(g).some(r=>r.date===key&&r.left))):[]}
function debtReminderGroups(today){const due=debtRecords().filter(g=>debtBalance(g)>0&&validCalendarDate(g.debtDue));return {overdue:due.filter(g=>g.debtDue<today),today:due.filter(g=>g.debtDue===today),soon:due.filter(g=>g.debtDue>today&&g.debtDue<=habitShift(today,7))}}
function debtValidLedger(start,entries){
 if(!Number.isSafeInteger(start)||start<0||start>financeLimit)return false;
 if(!Array.isArray(entries)||entries.some(e=>!e||!['Charge','Payment'].includes(e.kind)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>financeLimit||!validCalendarDate(e.date)))return false;
 let balance=start,charges=start;for(const e of [...entries].sort((a,b)=>a.date.localeCompare(b.date))){balance+=e.kind==='Charge'?e.cents:-e.cents;if(e.kind==='Charge')charges+=e.cents;if(balance<0||balance>financeLimit||!Number.isSafeInteger(charges))return false}return true
}
function debtNormalize(g){if(!Number.isSafeInteger(g.debtOpening))g.debtOpening=debtOpening(g);if(!Array.isArray(g.debtEntries))g.debtEntries=[]}
function debtSync(g){if(g.debtReserved)g.debtReserved=termValid(g)?debtReserve(g):0;if(termValid(g))g.debtDue=debtNext(g)?.date||"";g.values[1]=String(debtBalance(g)/100);g.done=debtClosed(g)}
function debtCommit(action,message){
 const old=JSON.stringify(db),idx=debtRecords().indexOf(debtSelected);
 try{action();save();debtMessage=message;render();return true}catch{db=JSON.parse(old);debtSelected=debtRecords()[idx]||null;debtEdit=null;debtDraft=null;debtTxEdit=null;debtTxDraft=null;debtMessage='Unable to save. Your previous debt data was kept.';render();return false}
}
function debtOpen(g){debtSelected=g;debtTxEdit=null;debtTxDraft=null;debtMessage='';render();$('debt-detail')?.scrollIntoView?.({block:'start'})}
function debtEditRecord(g){debtEdit=g;debtDraft=null;debtMessage='';render();$('debt-editor')?.scrollIntoView?.({block:'start'})}
function debtDailyTotals(records,today){
 const parts=[];
 let total=0,late=0,excluded=0;
 for(const g of records){
  if(debtClosed(g))continue;
  if(!termValid(g)){excluded++;continue}
  const rows=debtPlan(g).filter(r=>r.left>0);
  const past=rows.reduce((n,r)=>n+(r.date<today?r.left:0),0);
  const saved=debtReserve(g),arrears=Math.max(0,past-saved);
  const next=rows.find(r=>r.date>=today);
  const daily=next?dailyTarget(next,today,Math.max(0,saved-past)).daily:0;
  total+=daily;late+=arrears;
  parts.push({g,daily,arrears,next})
 }
 return {total,late,excluded,parts}
}
function debtDailyOverview(records,today){
 const {total,late,excluded,parts}=debtDailyTotals(records,today);
 const panel=el('section',null,'overall-daily');
 panel.append(el('span','Overall daily savings','daily-heading'),el('strong',peso(total)+' per day','overall-amount'));
 if(parts.length){
  panel.append(el('small','Includes the next installment due today or later for each plan, after savings.'));
  if(late)panel.append(el('strong',peso(late)+' overdue still needed separately','debt-overdue'));
  const details=el('details',null,'term-table');
  details.append(el('summary','Daily breakdown ('+parts.length+')'));
  for(const {g,daily,arrears,next} of parts){
   const row=el('div',null,'overall-row');
   row.append(el('span',g.values[0]||'Untitled debt'),el('strong',peso(daily)+'/day'));
   if(next)row.append(el('small','Due '+plannerDateLabel(next.date)));
   if(arrears)row.append(el('small',peso(arrears)+' overdue shortfall','debt-overdue'));
   details.append(row)
  }
  panel.append(details)
 }else if(!excluded)panel.append(el('small','No active installment plans.'));
 if(excluded)panel.append(el('small',excluded+' excluded · Choose a 1–12 month term and first payment date to include each debt.'));
 return panel
}
function renderDebt(){
 const today=dateKey(),records=debtRecords(),groups=debtReminderGroups(today);
 if(debtSelected&&!records.includes(debtSelected)){debtSelected=null;debtTxEdit=null;debtTxDraft=null}
 const summary=card('My debt overview',true),boxes=el('div',null,'debt-summary'),paid=records.reduce((n,g)=>n+debtPaid(g),0);
 for(const [label,value] of [['Outstanding',peso(debtTotal())],['Payments recorded',peso(paid)],['Active debts',String(records.filter(g=>debtBalance(g)>0).length)],['Fully paid',String(records.filter(debtClosed).length)]]){const box=el('div',null,'finance-amount-box');box.append(el('span',label),el('strong',value));boxes.append(box)}summary.append(debtDailyOverview(records,today),boxes);
 summary.append(el('p','Check the estimated schedule against your lender’s statement.','hint'));
 const alerts=card('Payment reminders',true);
 for(const [key,label] of [['overdue','Overdue'],['today','Due today'],['soon','Due in the next 7 days']]){
  const rs=groups[key].slice().sort((a,b)=>a.debtDue.localeCompare(b.debtDue));if(!rs.length)continue;const block=el('section',null,'debt-reminder-group');block.append(el('strong',label,key==='overdue'?'debt-overdue':''));
  for(const g of rs){const b=btn(g.values[0]+' · '+(g.debtMonths?peso(debtNext(g)?.left||0)+' · ':'')+plannerDateLabel(g.debtDue),()=>debtOpen(g),'debt-reminder');b.setAttribute('aria-label','Open due debt '+g.values[0]);block.append(b)}alerts.append(block)
 }
 if(!groups.overdue.length&&!groups.today.length&&!groups.soon.length)alerts.append(el('p','No upcoming or overdue due dates.','task-empty'));
 const ledger=card('My debts',true),filters=el('div',null,'finance-filters');
 for(const filter of ['All','Active','Overdue','Fully paid']){const b=btn(filter,()=>{debtFilter=filter;render()},'task-filter');b.setAttribute('aria-label','Filter '+filter+' debts');b.setAttribute('aria-pressed',String(debtFilter===filter));filters.append(b)}ledger.append(filters);
 const visible=records.filter(g=>debtFilter==='All'||(debtFilter==='Active'?debtBalance(g)>0:debtFilter==='Overdue'?groups.overdue.includes(g):debtClosed(g))).slice().sort((a,b)=>Number(debtClosed(a))-Number(debtClosed(b))||(a.debtDue||'9999').localeCompare(b.debtDue||'9999'));
 for(const g of visible){const bal=debtBalance(g),start=debtOpening(g),full=start===null?0:start+debtCharges(g),paid=debtPaid(g),closed=debtClosed(g),entry=el('article',null,'debt-card'),head=el('div',null,'savings-goal-head'),copy=el('div');
  copy.append(el('strong',g.values[0]||'Untitled debt'),el('span',(g.debtType||'Other')+(g.debtLender?' · '+g.debtLender:''),'finance-entry-meta'));const status=closed?'Fully paid ♡':groups.overdue.includes(g)?'Overdue':groups.today.includes(g)?'Due today':'Active';head.append(copy,el('span',status,closed?'savings-reached':groups.overdue.includes(g)?'debt-overdue':'savings-status'));entry.append(head);
  entry.append(el('p',bal===null?'Previous amount needs correction':peso(bal)+' outstanding','debt-amount'));if(start!==null&&full>0){const progress=el('progress');progress.max=full;progress.value=Math.min(full,paid);progress.setAttribute('aria-label','Repayment progress '+g.values[0]);entry.append(progress,el('p',Math.round(100*paid/full)+'% repaid · '+peso(paid)+' of '+peso(full),'finance-entry-meta'))}
  if(termValid(g))entry.append(debtPlanCard(g));else if(g.debtDue&&!closed)entry.append(el('p','Next due: '+plannerDateLabel(g.debtDue),'finance-entry-meta'));if(g.notes)entry.append(el('p',g.notes,'task-note'));
  const buttons=el('div',null,'task-row-actions'),open=btn('Open debt',()=>debtOpen(g),'primary'),edit=btn('Edit',()=>debtEditRecord(g)),del=btn('Delete',()=>{if(!confirm('Delete this debt and all its history?'))return;if(debtSelected===g){debtSelected=null;debtTxEdit=null;debtTxDraft=null}if(debtEdit===g){debtEdit=null;debtDraft=null}debtMessageAt='goal';debtCommit(()=>db['Debt Tracker']=debtRecords().filter(x=>x!==g),'Debt deleted.')});
  open.setAttribute('aria-label','Open debt '+g.values[0]);edit.setAttribute('aria-label','Edit debt '+g.values[0]);del.setAttribute('aria-label','Delete debt '+g.values[0]);buttons.append(open,edit,del);entry.append(buttons);ledger.append(entry)
 }
 if(!visible.length)ledger.append(el('p','No matching debts.','task-empty'));
 ledger.append(btn('+ Add debt',()=>{debtEdit=null;debtDraft=null;debtMessage='';render();$('debt-editor')?.scrollIntoView?.({block:'start'})}));
 if(debtSelected){
  const g=debtSelected,c=card(g.values[0]+' · payment activity',true);c.id='debt-detail';c.append(el('p','Outstanding: '+(debtBalance(g)===null?'Needs correction':peso(debtBalance(g))),'finance-total'),btn('Close debt',()=>{debtSelected=null;debtTxEdit=null;debtTxDraft=null;render()}));
  if(debtOpening(g)!==null){
   if(termValid(g))c.append(debtPlanCard(g,true));
   const f=el('form',null,'debt-transaction-form');if(!debtTxDraft)debtTxDraft={kind:debtTxEdit?.kind||'Payment',amount:debtTxEdit?String(debtTxEdit.cents/100):'',date:debtTxEdit?.date||today,note:debtTxEdit?.note||''};
   function txField(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=debtTxDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>debtTxDraft[k]=v.value;w.append(v);f.append(w);return v}
   const kind=txField('Debt activity type','kind','select',['Payment','Charge']),amount=txField('Debt activity amount (PHP)','amount','number'),date=txField('Debt activity date','date','date'),notes=txField('Debt activity note (optional)','note','textarea');amount.required=date.required=true;amount.min='0.01';amount.max='999999999.99';amount.step='0.01';date.max=today;notes.maxLength=300;notes.rows=2;
   const next=debtNext(g);
   if(next&&!debtTxEdit){
    const fill=btn('Use next amount · '+peso(next.left),()=>{
     kind.value='Payment';amount.value=(next.left/100).toFixed(2);kind.onchange();amount.oninput();amount.focus()
    },'term-fill');fill.type='button';f.append(fill)
   }
   const actions=el('div',null,'task-form-actions'),submit=el('button',debtTxEdit?'Save activity':'Record activity','primary');submit.type='submit';actions.append(submit);if(debtTxEdit){const cancel=btn('Cancel activity edit',()=>{debtTxEdit=null;debtTxDraft=null;debtMessage='';render()});cancel.type='button';actions.append(cancel)}f.append(actions);
   f.onsubmit=e=>{e.preventDefault();debtMessageAt='activity';Object.assign(debtTxDraft,{kind:kind.value,amount:amount.value,date:date.value,note:notes.value});const cents=financeParse(amount.value),key=date.value;if(!cents||!validCalendarDate(key)||key>today||!['Payment','Charge'].includes(kind.value)){debtMessage='Enter a positive amount and valid date through today.';render();return}
    const entry={kind:kind.value,cents,date:key,note:notes.value.trim().slice(0,300)},oldHistory=debtHistory(g),updated=debtTxEdit?oldHistory.map(x=>x===debtTxEdit?entry:x):[...oldHistory,entry];
    if(!debtValidLedger(debtOpening(g),updated)){debtMessage='This activity would overpay the debt, create a negative historical balance, or exceed the supported amount.';render();return}
    const editing=!!debtTxEdit;debtTxEdit=null;debtTxDraft=null;debtCommit(()=>{debtNormalize(g);const before=debtPaid(g),reserve=debtReserve(g);g.debtEntries=updated;g.debtReserved=Math.max(0,reserve-Math.max(0,debtPaid(g)-before));debtSync(g)},editing?'Debt activity updated.':kind.value+' recorded.')
   };c.append(f,el('p','Charge means an actual additional amount owed, such as a confirmed fee. No interest is calculated automatically.','hint'));
  }else c.append(el('p','Edit the debt and correct its starting balance first.','hint'));
  if(debtBalance(g)>0)c.append(btn(g.debtMonths?'Edit installment plan':'Edit due date or add installments',()=>debtEditRecord(g)));
  c.append(el('h3','Activity history'),el('p','Starting balance: '+(debtOpening(g)===null?'Needs correction':peso(debtOpening(g)))+' (before recorded payments)','finance-entry-meta'));
  const history=[...debtHistory(g)].reverse().sort((a,b)=>b.date.localeCompare(a.date));
  for(const e of history){const row=el('article',null,'finance-entry'),top=el('div',null,'finance-entry-top'),copy=el('div',null,'finance-entry-copy');copy.append(el('strong',e.kind),el('span',plannerDateLabel(e.date),'finance-entry-meta'));if(e.note)copy.append(el('p',e.note,'task-note'));top.append(copy,el('strong',(e.kind==='Charge'?'+':'−')+peso(e.cents),e.kind==='Charge'?'negative':'positive'));row.append(top);
   const actions=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{debtTxEdit=e;debtTxDraft=null;debtMessage='';render();$('debt-detail')?.scrollIntoView?.({block:'start'})}),remove=btn('Delete',()=>{if(!confirm('Delete this debt activity?'))return;debtMessageAt='activity';const updated=debtHistory(g).filter(x=>x!==e);if(!debtValidLedger(debtOpening(g),updated)){debtMessage='Cannot remove this activity because it would create a negative balance.';render();return}if(debtTxEdit===e){debtTxEdit=null;debtTxDraft=null}debtCommit(()=>{debtNormalize(g);const before=debtPaid(g),reserve=debtReserve(g);g.debtEntries=updated;g.debtReserved=Math.max(0,reserve-Math.max(0,debtPaid(g)-before));debtSync(g)},'Activity deleted.')});edit.setAttribute('aria-label','Edit '+e.kind+' '+e.date+' '+peso(e.cents));remove.setAttribute('aria-label','Delete '+e.kind+' '+e.date+' '+peso(e.cents));actions.append(edit,remove);row.append(actions);c.append(row)
  }if(!history.length)c.append(el('p','No recorded activity yet.','task-empty'))
 }
 const editor=card(debtEdit?'Edit debt':'Add debt',true),form=el('form',null,'debt-form');editor.id='debt-editor';
 if(!debtDraft)debtDraft={name:debtEdit?.values?.[0]||'',opening:debtEdit&&debtOpening(debtEdit)!==null?String(debtOpening(debtEdit)/100):'',months:String(debtEdit?.debtMonths||0),due:debtEdit?.debtFirstDue||debtEdit?.debtDue||'',lender:debtEdit?.debtLender||'',type:debtEdit?.debtType||'Other',notes:debtEdit?.notes||''};
 function field(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=debtDraft[k];v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>debtDraft[k]=v.value;w.append(v);form.append(w);return v}
 const name=field('Debt name','name','text'),opening=field('Starting balance (PHP)','opening','number'),term=field('Repayment term','months','select',[]),due=field('Next due date (optional)','due','date'),lender=field('Lender (optional)','lender','text'),type=field('Debt type','type','select',debtTypes),notes=field('Debt notes (optional)','notes','textarea');name.required=opening.required=true;name.maxLength=100;lender.maxLength=100;opening.min='0';opening.max='999999999.99';opening.step='0.01';notes.maxLength=600;notes.rows=2;
 for(let n=0;n<=12;n++){
  const option=el('option',n?n+' month'+(n===1?'':'s'):'Manual due date');option.value=String(n);term.append(option)
 }
 term.value=debtDraft.months;term.parentElement.firstChild.textContent='Repayment term (1–12 months)';
 const preview=el('div',null,'term-preview');preview.setAttribute('aria-live','polite');form.append(preview);
 function updatePlan(){
  const n=Number(term.value),start=financeParse(opening.value);
  const label=n?'First payment date':'Next due date (optional)';
  due.parentElement.firstChild.textContent=label;due.setAttribute('aria-label',label);due.required=!!n;
  preview.replaceChildren();preview.hidden=!n;
  if(!n)return;
  if(start===null||start<n){preview.append(el('span','Enter a starting balance of at least '+peso(n)+'.'));return}
  const base=Math.floor(start/n),amount=base+(start%n?1:0);
  preview.append(el('strong',peso(base)+(amount!==base?' – '+peso(amount):'')+' per month'),el('small','Before additional charges. No automatic interest.'));
  const plan={debtOpening:start,debtFirstDue:due.value,debtMonths:n,debtEntries:debtEdit?debtHistory(debtEdit):[]};
  if(!termValid(plan)){preview.append(el('span','Choose a valid first payment date.'));return}
  const target=debtNext(plan);if(target)preview.append(dailyCard(debtEdit||plan,target,dateKey(),false));
  preview.append(el('span','Final due date · '+plannerDateLabel(installmentDate(due.value,n-1))));
  if(debtEdit&&debtHistory(debtEdit).length)preview.append(el('small','Recalculates from the starting balance and applies all recorded payments. Additional charges go on the last payment.'))
 }
 for(const v of [term,due,opening]){
  const keep=v.oninput;
  v.oninput=v.onchange=()=>{
   if(v===term&&debtEdit?.debtMonths&&term.value!==debtDraft.months){
    if(term.value==='0'&&due.value===debtEdit.debtFirstDue)due.value=debtDraft.due=debtEdit.debtDue||'';
    else if(debtDraft.months==='0'&&due.value===debtEdit.debtDue)due.value=debtDraft.due=debtEdit.debtFirstDue
   }
   keep();updatePlan()
  }
 }
 updatePlan();
 const actions=el('div',null,'task-form-actions'),submit=el('button',debtEdit?'Save debt':'Add debt','primary');submit.type='submit';actions.append(submit);if(debtEdit){const cancel=btn('Cancel debt edit',()=>{debtEdit=null;debtDraft=null;debtMessage='';render()});cancel.type='button';actions.append(cancel)}form.append(actions);
 form.onsubmit=e=>{e.preventDefault();debtMessageAt='goal';Object.assign(debtDraft,{months:term.value,name:name.value,opening:opening.value,due:due.value,lender:lender.value,type:type.value,notes:notes.value});const title=name.value.trim().slice(0,100),start=financeParse(opening.value),key=due.value;
  if(!title||start===null||(!debtEdit&&start===0)||key&&!validCalendarDate(key)||!debtValidLedger(start,debtEdit?debtHistory(debtEdit):[])){debtMessage='Enter a valid debt name, starting balance and optional due date. The recorded history must stay nonnegative.';render();return}
  const months=Number(term.value);
  if(months&&!termValid({debtOpening:start,debtMonths:months,debtFirstDue:key})){debtMessage='Choose a valid first payment date and allow at least one centavo per month.';render();return}
  const editing=debtEdit,record=editing||{values:[title,'0'],done:false,debtEntries:[]};debtEdit=null;debtDraft=null;debtSelected=record;debtTxEdit=null;debtTxDraft=null;
  debtCommit(()=>{record.values[0]=title;record.debtOpening=start;record.debtDue=key;if(months){record.debtMonths=months;record.debtFirstDue=key}else{delete record.debtMonths;delete record.debtFirstDue}record.debtLender=lender.value.trim().slice(0,100);record.debtType=debtTypes.includes(type.value)?type.value:'Other';record.notes=notes.value.trim().slice(0,600);debtNormalize(record);debtSync(record);if(!editing)list('Debt Tracker').push(record)},editing?'Debt updated.':'Debt added.')
 };editor.append(form,el('p','Choose 1–12 months for equal installments or keep a manual due date. Use the balance before the payments listed here. No payments are sent.','hint'));
 if(debtMessage){const status=el('p',debtMessage,'task-status');status.setAttribute('role','status');(debtMessageAt==='activity'&&debtSelected?$('debt-detail')||editor:editor).append(status)}
}

// V2.10.5 — personal, non-diagnostic wellness journaling.
let wellnessDate='',wellnessDraft=null,wellnessActivityEdit=null,wellnessActivityDraft='',wellnessMessage='',wellnessMessageAt='checkin',wellnessBack='My Day';
const wellnessEnergy=['Not recorded','Low','Medium','High'];
function wellnessDay(key){const r=db.wellnessDays?.[key];return r&&typeof r==='object'&&!Array.isArray(r)?r:{}}
function wellnessMood(key){const r=(Array.isArray(db.Mood)?db.Mood:[]).find(e=>e.date===key);return journalMoodOptions.some(x=>x[0]===r?.values?.[0])?r.values[0]:''}
function wellnessActivities(){return Array.isArray(db.Wellness)?db.Wellness:[]}
function wellnessDue(key){return wellnessActivities().filter(a=>!a.wellnessStart||a.wellnessStart<=key)}
function wellnessChecked(a,key){return a.wellnessHistory?.[key]===true||(!a.wellnessStart&&a.done&&key===dateKey())}
function wellnessNumber(value,max,whole=false){if(value==='')return null;const v=Number(value);return Number.isFinite(v)&&v>=0&&v<=max&&(!whole||Number.isInteger(v))?v:NaN}
function wellnessHasDay(r){return Object.keys(r).some(k=>['energy','sleep','water','movement','note'].includes(k)&&r[k]!==null&&r[k]!=='')}
function wellnessCommit(action,message){
 const old=JSON.stringify(db);
 try{action();save();wellnessMessage=message;render();return true}catch{db=JSON.parse(old);wellnessActivityEdit=null;wellnessActivityDraft='';wellnessDraft=null;wellnessMessage='Unable to save. Your previous wellness data was kept.';render();return false}
}
function wellnessSelect(key){if(!validCalendarDate(key)||key>dateKey())return;wellnessDate=key;wellnessDraft=null;wellnessActivityEdit=null;wellnessActivityDraft='';wellnessMessage='';render()}
function wellnessToggle(a,key,checked){
 if(!wellnessDue(key).includes(a))return;wellnessMessageAt='activity';wellnessCommit(()=>{if(!a.wellnessStart){a.wellnessStart=key<dateKey()?key:dateKey();a.wellnessHistory=a.done?{[dateKey()]:true}:{};a.done=false}if(!a.wellnessHistory||typeof a.wellnessHistory!=='object')a.wellnessHistory={};if(checked)a.wellnessHistory[key]=true;else delete a.wellnessHistory[key]},checked?'Self-care activity recorded.':'Activity reopened.')
}
function renderWellness(){
 const today=dateKey();if(!validCalendarDate(wellnessDate)||wellnessDate>today)wellnessDate=today;
 const key=wellnessDate,record=wellnessDay(key),mood=wellnessMood(key);
 const c=card('Daily wellness check-in',true),nav=el('div',null,'planner-nav'),prev=btn('‹',()=>wellnessSelect(habitShift(key,-1))),next=btn('›',()=>wellnessSelect(habitShift(key,1))),picker=el('input');
 prev.setAttribute('aria-label','Previous wellness day');next.setAttribute('aria-label','Next wellness day');next.disabled=key>=today;picker.type='date';picker.max=today;picker.value=key;picker.setAttribute('aria-label','Wellness date');picker.onchange=()=>wellnessSelect(picker.value);nav.append(prev,picker,next);c.firstChild.remove();nav.classList.add('care-date');c.append(nav);
 if(key!==today)nav.append(btn('Today',()=>wellnessSelect(today),'task-filter'));
 if(!wellnessDraft)wellnessDraft={mood:mood||'No change',energy:record.energy||'Not recorded',sleep:record.sleep??'',water:record.water??'',movement:record.movement??'',note:record.note||''};
 const form=el('form',null,'wellness-form');
 const moodWrap=el('div',null,'wellness-mood-wrap');moodWrap.append(el('strong','How are you feeling?'));const moods=el('div',null,'wellness-moods');
 for(const [label,icon] of journalMoodOptions){const b=btn('',()=>{wellnessDraft.mood=label;for(const it of moods.children)it.setAttribute('aria-pressed',String(it===b))},'wellness-mood');b.type='button';b.setAttribute('aria-label','Wellness mood '+label);b.setAttribute('aria-pressed',String(wellnessDraft.mood===label));b.append(el('span',icon),el('span',label));moods.append(b)}
 moodWrap.append(moods,el('p','Mood is shared with My Journal for this date.','finance-entry-meta'));form.append(moodWrap);
 function field(label,k,type,opts){const w=el('label',null,'task-field'),v=el(opts?'select':type==='textarea'?'textarea':'input');w.append(el('span',label));if(opts)for(const x of opts)v.append(el('option',x));else if(type!=='textarea')v.type=type;v.value=String(wellnessDraft[k]??'');v.setAttribute('aria-label',label);v.oninput=v.onchange=()=>wellnessDraft[k]=v.value;w.append(v);form.append(w);return v}
 const energy=field('Energy','energy','select',wellnessEnergy),sleep=field('Sleep hours (optional)','sleep','number'),water=field('Water glasses (optional)','water','number'),movement=field('Movement minutes (optional)','movement','number'),note=field('Wellness note (optional)','note','textarea');
 for(const [v,max,step] of [[sleep,24,.25],[water,100,1],[movement,1440,1]]){v.min=0;v.max=max;v.step=step;v.placeholder='Not recorded'}note.maxLength=1000;note.rows=3;
 const options=el('details',null,'care-note day-paper');
 options.append(el('summary',wellnessDraft.note?'📝 Edit note & options':'📝 Note & options'),note.parentElement);
 energy.parentElement.remove();
 const choices=el('div',null,'care-energy');choices.append(el('strong','⚡ Energy'));
 for(const val of wellnessEnergy.slice(1)){
  const b=btn(val,()=>{
   wellnessDraft.energy=wellnessDraft.energy===val?'Not recorded':val;
   for(const child of choices.children)if(child!==choices.firstChild)child.setAttribute('aria-pressed',String(child.textContent===wellnessDraft.energy))
  },'care-choice');b.type='button';b.setAttribute('aria-pressed',String(wellnessDraft.energy===val));choices.append(b)
 }
 moodWrap.append(choices);moodWrap.classList.add('day-paper');
 const metrics=el('div',null,'care-metrics');
 for(const [key,title,unit,icon,v,delta] of [['water','Water','glasses','💧',water,1],['sleep','Sleep','hours','🌙',sleep,.25],['movement','Movement','minutes','👟',movement,5]]){
  const tile=el('div',null,'day-paper care-metric'),label=v.parentElement;
  label.firstChild.textContent=title;v.placeholder='—';v.setAttribute('aria-label',title+' in '+unit);
  const buttons=el('div',null,'care-step');
  for(const direction of [-1,1]){
   const b=btn(direction===1?'+':'−',()=>{
    const next=Number(v.value||0)+direction*delta;
    v.value=String(Math.max(0,Math.min(Number(v.max),next)));wellnessDraft[key]=v.value
   },'care-stepper');b.type='button';b.setAttribute('aria-label',(direction===1?'Increase ':'Decrease ')+title.toLowerCase());buttons.append(b)
  }
  tile.append(el('span',icon,'care-icon'),label,el('small',unit),buttons);metrics.append(tile)
 }
 form.append(metrics);
 const actions=el('div',null,'task-form-actions'),submit=el('button','✓ Save check-in','primary');submit.type='submit';actions.append(submit);
 if(wellnessHasDay(record)){const clear=btn('Clear wellness entry',()=>{if(!confirm('Clear wellness details for this date? Your journal mood will be kept.'))return;wellnessMessageAt='checkin';wellnessDraft=null;wellnessCommit(()=>{delete db.wellnessDays[key]},'Wellness details cleared. Journal mood kept.')});clear.type='button';options.append(clear)}form.append(actions,options);
 form.onsubmit=e=>{e.preventDefault();wellnessMessageAt='checkin';Object.assign(wellnessDraft,{sleep:sleep.value,water:water.value,movement:movement.value,note:note.value});const sh=wellnessNumber(sleep.value,24),wg=wellnessNumber(water.value,100,true),mv=wellnessNumber(movement.value,1440,true);
  if([sh,wg,mv].some(Number.isNaN)||!wellnessEnergy.includes(wellnessDraft.energy)){wellnessMessage='Enter valid nonnegative values within the displayed limits.';render();return}
  const nextRecord={};if(wellnessDraft.energy!=='Not recorded')nextRecord.energy=wellnessDraft.energy;if(sh!==null)nextRecord.sleep=sh;if(wg!==null)nextRecord.water=wg;if(mv!==null)nextRecord.movement=mv;if(note.value.trim())nextRecord.note=note.value.trim().slice(0,1000);
  const selected=wellnessDraft.mood;if(!wellnessHasDay(nextRecord)&&!journalMoodOptions.some(x=>x[0]===selected)){wellnessMessage='Add at least one detail or choose a mood.';render();return}
  wellnessDraft=null;wellnessCommit(()=>{if(!db.wellnessDays||typeof db.wellnessDays!=='object'||Array.isArray(db.wellnessDays))db.wellnessDays={};if(wellnessHasDay(nextRecord))db.wellnessDays[key]=nextRecord;else delete db.wellnessDays[key];if(journalMoodOptions.some(x=>x[0]===selected)){const old=journalList('Mood'),existing=old.find(e=>e.date===key);db.Mood=[...old.filter(e=>e.date!==key),{...(existing||{}),values:[selected,existing?.values?.[1]||''],date:key}]}},'Wellness check-in saved.')
 };c.append(form);options.append(el('p','All fields are optional. Tap a selected energy level again to clear it.','hint'));
 if(db.energy&&db.energy!=='Not logged'||db.sleep)c.append(el('p','Earlier undated entry: '+(db.energy&&db.energy!=='Not logged'?'Energy '+db.energy:'')+(db.sleep?' · Sleep '+db.sleep:'')+'. Kept separately from dated records.','hint'));
 if(wellnessMessage&&wellnessMessageAt==='checkin'){const status=el('p',wellnessMessage,'task-status');status.setAttribute('role','status');c.append(status)}
 const tasks=card('💗 Self-care',true),due=wellnessDue(key),completed=due.filter(a=>wellnessChecked(a,key)).length;tasks.firstChild.append(el('span',completed+' of '+due.length,'care-count'));
 const all=wellnessActivities();for(const a of all){
  const row=el('article',null,'wellness-activity'),main=el('div',null,'wellness-activity-main'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=wellnessChecked(a,key);checkbox.disabled=!due.includes(a);checkbox.setAttribute('aria-label','Complete wellness '+a.values[0]+' on '+key);checkbox.onchange=()=>wellnessToggle(a,key,checkbox.checked);
  const copy=el('div');copy.append(el('strong',a.values[0],checkbox.checked?'task-done':''));if(!due.includes(a))copy.append(el('p','Starts '+plannerDateLabel(a.wellnessStart),'finance-entry-meta'));main.append(checkbox,copy);row.append(main);
  const controls=el('div',null,'task-row-actions'),edit=btn('Edit',()=>{wellnessActivityEdit=a;wellnessActivityDraft=a.values[0];wellnessMessage='';render()}),del=btn('Delete',()=>{if(!confirm('Delete this self-care activity and its completion history?'))return;if(wellnessActivityEdit===a){wellnessActivityEdit=null;wellnessActivityDraft=''}wellnessMessageAt='activity';wellnessCommit(()=>{db.Wellness=wellnessActivities().filter(x=>x!==a)},'Activity deleted.')});
  edit.setAttribute('aria-label','Edit wellness activity '+a.values[0]);del.setAttribute('aria-label','Delete wellness activity '+a.values[0]);controls.append(edit,del);bloomOptions(row,main,controls,a.values[0]);tasks.append(row)
 }
 if(!all.length)tasks.append(el('p','Add a self-care activity that feels meaningful to you.','task-empty'));
 const af=el('form',null,'wellness-activity-form'),label=el('label',null,'task-field'),input=el('input');label.append(el('span',wellnessActivityEdit?'Edit activity':'New activity'));input.type='text';input.required=true;input.maxLength=100;input.value=wellnessActivityDraft;input.setAttribute('aria-label','Wellness activity name');input.oninput=()=>wellnessActivityDraft=input.value;label.append(input);const add=el('button',wellnessActivityEdit?'Save activity':'Add activity','primary');add.type='submit';af.append(label,add);
 if(wellnessActivityEdit){const cancel=btn('Cancel activity edit',()=>{wellnessActivityEdit=null;wellnessActivityDraft='';wellnessMessage='';render()});cancel.type='button';af.append(cancel)}
 af.onsubmit=e=>{e.preventDefault();wellnessMessageAt='activity';const title=input.value.trim().slice(0,100);if(!title)return;const existing=wellnessActivityEdit;wellnessActivityEdit=null;wellnessActivityDraft='';wellnessCommit(()=>{if(existing)existing.values[0]=title;else list('Wellness').push({values:[title],done:false,wellnessStart:key,wellnessHistory:{}})},existing?'Activity updated.':'Daily self-care activity added.')};const addPanel=el('details',null,'care-edit');addPanel.open=!!wellnessActivityEdit||!!wellnessActivityDraft;
 addPanel.append(el('summary',wellnessActivityEdit?'Edit activity':'＋ Add activity'),af);tasks.append(addPanel);
 if(wellnessMessage&&wellnessMessageAt==='activity'){const status=el('p',wellnessMessage,'task-status');status.setAttribute('role','status');tasks.append(status)}
 const history=card('Recent wellness check-ins',true),days=Array.from({length:7},(_,i)=>habitShift(key,-6+i));
 const moodGrid=el('div',null,'wellness-week');for(const day of days){const rec=wellnessDay(day),m=wellnessMood(day),icon=journalMoodOptions.find(x=>x[0]===m)?.[1]||'—',b=btn('',()=>wellnessSelect(day),'wellness-week-day');b.setAttribute('aria-label','View wellness '+day+(m?' '+m:''));b.setAttribute('aria-pressed',String(day===key));b.append(el('span',new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})),el('strong',icon),el('span',rec.sleep===undefined?'—':rec.sleep+'h'));moodGrid.append(b)}history.append(moodGrid,el('p','Mood and recorded sleep hours for seven days. A dash means not recorded.','finance-entry-meta'));
 const dated=[...new Set([...Object.keys(db.wellnessDays||{}),...(Array.isArray(db.Mood)?db.Mood:[]).map(x=>x.date)])].filter(d=>validCalendarDate(d)&&d<=today).sort((a,b)=>b.localeCompare(a)).slice(0,30);
 if(!dated.length)history.append(el('p','No dated check-ins yet.','task-empty'));
 for(const d of dated){const rec=wellnessDay(d),m=wellnessMood(d),row=el('article',null,'wellness-history-row'),head=el('div',null,'wellness-history-head');head.append(el('strong',plannerDateLabel(d)),btn('View',()=>wellnessSelect(d)));row.append(head);const parts=[m?'Mood: '+m:'',rec.energy?'Energy: '+rec.energy:'',rec.sleep!==undefined?'Sleep: '+rec.sleep+' h':'',rec.water!==undefined?'Water: '+rec.water+' glasses':'',rec.movement!==undefined?'Movement: '+rec.movement+' min':''].filter(Boolean);if(parts.length)row.append(el('p',parts.join(' · '),'finance-entry-meta'));if(rec.note)row.append(el('p',rec.note,'task-note'));history.append(row)}
}

function decorateFinancePage(m){
 const root=$('content'),cards=Array.from(root.children),dashboard=el('section',null,'day-dashboard feature-dashboard finance-dashboard'),scene=el('div',null,'day-scene feature-garden finance-scene');
 document.body.dataset.dayPhase=m;
 const top=el('div',null,'tools-header finance-top');
 top.append(btn('‹ Back',()=>{if(financeView==='Editor'){financeNavigate(financeEditorReturn);return}if(financeView!=='Overview'){financeNavigate('Overview');return}if(syncBackAction())return;go(financeBack)},'day-wood tools-back'),el('div','The AlphaLifaLounge','day-wood day-brand'),btn('Home',()=>{if(financeDirty()&&!confirm('Discard this unfinished transaction?'))return;go('Home')},'day-wood tools-home'));
 scene.append(top,el('h1',financeView==='Overview'?'My Finance':financeView==='Editor'?(financeEdit?'Edit transaction':'Record '+(financeDraft?.type||'transaction').toLowerCase()):financeView==='Reports'?'Finance Reports':financeView==='History'?'Transactions':'My Wallets','day-wood day-title tools-title'));
 if(financeView==='Overview'){
  const banner=el('section',null,'day-paper finance-dashboard-banner'),head=el('div',null,'finance-banner-head'),art=el('div',null,'feature-art');
  const info=toolVisuals.Finance;art.style.setProperty('--sprite-x',(info.cell%4)*100/3+'%');art.style.setProperty('--sprite-y',Math.floor(info.cell/4)*50+'%');art.setAttribute('role','img');art.setAttribute('aria-label',info.alt);
  const wrap=el('div',null,'feature-art-wrap');wrap.append(art,addToolMotion(art,'Finance'));
  const stats=el('div',null,'finance-available');const total=Object.values(financeAccountBalances()).reduce((sum,n)=>sum+n,0);
  stats.append(el('span','Available balance'),el('strong',peso(total),total<0?'negative':''),el('small','Recorded wallet balances'));
  head.append(wrap,stats);banner.append(head);
  const now=financeTotals(financeForMonth(dateKey().slice(0,7))),metrics=el('div',null,'finance-banner-metrics');
  for(const [label,amount,cls] of [['Income','+'+peso(now.income),'positive'],['Expenses','−'+peso(now.expense),'negative']]){
   const box=el('div');box.append(el('span',label+' this month'),el('strong',amount,cls));metrics.append(box)
  }
  banner.append(metrics);scene.append(banner)
 }
 const panels=el('div',null,'feature-panels finance-dashboard-panels');panels.append(...cards);scene.append(panels);
 const nav=el('nav',null,'finance-bottom-nav');nav.setAttribute('aria-label','Finance navigation');
 for(const [icon,label] of [['⌂','Overview'],['👛','Wallets'],['◷','History'],['▥','Reports']]){
  const b=financeIconButton(icon,label,()=>financeNavigate(label),'finance-nav-item');if(label===(financeView==='Editor'?financeEditorReturn:financeView))b.setAttribute('aria-current','page');nav.append(b)
 }
 scene.append(nav);dashboard.append(scene);root.replaceChildren(dashboard)
}
function decorateToolPage(p,m){
 if(p==='Finance'){decorateFinancePage(m);return}
 const root=$('content'),cards=Array.from(root.children),info=toolVisuals[p];
 document.body.dataset.dayPhase=dayPhase||m;
 const dashboard=el('section',null,'day-dashboard feature-dashboard');
 const scene=el('div',null,'day-scene feature-garden');
 const top=el('div',null,'tools-header');
 top.append(btn('‹ Back',()=>{if(syncBackAction())return;go(p==='Tasks'?taskBack:p==='Habits'?habitBack:p==='Goals'?goalBack:p==='Planner'?plannerBack:p==='Calendar'?calendarBack:p==='Schedules'?scheduleBack:p==='Focus'?focusBack:p==='Finance'?financeBack:p==='Savings'?savingsBack:p==='Debt Tracker'?debtBack:p==='Wellness'?wellnessBack:dayToolReturn===p?'Everyday Tools':'My Day')},'day-wood tools-back'),el('div','The AlphaLifaLounge','day-wood day-brand'),btn('Home',()=>go('Home'),'day-wood tools-home'));
 const bloom=['Tasks','Habits','Goals'].includes(p);
 scene.append(top,el('h1',p==='Wellness'?'My Wellness':organizerPages.includes(p)?'My Organizer':bloom?'My '+p:p,'day-wood day-title tools-title'));
 const banner=el('section',null,'day-paper feature-banner');
 const art=el('div',null,'feature-art');art.setAttribute('role','img');art.setAttribute('aria-label',info.alt);
 art.style.setProperty('--sprite-x',(info.cell%4)*100/3+'%');art.style.setProperty('--sprite-y',Math.floor(info.cell/4)*50+'%');
 const stats=el('div',null,'feature-stats');stats.append(el('h2',info.label,'feature-stat-label'));
 const items=p==='Focus'?[]:list(p);const completed=items.filter(x=>x.done).length;
 const money=n=>Number(n).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
 if(p==='Habits'){
  const due=habitDueList(dateKey()),n=due.filter(h=>habitChecked(h,dateKey())).length;
  stats.append(el('strong',n+' / '+due.length,'feature-stat-value'));const meter=el('progress');meter.max=Math.max(due.length,1);meter.value=n;meter.setAttribute('aria-label','Today’s habits completed');stats.append(meter);stats.append(el('p',due.length?n===due.length?'All done today! ♡':'Little steps build lasting habits.':'No habits scheduled today.'))
 }else if(p==='Schedules'){const due=scheduleDue(dateKey()),n=due.filter(s=>scheduleChecked(s,dateKey())).length;stats.append(el('strong',n+' / '+due.length,'feature-stat-value'));const meter=el('progress');meter.max=Math.max(due.length,1);meter.value=n;meter.setAttribute('aria-label','Today’s scheduled activities completed');stats.append(meter,el('p',due.length?'Today’s timetable':'No activities scheduled today.'))
 }else if(['Tasks','Goals'].includes(p)){
  stats.append(el('strong',completed+' / '+items.length,'feature-stat-value'));
  const meter=el('progress');meter.max=Math.max(items.length,1);meter.value=completed;meter.setAttribute('aria-label',info.label);stats.append(meter);if(p==='Tasks'){const today=dateKey();stats.append(el('p',items.filter(t=>!t.done).length+' open · '+items.filter(t=>taskMatches(t,'Overdue',today)).length+' overdue'))}if(p==='Goals'){const today=dateKey();stats.append(el('p',items.filter(g=>!g.done).length+' active · '+items.filter(g=>goalMatches(g,'Overdue',today)).length+' overdue'))}
 }else if(p==='Finance'){const data=financeTotals(financeRecords());stats.append(el('strong',peso(data.net),'feature-stat-value finance-banner-value'),el('p','Income: '+peso(data.income)),el('p','Expenses: '+peso(data.expense)))
 }else if(p==='Savings'){stats.append(el('strong',peso(savingsTotal()),'feature-stat-value finance-banner-value'),el('p',savingsRecords().filter(savingsReached).length+' goals reached'))
 }else if(p==='Debt Tracker'){stats.append(el('strong',peso(debtTotal()),'feature-stat-value finance-banner-value'),el('p',debtRecords().filter(debtClosed).length+' debts fully paid'))
 }else if(p==='Focus'){const f=focusStats(dateKey());stats.append(el('strong',String(f.count),'feature-stat-value'),el('p',f.minutes+' min focused today'))}
 else if(p==='Wellness'){const d=wellnessDay(dateKey()),m=wellnessMood(dateKey());stats.append(el('strong',m||d.energy||'Not recorded','feature-stat-value'));if(d.sleep!==undefined)stats.append(el('p','Sleep: '+d.sleep+' h'));if(d.water!==undefined)stats.append(el('p','Water: '+d.water+' glasses'))}
 else if(p==='Calendar'){const today=dateKey();stats.append(el('strong',String(calendarEventsFor(today).length),'feature-stat-value'),el('p',holidaysFor(today).map(h=>h.name).join(' · ')||'Philippine national holidays'))}
 else if(p==='Planner'){const today=dateKey(),rows=plannerRows(today);stats.append(el('strong',String(rows.length),'feature-stat-value'),el('p',rows.filter(r=>r.kind==='Event').length+' events · '+rows.filter(r=>['Task','Plan','Schedule','Habit','Goal'].includes(r.kind)&&!r.done).length+' open activities today'))}
 else{stats.append(el('strong',String(items.length),'feature-stat-value'))}
 const motionToggle=addToolMotion(art,p);const artWrap=el('div',null,'feature-art-wrap');artWrap.append(art,motionToggle);banner.append(artWrap,stats);scene.append(banner);
 if(p==='Wellness'){
  dashboard.classList.add('cozy');dashboard.classList.add('care');
  const gear=btn('⚙',()=>{journalSettingsReturn='Wellness';settingsFromGarden=false;settingsFromDay=false;go('Settings')},'day-wood garden-gear');
  gear.setAttribute('aria-label','Wellness settings');
  const right=el('div',null,'care-nav-actions');
  right.append(top.children[2],gear);top.append(right);
  document.body.dataset.dayPhase=m;
  const [check,activities,history]=cards,hero=el('div',null,'care-hero'),mood=check.querySelector('.wellness-mood-wrap');
  hero.append(artWrap,mood.firstChild);mood.prepend(hero);banner.remove();
  check.className='care-check';activities.className='day-paper care-activities';
  const past=el('details',null,'day-paper care-history');history.firstChild.remove();history.className='care-records';
  past.append(el('summary','📅 Check-in history'),history);
  const stack=el('div',null,'feature-panels care-stack');stack.append(check,activities,past);
  scene.append(stack);dashboard.append(scene);root.replaceChildren(dashboard);return
 }
 if(organizerPages.includes(p))return organizerPage(p,root,dashboard,scene,banner,stats,cards);
 if(bloom)return bloomPage(p,root,dashboard,scene,banner,stats,cards);
 const panels=el('div',null,'feature-panels');panels.append(...cards);scene.append(panels);dashboard.append(scene);root.replaceChildren(dashboard);
}
// V2.10.6 — persistent interactive garden, rewards and collection.
let gardenSelected=0,gardenPanel='',gardenSpecies='pink',gardenAnimation='idle',gardenAnimTimer=null,gardenMessage='',settingsFromGarden=false;
const gardenAsset='assets/my-garden/';
const gardenFlowers={pink:'Pink cosmos',daisy:'Golden daisy',lavender:'Lavender'};
const gardenCount=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):0;
const gardenHarvested=g=>Object.values(g.harvested).reduce((a,b)=>a+b,0);
const gardenLifetime=g=>gardenHarvested(g)+g.plots.filter(p=>p&&p.stage===3).length;
const gardenSeeds=g=>Math.max(0,3+g.earned+gardenHarvested(g)-g.spent);
function gardenState(){
 if(!db.livingGarden||typeof db.livingGarden!=='object'||Array.isArray(db.livingGarden))db.livingGarden={};
 const g=db.livingGarden;
 if(!Array.isArray(g.plots))g.plots=Array.from({length:6},()=>null);
 g.plots=Array.from({length:6},(_,i)=>{const p=g.plots[i];return p&&Object.prototype.hasOwnProperty.call(gardenFlowers,p.type)?{type:p.type,stage:Math.max(1,Math.min(3,Math.floor(Number(p.stage)||1))),lastWater:validCalendarDate(p.lastWater)?p.lastWater:'',plantedAt:validCalendarDate(p.plantedAt)?p.plantedAt:''}:null});
 g.earned=gardenCount(g.earned);
 g.spent=gardenCount(g.spent);
 g.harvested=Object.fromEntries(Object.keys(gardenFlowers).map(id=>[id,gardenCount(g.harvested?.[id])]));
 g.decor=Array.isArray(g.decor)?[...new Set(g.decor.filter(x=>['bench','lantern'].includes(x)))]:[];
 g.unlocked=Array.isArray(g.unlocked)?[...new Set(g.unlocked.filter(x=>['bench','lantern'].includes(x)))]:[];
 for(const [id,required] of [['bench',1],['lantern',2]])if((gardenLifetime(g)>=required||g.decor.includes(id)||loungeProgress().level>=(id==="lantern"?5:8))&&!g.unlocked.includes(id))g.unlocked.push(id);
 return g;
}
function gardenCompletedKeys(){
 const keys=[];
 for(const k of ['Tasks','Habits','Goals'])for(const item of Array.isArray(db[k])?db[k]:[]){
  if(!item.rewardId)item.rewardId='r'+(db.gardenRewardSeq=(Number(db.gardenRewardSeq)||0)+1);
  if(item.done)keys.push(k+':'+item.rewardId);
  if(k==='Habits')for(const [date,value] of Object.entries(item.history||{}))if(value===true)keys.push('HabitDay:'+item.rewardId+':'+date)
 }
 for(const [date,day] of Object.entries(db.dayRoutines||{}))for(const [phase,steps] of Object.entries(day||{}))for(const [i,v] of Object.entries(steps||{}))if(v===true)keys.push('Routine:'+date+':'+phase+':'+i);
 for(const [date,day] of Object.entries(db.dayGoals||{}))for(const [i,v] of Object.entries(day||{}))if(v===true)keys.push('DailyGoal:'+date+':'+i);
 return keys;
}
function gardenSyncRewards(){
 const g=gardenState(),keys=gardenCompletedKeys();
 if(!db.gardenRewards||typeof db.gardenRewards!=='object'||Array.isArray(db.gardenRewards)){
  db.gardenRewards={};g.earned=Math.max(g.earned,keys.length);for(const k of keys)db.gardenRewards[k]=true;return;
 }
 for(const key of keys)if(!Object.prototype.hasOwnProperty.call(db.gardenRewards,key)){db.gardenRewards[key]=true;g.earned++}
}

// V3.0.7 — Bubu & Dudu wardrobe, accessories, seasonal decor and companion reactions.
const characterOutfits=[
 {id:'classic',name:'Classic',emoji:'🤎',cost:'Always available',unlock:()=>true},
 {id:'cozy',name:'Cozy scarf',emoji:'🧣',cost:'Unlock at 2 garden blooms',unlock:s=>s.blooms>=2},
 {id:'garden',name:'Garden apron',emoji:'🌱',cost:'Unlock at 3 garden blooms',unlock:s=>s.blooms>=3},
 {id:'celebration',name:'Celebration',emoji:'🎉',cost:'Unlock after 5 completed tasks',unlock:s=>s.tasks>=5},
 {id:'festive',name:'Holiday sweater',emoji:'🎄',cost:'Unlock at 8 garden blooms',unlock:s=>s.blooms>=8}
];
const characterAccessories=[
 {id:'none',name:'No accessory',emoji:'—',cost:'Always available',unlock:()=>true},
 {id:'flower',name:'Flower crown',emoji:'🌸',cost:'Unlock at 2 garden blooms',unlock:s=>s.blooms>=2},
 {id:'ribbon',name:'Sweet ribbon',emoji:'🎀',cost:'Unlock after 3 completed tasks',unlock:s=>s.tasks>=3},
 {id:'backpack',name:'Little backpack',emoji:'🎒',cost:'Unlock after 5 completed tasks',unlock:s=>s.tasks>=5},
 {id:'star',name:'Star pin',emoji:'⭐',cost:'Unlock after 5 Bible chapters',unlock:s=>s.bible>=5}
];
const characterSeasons=[
 {id:'Auto',name:'Automatic seasonal theme',emoji:'🌷'},
 {id:'Spring',name:'Spring garden',emoji:'🌸'},
 {id:'Valentine',name:'Valentine sweetness',emoji:'💗'},
 {id:'Birthday',name:'Birthday celebration',emoji:'🎂'},
 {id:'Christmas',name:'Christmas Wonderland',emoji:'🎄'}
];
function characterProgress(){
 const today=dateKey();
 const tasks=(db.Tasks||[]).filter(t=>t.done&&t.completedAt&&dateKey(new Date(t.completedAt))===today).length;
 const allTasks=(db.Tasks||[]).filter(t=>t.done).length;
 const routines=Object.values(db.dayRoutines?.[today]||{}).reduce((n,phase)=>n+Object.values(phase||{}).filter(Boolean).length,0);
 const blooms=typeof gardenLifetime==='function'?gardenLifetime(gardenState()):0;
 const bible=Object.values(bibleState()?.read||{}).filter(Boolean).length;
 return {todayTasks:tasks,allTasks,tasks:allTasks,routines,blooms,bible};
}
function characterStyleState(){
 const raw=db.characterStyle&&typeof db.characterStyle==='object'&&!Array.isArray(db.characterStyle)?db.characterStyle:{};
 const outfitIds=new Set(characterOutfits.map(x=>x.id)),accessoryIds=new Set(characterAccessories.map(x=>x.id)),seasonIds=new Set(characterSeasons.map(x=>x.id));
 const legacyAccessory=accessoryIds.has(raw.accessory)?raw.accessory:'none';
 return {
  bubuOutfit:outfitIds.has(raw.bubuOutfit)?raw.bubuOutfit:'classic',
  duduOutfit:outfitIds.has(raw.duduOutfit)?raw.duduOutfit:'classic',
  bubuAccessory:accessoryIds.has(raw.bubuAccessory)?raw.bubuAccessory:legacyAccessory,
  duduAccessory:accessoryIds.has(raw.duduAccessory)?raw.duduAccessory:legacyAccessory,
  accessory:legacyAccessory,
  season:seasonIds.has(raw.season)?raw.season:'Auto'
 };
}
function resolvedCharacterSeason(){
 const style=characterStyleState();
 if(style.season!=='Auto')return style.season;
 const month=new Date().getMonth()+1,day=new Date().getDate();
 if(month===12)return 'Christmas';
 if(month===2&&day<=16)return 'Valentine';
 if(month>=3&&month<=5)return 'Spring';
 return 'Spring';
}
function applyCharacterCustomization(){
 const season=resolvedCharacterSeason();
 document.body.dataset.characterSeason=season.toLowerCase();
}
function characterDailyReaction(){
 const p=characterProgress();
 if(p.todayTasks>0)return {message:'You completed '+p.todayTasks+' task'+(p.todayTasks===1?'':'s')+' today! We’re so proud of you. ♡',animation:'goal_celebration.gif'};
 if(p.routines>0)return {message:'You showed up for yourself today. That little effort matters! ♡',animation:'goal_encouragement.gif'};
 if(p.bible>0)return {message:'We love that you made time for Scripture. Keep growing gently. ♡',animation:'holding_books.gif'};
 if(p.blooms>0)return {message:'Your little garden is growing, just like you. ♡',animation:'strawberry_picking.gif'};
 return {message:'We’re right here cheering you on, one little step at a time. ♡',animation:''};
}
function renderGarden(m){
 gardenSyncRewards();const g=gardenState();try{save()}catch{gardenMessage='Storage is full or unavailable. Export a backup before making changes.'}
 const mature=g.plots.filter(p=>p&&p.stage===3).length, planted=g.plots.filter(Boolean).length, seeds=gardenSeeds(g), lifetime=gardenLifetime(g), harvested=gardenHarvested(g);
 const root=$('content'),scene=el('section',null,'living-garden grove');scene.dataset.phase=m.toLowerCase();
 const top=el('div',null,'garden-top');const gear=btn('⚙',()=>{settingsFromGarden=true;go('Settings')},'day-wood garden-gear');gear.setAttribute('aria-label','Garden settings');top.append(btn('‹ Home',()=>go('Home'),'day-wood garden-home'),el('div','The AlphaLifaLounge','day-wood garden-brand'),gear);
 scene.append(top,el('h1','My Garden','day-wood garden-title'));
 const resources=el('div',null,'garden-resources day-paper');resources.append(el('span','🌱 '+seeds+' seeds'),el('span','🌸 '+mature+' blooming'),el('span','🧺 '+harvested+' collected'));scene.append(resources);
 const field=el('div',null,'garden-field');const char=el('img');char.className='garden-companions';char.alt='Bubu and Dudu '+({idle:'in their garden',water:'watering',plant:'planting',celebrate:'celebrating'}[gardenAnimation]);char.src=gardenAsset+gardenAnimation+(matchMedia('(prefers-reduced-motion: reduce)').matches?'-still.png':'.webp');char.onerror=()=>{char.onerror=null;char.src=gardenAsset+gardenAnimation+'-still.png'};field.append(char);
 const seasonBadge=el('div',null,'character-season-badge');const activeSeason=characterSeasons.find(x=>x.id===resolvedCharacterSeason());seasonBadge.textContent=(activeSeason?.emoji||'🌸')+' '+(activeSeason?.name||'Spring garden');field.append(seasonBadge);
 if(g.decor.includes('bench')){const img=el('img');img.src=gardenAsset+'bench.png';img.alt='Wooden garden bench';img.className='garden-decor garden-bench';field.append(img)}
 if(g.decor.includes('lantern')){const img=el('img');img.src=gardenAsset+'lantern.png';img.alt='Flowerpot and lantern';img.className='garden-decor garden-lantern';field.append(img)}
 const grid=el('div',null,'garden-plots');grid.setAttribute('role','group');grid.setAttribute('aria-label','Six garden plots');
 g.plots.forEach((p,i)=>{const b=btn('',()=>{gardenSelected=i;gardenMessage='';gardenPanel='';render()},'garden-plot');b.setAttribute('aria-pressed',String(i===gardenSelected));const label=p?(gardenFlowers[p.type]+' · '+['','Sprout','Growing','Blooming'][p.stage]):'Empty plot';b.setAttribute('aria-label','Plot '+(i+1)+': '+label);const image=el('img');image.alt='';image.src=gardenAsset+(p?(p.stage===1?'sprout':p.stage===2?'leafy':p.type):'empty')+'.png';b.append(image);if(!p)b.append(el('span','＋','grove-plus'));grid.append(b)});
 field.append(grid);scene.append(field);
 function play(kind,msg){gardenAnimation=kind;gardenMessage=msg;window.clearTimeout(gardenAnimTimer);render();gardenAnimTimer=setTimeout(()=>{gardenAnimation='idle';if(page==='My Garden'||page==='Garden')render()},2400)}
 function notice(msg){gardenMessage=msg;render()}
 function commit(action,kind,msg){const before=JSON.stringify(db);try{action();save()}catch{db=JSON.parse(before);notice('Could not save your garden changes. Previous garden data was kept.');return}if(kind)play(kind,msg);else notice(msg)}
 const waterButton=btn('💧 Water',()=>{const p=g.plots[gardenSelected];if(!p)return notice('Choose a planted plot first.');if(p.stage===3)return notice('This flower is already blooming!');if(p.lastWater===dateKey())return notice('Already watered today. Come back tomorrow.');commit(()=>{p.lastWater=dateKey();p.stage++;db.gardenWatered=(Number(db.gardenWatered)||0)+1},p.stage===2?'celebrate':'water',p.stage===2?'Your flower has bloomed! ♡':'A little water, a little growth!')},'grove-primary');
 function openPanel(name){
  gardenPanel=gardenPanel===name?'':name;gardenMessage='';render();
  if(gardenPanel)root.querySelector('.garden-panel')?.scrollIntoView({block:'nearest'})
 }
 const plantButton=btn('🌱 Plant',()=>openPanel('plant'),'grove-primary');
 const selected=g.plots[gardenSelected],details=el('section',null,'garden-bed-details day-paper');
 const info=el('div',null,'grove-info');
 const icon=el('img');icon.alt='';icon.src=gardenAsset+(selected?selected.type:'empty')+'.png';
 info.append(el('strong',selected?gardenFlowers[selected.type]:'Empty bed'),el('span','Plot '+(gardenSelected+1)+(selected?' · '+['','Sprout','Growing','Blooming'][selected.stage]:'')));
 details.append(icon,info);
 if(selected){
  const growth=el('progress');growth.max=3;growth.value=selected.stage;growth.setAttribute('aria-label','Plant growth stage');
  const watered=selected.lastWater===dateKey();
  info.append(growth,el('small',selected.stage===3?'Ready to collect':watered?'Next watering tomorrow':(3-selected.stage)+' more watering day'+(selected.stage===1?'s':'')));
  if(selected.stage<3){
   waterButton.disabled=watered;if(watered)waterButton.textContent='✓ Watered';
   details.append(waterButton)
  }
  const more=el('details',null,'grove-options');more.append(el('summary','Plant details'));
  if(selected.plantedAt)more.append(el('small','Planted '+plannerDateLabel(selected.plantedAt)));
  details.append(more);
  if(selected.stage===3){details.append(btn('🧺 Harvest',()=>{const p=g.plots[gardenSelected];if(!p||p.stage!==3)return;if(!confirm('Harvest this flower? It will join your collection and return one seed.'))return;commit(()=>{g.harvested[p.type]++;g.plots[gardenSelected]=null;gardenPanel=''},'celebrate','Flower collected! One seed returned.')},'grove-primary garden-harvest'))}
  else more.append(btn('Clear bed',()=>{if(!confirm('Remove this growing plant? The seed will not be returned.'))return;commit(()=>{g.plots[gardenSelected]=null;gardenPanel=''},null,'The bed is ready for a new seed.')},'garden-clear'));
 }else{info.append(el('small',seeds?'Plant for 1 seed':'Earn seeds in My Day'));plantButton.disabled=!seeds;details.append(plantButton)}
 scene.append(details);
 const status=el('p',gardenMessage||'Choose a bed to tend your garden.','garden-status');status.setAttribute('role','status');if(gardenMessage)scene.append(status);
 const toolbar=el('nav',null,'day-paper grove-nav');toolbar.setAttribute('aria-label','Garden tools');
 for(const [id,label,icon] of [['rewards','Seeds','🌱'],['decorate','Decor','🪴'],['collection','Collection','🧺'],['progress','Progress','🏆']]){
  const b=btn('',()=>openPanel(id),'grove-tool');b.setAttribute('aria-pressed',String(gardenPanel===id));b.setAttribute('aria-label',label);
  b.append(el('span',icon),el('strong',label));toolbar.append(b)
 }
 scene.append(toolbar);
 if(gardenPanel){
  const panel=el('section',null,'day-paper garden-panel');const close=btn('✕',()=>{gardenPanel='';render()},'garden-close');close.setAttribute('aria-label','Close garden panel');panel.append(close);
  if(gardenPanel==='plant'){
   panel.append(el('h2','Choose your seed'));const choices=el('div',null,'garden-seed-choices');
   for(const [id,name] of Object.entries(gardenFlowers)){const b=btn('',()=>{gardenSpecies=id;render()},'garden-choice');b.setAttribute('aria-pressed',String(gardenSpecies===id));const img=el('img');img.src=gardenAsset+id+'.png';img.alt='';b.append(img,el('span',name));choices.append(b)}panel.append(choices);
   const add=btn('Plant selected seed · 1 seed',()=>{if(g.plots[gardenSelected])return notice('Choose an empty plot.');if(seeds<1)return notice('Complete activities in My Day to earn seeds.');commit(()=>{g.plots[gardenSelected]={type:gardenSpecies,stage:1,lastWater:'',plantedAt:dateKey()};g.spent++;gardenPanel=''},'plant','A new seed is planted!')},'day-wood garden-confirm');add.disabled=seeds<1||Boolean(g.plots[gardenSelected]);panel.append(add);
  }else if(gardenPanel==='decorate'){
   panel.append(el('h2','Garden decorations'));
   for(const [id,name,required] of [['bench','Wooden bench',1],['lantern','Flowerpot and lantern',2]]){const row=el('div',null,'garden-decor-option');const img=el('img');img.src=gardenAsset+id+'.png';img.alt='';const b=btn(g.decor.includes(id)?'Remove':g.unlocked.includes(id)?'Place':'Unlock at '+required+' blooms',()=>{commit(()=>{g.decor=g.decor.includes(id)?g.decor.filter(x=>x!==id):[...g.decor,id]},null,'Garden decoration updated.')},'day-wood');b.disabled=!g.unlocked.includes(id)&&!g.decor.includes(id);row.append(img,el('span',name),b);panel.append(row)}
  }else if(gardenPanel==='rewards'){
   panel.append(el('h2','Seed inventory'),el('strong',seeds+' seeds available','garden-inventory-total'));
   const rows=[['Starter seeds',3],['Earned from My Day',g.earned],['Returned from harvests',harvested],['Used for planting',g.spent]];
   for(const [label,n] of rows){const row=el('div',null,'garden-inventory-row');row.append(el('span',label),el('strong',String(n)));panel.append(row)}
   panel.append(el('p','Complete tasks, habits, goals and daily routine steps to earn seeds. Each completion reward is granted once.'),btn('Go to My Day',()=>go('My Day'),'day-wood garden-confirm'));
  }else if(gardenPanel==='collection'){
   panel.append(el('h2','Garden Collection'));const choices=el('div',null,'garden-seed-choices');
   for(const [id,name] of Object.entries(gardenFlowers)){const div=el('div',null,'garden-choice');const img=el('img');img.src=gardenAsset+id+'.png';img.alt='';const live=g.plots.filter(p=>p&&p.type===id&&p.stage===3).length,n=live+g.harvested[id];div.append(img,el('strong',name),el('span',n?'Bloomed × '+n:'Not yet bloomed'),el('small',g.harvested[id]+' collected · '+live+' in garden'));choices.append(div)}panel.append(choices);
  }else if(gardenPanel==='progress'){
   const meter=el('progress');meter.max=2;meter.value=lifetime%2;meter.setAttribute('aria-label','Progress to next garden level');
   const links=el('div',null,'garden-extra-links');links.append(btn('Achievements',()=>go('Achievements')),btn('Reports',()=>go('Reports')));
   panel.append(el('h2','Garden progress'),el('p','Level '+(1+Math.floor(lifetime/2))+' · '+planted+' / 6 planted · '+lifetime+' lifetime blooms'),meter,el('p',(2-lifetime%2)+' more '+(lifetime%2?'bloom':'blooms')+' to next level'),links)
  }
  scene.append(panel)
 }
 root.replaceChildren(scene);
}
// V2.10.7 — journal organization, dated mood history and personal reflections.
// V2.11.5 — Bible and Spiritual Corner. Scripture is public-domain WEB.
const bibleBooks=[
['GEN','Genesis',50],['EXO','Exodus',40],['LEV','Leviticus',27],['NUM','Numbers',36],['DEU','Deuteronomy',34],['JOS','Joshua',24],['JDG','Judges',21],['RUT','Ruth',4],['1SA','1 Samuel',31],['2SA','2 Samuel',24],['1KI','1 Kings',22],['2KI','2 Kings',25],['1CH','1 Chronicles',29],['2CH','2 Chronicles',36],['EZR','Ezra',10],['NEH','Nehemiah',13],['EST','Esther',10],['JOB','Job',42],['PSA','Psalms',150],['PRO','Proverbs',31],['ECC','Ecclesiastes',12],['SNG','Song of Solomon',8],['ISA','Isaiah',66],['JER','Jeremiah',52],['LAM','Lamentations',5],['EZK','Ezekiel',48],['DAN','Daniel',12],['HOS','Hosea',14],['JOL','Joel',3],['AMO','Amos',9],['OBA','Obadiah',1],['JON','Jonah',4],['MIC','Micah',7],['NAM','Nahum',3],['HAB','Habakkuk',3],['ZEP','Zephaniah',3],['HAG','Haggai',2],['ZEC','Zechariah',14],['MAL','Malachi',4],
['MAT','Matthew',28],['MRK','Mark',16],['LUK','Luke',24],['JHN','John',21],['ACT','Acts',28],['ROM','Romans',16],['1CO','1 Corinthians',16],['2CO','2 Corinthians',13],['GAL','Galatians',6],['EPH','Ephesians',6],['PHP','Philippians',4],['COL','Colossians',4],['1TH','1 Thessalonians',5],['2TH','2 Thessalonians',3],['1TI','1 Timothy',6],['2TI','2 Timothy',4],['TIT','Titus',3],['PHM','Philemon',1],['HEB','Hebrews',13],['JAS','James',5],['1PE','1 Peter',5],['2PE','2 Peter',3],['1JN','1 John',5],['2JN','2 John',1],['3JN','3 John',1],['JUD','Jude',1],['REV','Revelation',22]];
const bibleBook=id=>bibleBooks.find(b=>b[0]===id);
const bibleTotal=bibleBooks.reduce((n,b)=>n+b[2],0);
const bibleValidChapter=(id,c)=>Number.isInteger(c)&&c>=1&&c<=(bibleBook(id)?.[2]||0);
const bibleChapterKey=(id,c)=>id+':'+c;
const bibleVerseKey=v=>bibleChapterKey(v.book,v.chapter)+':'+v.verse;
const bibleRef=v=>bibleBook(v.book)[1]+' '+v.chapter+':'+v.verse;
const bibleDaily=[
['PSA',23,1,'Yahweh is my shepherd; I shall lack nothing.'],
['JHN',3,16,'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.'],
['PSA',46,1,'God is our refuge and strength, a very present help in trouble.'],
['PHP',4,13,'I can do all things through Christ who strengthens me.'],
['PSA',119,105,'Your word is a lamp to my feet, and a light for my path.'],
['ROM',12,12,'rejoicing in hope, enduring in troubles, continuing steadfastly in prayer,'],
['PSA',56,3,'When I am afraid, I will put my trust in you.'],
['1JN',4,19,'We love him, because he first loved us.'],
['PSA',118,24,'This is the day that Yahweh has made. We will rejoice and be glad in it!'],
['1PE',5,7,'casting all your worries on him, because he cares for you.']
].map(([book,chapter,verse,text])=>({book,chapter,verse,text}));
function bibleToday(date=dateKey()){const n=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);return bibleDaily[((n%bibleDaily.length)+bibleDaily.length)%bibleDaily.length]||bibleDaily[0]}
const bibleRecord=v=>v&&typeof v==='object'&&!Array.isArray(v);
const bibleValidVerse=v=>bibleRecord(v)&&bibleValidChapter(v.book,v.chapter)&&Number.isInteger(v.verse)&&v.verse>0&&v.verse<=176&&typeof v.text==='string'&&v.text.trim().length>0&&v.text.length<=5000;
function bibleValidState(s){return bibleRecord(s)&&bibleValidChapter(s.book,s.chapter)&&(s.lastReadDate===undefined||validCalendarDate(s.lastReadDate))&&bibleRecord(s.read)&&bibleRecord(s.bookmarks)&&Object.entries(s.read).every(([k,v])=>{const [b,c]=k.split(':');return v===true&&bibleValidChapter(b,Number(c))&&k===bibleChapterKey(b,Number(c))})&&Object.entries(s.bookmarks).every(([k,v])=>bibleValidVerse(v)&&k===bibleVerseKey(v))}
function bibleState(){return bibleValidState(db.bibleReading)?db.bibleReading:{book:'JHN',chapter:1,read:{},bookmarks:{}}}
function bibleSave(s){const old=db.bibleReading;db.bibleReading=s;try{save();bibleMessage='';return true}catch{db.bibleReading=old;bibleMessage='Unable to save. Browser storage may be full.';return false}}
let bibleTab='Reader',bibleMessage='',bibleErrors=new Map(),biblePending=new Map(),bibleCache=new Map(),bibleHighlight=null;
const bibleCacheKey='alpha-bible-web-cache';
try{const stored=JSON.parse(localStorage.getItem(bibleCacheKey)||'[]');if(Array.isArray(stored))for(const pair of stored.slice(-40)){if(Array.isArray(pair)&&pair.length===2&&Array.isArray(pair[1])&&pair[1].length&&pair[1].every(v=>bibleValidVerse(v)&&bibleChapterKey(v.book,v.chapter)===pair[0]))bibleCache.set(pair[0],pair[1])}}catch{}
function bibleCachePut(key,verses){bibleCache.delete(key);bibleCache.set(key,verses);while(bibleCache.size>40||JSON.stringify([...bibleCache]).length>500000){if(bibleCache.size<=1)break;bibleCache.delete(bibleCache.keys().next().value)}try{localStorage.setItem(bibleCacheKey,JSON.stringify([...bibleCache]))}catch{}}
function bibleRefresh(key){const s=bibleState();if(page==='Bible'&&!journalEditor&&bibleTab==='Reader'&&key===bibleChapterKey(s.book,s.chapter))render()}
async function bibleFetch(book,chapter){
 if(!bibleValidChapter(book,chapter))return;
 const key=bibleChapterKey(book,chapter);if(bibleCache.has(key)){bibleRefresh(key);return}if(biblePending.has(key))return biblePending.get(key);
 bibleErrors.delete(key);
 const job=Promise.resolve().then(async()=>{let timeout;try{
  const ctrl=typeof AbortController==='function'?new AbortController():null;if(ctrl)timeout=setTimeout(()=>ctrl.abort(),15000);
  const response=await fetch('https://bible-api.com/data/web/'+book+'/'+chapter,{credentials:'omit',...(ctrl?{signal:ctrl.signal}:{})});
  if(!response.ok)throw Error('Scripture service unavailable');
  const data=await response.json();if(data.translation?.identifier!=='web'||!Array.isArray(data.verses))throw Error('Unexpected scripture response');
  const verses=data.verses.map(v=>({book:v.book_id,chapter:v.chapter,verse:v.verse,text:typeof v.text==='string'?v.text.trim().replace(/\s+/g,' '):''}));
  if(!verses.length||verses.length>176||verses.some(v=>!bibleValidVerse(v)||v.book!==book||v.chapter!==chapter)||new Set(verses.map(v=>v.verse)).size!==verses.length)throw Error('Unexpected scripture response');
  bibleCachePut(key,verses.sort((a,b)=>a.verse-b.verse));
 }catch{bibleErrors.set(key,'Could not load this chapter. Check your internet connection and try again. Saved verses and daily Scripture are still available.')}finally{if(timeout)clearTimeout(timeout);biblePending.delete(key);bibleRefresh(key)}});
 biblePending.set(key,job);bibleRefresh(key);return job
}
function bibleChoose(book,chapter,load=false,highlight=null){if(!bibleValidChapter(book,chapter))return;const s=bibleState();if(!bibleSave({...s,book,chapter})){render();return}bibleHighlight=highlight;bibleTab='Reader';render();if(load)return bibleFetch(book,chapter)}
function bibleAdjacent(delta){const s=bibleState(),i=bibleBooks.findIndex(b=>b[0]===s.book),b=bibleBooks[i];if(bibleValidChapter(s.book,s.chapter+delta))return bibleChoose(s.book,s.chapter+delta,true);const next=bibleBooks[i+delta];if(next)return bibleChoose(next[0],delta>0?1:next[2],true)}
function bibleToggleBookmark(v){const s=bibleState(),bookmarks={...s.bookmarks},k=bibleVerseKey(v);if(bookmarks[k])delete bookmarks[k];else bookmarks[k]=v;bibleSave({...s,bookmarks});render()}
function bibleMarkRead(){const s=bibleState(),key=bibleChapterKey(s.book,s.chapter);if(!bibleCache.has(key))return;const read={...s.read};if(read[key])delete read[key];else read[key]=true;bibleSave({...s,read,...(read[key]?{lastReadDate:dateKey()}:{})});render()}
function bibleReflect(v){journalStartEdit('Bible',-1,{title:bibleRef(v),category:'Faith'})}
function biblePrayer(){journalStartEdit('Bible',-1,{category:'Prayer'})}
function bibleBookmarkButton(v){const saved=!!bibleState().bookmarks[bibleVerseKey(v)],b=btn(saved?'♥ Saved':'♡ Save',()=>bibleToggleBookmark(v),'journal-small');b.setAttribute('aria-label',(saved?'Remove saved verse ':'Save verse ')+bibleRef(v));b.setAttribute('aria-pressed',String(saved));return b}
function biblePanel(art){
 const s=bibleState(),daily=bibleToday(),panel=el('section',null,'day-paper journal-panel bible-corner');
 const dailyCard=el('section',null,'day-paper journal-panel leaf-daily');
 const heading=el('div',null,'leaf-heading');
 heading.append(el('h2','Daily Scripture'),bibleBookmarkButton(daily));
 const words=el('div',null,'leaf-words');
 words.append(el('blockquote',daily.text),el('strong',bibleRef(daily)),el('small','WEB'));
 const hero=el('div',null,'leaf-hero');hero.append(art,words);
 const actions=el('div',null,'leaf-actions');
 actions.append(btn('📖 Read chapter',()=>bibleChoose(daily.book,daily.chapter,true,daily.verse),'journal-small'),btn('🪶 Reflect',()=>bibleReflect(daily),'journal-small'));
 dailyCard.append(heading,hero,actions);
 const tabs=el('div',null,'day-paper bible-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Spiritual Corner sections');
 for(const [name,icon] of [['Reader','📖'],['Saved Verses','🔖'],['Prayers','🙏']]){
  const b=btn('',()=>{readingFocus=false;bibleTab=name;bibleMessage='';render()},'journal-small');
  b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(bibleTab===name));
  b.append(el('span',icon),el('strong',name));tabs.append(b)
 }
 if(bibleMessage){const msg=el('p',bibleMessage,'journal-status');msg.setAttribute('role','status');panel.append(msg)}
 if(bibleTab==='Reader'){
  panel.append(el('h3','Bible reader'),el('p','World English Bible (English) · 66 books','journal-note'));
  const choose=el('div',null,'bible-selects'),book=el('select'),chapter=el('select');
  book.setAttribute('aria-label','Bible book');chapter.setAttribute('aria-label','Bible chapter');
  for(const [id,name] of bibleBooks){const o=el('option',name);o.value=id;book.append(o)}book.value=s.book;
  for(let i=1;i<=bibleBook(s.book)[2];i++){const o=el('option',String(i));o.value=String(i);chapter.append(o)}chapter.value=String(s.chapter);
  book.onchange=()=>bibleChoose(book.value,1);chapter.onchange=()=>bibleChoose(s.book,Number(chapter.value));
  const bl=el('label','Book'),cl=el('label','Chapter');bl.append(book);cl.append(chapter);choose.append(bl,cl);panel.append(choose);
  const key=bibleChapterKey(s.book,s.chapter),verses=bibleCache.get(key),busy=biblePending.has(key),nav=el('div',null,'bible-navigation');
  const prev=btn('‹ Previous',()=>bibleAdjacent(-1),'journal-small'),next=btn('Next ›',()=>bibleAdjacent(1),'journal-small');prev.disabled=busy||(s.book==='GEN'&&s.chapter===1);next.disabled=busy||(s.book==='REV'&&s.chapter===22);
  const load=btn(busy?'Loading…':verses?'Chapter loaded':'Open chapter',()=>bibleFetch(s.book,s.chapter),'journal-primary');load.disabled=busy||!!verses;nav.append(prev,load,next);panel.append(nav);
  const progress=el('div',null,'bible-progress');const count=Object.keys(s.read).length,bar=el('progress');bar.max=bibleTotal;bar.value=count;bar.setAttribute('aria-label','Bible reading progress');progress.append(el('strong','Reading progress · '+count+' / '+bibleTotal+' chapters'),bar);panel.append(progress);
  if(bibleErrors.has(key)){const msg=el('p',bibleErrors.get(key),'journal-status');msg.setAttribute('role','status');panel.append(msg)}
  if(verses){
   panel.append(btn(readingFocus?'‹ Exit reading mode':'⛶ Reading mode',()=>{readingFocus=!readingFocus;render();window.scrollTo(0,0)},'journal-small leaf-focus-toggle'));
   const reader=el('div',null,'bible-reading');reader.append(el('h3',bibleBook(s.book)[1]+' '+s.chapter));
   for(const v of verses){const row=el('article',null,'bible-verse'+(bibleHighlight===v.verse?' bible-highlight':''));const words=el('p');words.append(el('strong',String(v.verse)+' '),el('span',v.text));row.append(words,bibleBookmarkButton(v));reader.append(row)}
   panel.append(reader,btn(s.read[key]?'✓ Read · undo':'Mark chapter as read',bibleMarkRead,'journal-primary'));
  }else if(!busy&&!bibleErrors.has(key))panel.append(el('p','Choose a book and chapter, then open it to start reading.','journal-note'));
  panel.append(el('small','Internet needed for new chapters. Up to 40 recent chapters (within the cache limit) can be read offline. Scripture is supplied by bible-api.com.','journal-note'));
 }else if(bibleTab==='Saved Verses'){
  const verses=Object.values(s.bookmarks);panel.append(el('h3','Saved verses · '+verses.length));if(!verses.length)panel.append(el('p','Save a verse from your daily Scripture or Bible reader.','journal-note'));
  for(const v of verses){const row=el('article',null,'bible-saved');row.append(el('strong',bibleRef(v)),el('p',v.text));const a=el('div',null,'bible-actions');a.append(btn('Read chapter',()=>bibleChoose(v.book,v.chapter,true,v.verse),'journal-small'),btn('Reflect',()=>bibleReflect(v),'journal-small'),bibleBookmarkButton(v));row.append(a);panel.append(row)}
 }else{
  panel.append(el('h3','Prayer journal'),btn('+ New Prayer',biblePrayer,'journal-primary'));
  const rows=journalList('Bible').map((e,i)=>({e,i})).filter(({e})=>e.category==='Prayer'||e.prayer).sort((a,b)=>String(b.e.date||'').localeCompare(String(a.e.date||''))||b.i-a.i);
  if(!rows.length)panel.append(el('p','Keep your prayers and gratitude here.','journal-note'));
  for(const {e,i} of rows){const row=el('article',null,'bible-saved');row.append(el('strong',e.values[0]),el('small',journalDate(e.date)+' · '+(e.prayerAnswered?'Answered':'Ongoing'),'journal-note'));if(e.values[1])row.append(el('p',e.values[1]));if(e.prayer)row.append(el('p',e.prayer));const a=el('div',null,'bible-actions');a.append(btn(e.prayerAnswered?'Mark ongoing':'Mark answered',()=>{journalCommit('Bible',journalList('Bible').map((x,j)=>j===i?{...x,prayerAnswered:!x.prayerAnswered}:x));render()},'journal-small'),btn('Edit prayer',()=>journalStartEdit('Bible',i),'journal-small'));row.append(a);panel.append(row)}
 }
 const wrap=el('div',null,'leaf-spiritual');
 if(readingFocus&&panel.querySelector('.bible-reading'))wrap.append(panel);
 else{readingFocus=false;wrap.append(dailyCard,tabs,panel)}
 return wrap
}

const journalPages=['Journal','Notes','Mood','Memories','Bible'];
const journalArt={Journal:'journal',Notes:'notes',Mood:'mood',Memories:'memories',Bible:'bible'};
const journalMoodOptions=[['Happy','😊'],['Calm','😌'],['Okay','😐'],['Sad','😟'],['Upset','😢']];
const journalCategories={Journal:['Reflection','Gratitude','Milestone','Personal'],Notes:['Idea','Personal','Work','Study','Reminder'],Memories:['Family','Friends','Travel','Celebration','Everyday'],Bible:['Faith','Prayer','Gratitude','Hope','Study']};
const journalFields={Journal:['Title','Your reflection'],Notes:['Title','Your note'],Memories:['Memory title','Caption or description'],Bible:['Verse or passage','My reflection']};
let journalAll=false,reflectionList=false,readingFocus=false;
let journalPrivateOnly=false,privateFolderUnlocked=false;let journalEditor=null,journalMoodChoice='',journalMoodDraft=null,journalMessage='',journalSettingsReturn='',journalSavedOnly=false,journalCelebrating=false,journalTimer=null,journalMoodDate=null,journalFilterOpen=false,journalQuery='',journalCategoryFilter='All',journalSort='Newest',journalExpanded=null;
function journalList(p){if(!Array.isArray(db[p]))db[p]=[];return db[p]}
function journalCommit(p,next){const prev=db[p];db[p]=next;try{save();return true}catch(e){db[p]=prev;journalMessage='Storage is full or unavailable. Your changes were not saved.';return false}}
function journalDate(value){if(!value)return 'Date not recorded';const d=new Date(value+'T12:00:00');return Number.isNaN(d.getTime())?'Date not recorded':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
function journalMoodAt(date){return journalList('Mood').find(e=>e&&e.date===date)}
function journalPickMood(m){journalMoodChoice=m;journalMessage='';render()}
function journalMoodSelect(date){if(!validCalendarDate(date)||date>dateKey())return;journalMoodDate=date;journalMoodChoice='';journalMoodDraft=null;journalMessage='';render()}
function journalSaveMood(m,reflection,date=dateKey()){
 if(!validCalendarDate(date)||date>dateKey()){journalMessage='Choose today or an earlier date.';render();return}
 if(!journalMoodOptions.some(x=>x[0]===m)){journalMessage='Choose how you are feeling first.';render();return}
 const old=journalList('Mood'),previous=old.find(e=>e.date===date);
 const entry={...(previous||{}),values:[m,String(reflection||'').slice(0,4000)],date};
 const next=[...old.filter(e=>e.date!==date),entry];
 if(journalCommit('Mood',next)){journalMessage='Mood saved for '+(date===dateKey()?'today':journalDate(date))+'.';journalMoodChoice='';journalMoodDraft=null}
 render()
}
function journalChooseIconRow(selected,onSelect){
 const row=el('div',null,'journal-moods');row.setAttribute('role','group');row.setAttribute('aria-label','Select mood');
 for(const [name,icon] of journalMoodOptions){const b=btn('',()=>onSelect(name),'journal-mood');b.setAttribute('aria-pressed',String(selected===name));b.setAttribute('aria-label',name);b.append(el('span',icon,'journal-face'),el('span',name));row.append(b)}return row
}
function journalStartEdit(p,i=-1,initial={}){
 const e=i>=0?journalList(p)[i]:null;
 journalEditor={page:p,index:i,title:e?.values?.[0]||'',body:e?.values?.[1]||'',date:e?(e.date||''):dateKey(),category:journalCategories[p].includes(e?.category)?e.category:'',prayer:e?.prayer||'',photo:typeof e?.photo==='string'&&e.photo.startsWith('data:image/')?e.photo:'',private:e?.private===true||(p==='Memories'&&journalPrivateOnly),...initial};
 journalMessage='';render()
}
function journalCompressPhoto(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024){reject(Error('Choose a JPG, PNG or WebP image under 12 MB.'));return}
  const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read this photo.'));reader.onload=()=>{
   const img=new Image();img.onerror=()=>reject(Error('Could not decode this photo.'));img.onload=()=>{
    const ratio=Math.min(1,640/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);let url=c.toDataURL('image/jpeg',.76);if(url.length>450000)url=c.toDataURL('image/jpeg',.45);if(url.length>450000){reject(Error('Photo is too large after compression. Choose a smaller one.'));return}resolve(url)
   };img.src=String(reader.result)
  };reader.readAsDataURL(file)
 })
}
function journalEditorPanel(p){
 const e=journalEditor,labels=p==='Bible'&&e.category==='Prayer'&&e.index<0?['Prayer title','My prayer or reflection']:journalFields[p],panel=el('section',null,'day-paper journal-panel journal-editor');panel.append(el('h2',e.index<0?(p==='Bible'?(e.category==='Prayer'?'New Prayer':'New Reflection'):p==='Memories'?'Add Memory':p==='Notes'?'New Note':'New Entry'):'Edit '+(p==='Bible'?'Reflection':'Entry')));
 const form=el('form',null,'journal-form'),title=el('input'),body=el('textarea'),date=el('input');
 title.type='text';title.value=e.title;title.placeholder=labels[0];title.maxLength=120;title.required=true;title.setAttribute('aria-label',labels[0]);
 body.value=e.body;body.placeholder=labels[1];body.maxLength=16000;body.setAttribute('aria-label',labels[1]);body.rows=5;
 date.type='date';date.value=e.date;date.required=e.index<0;date.max=dateKey();date.setAttribute('aria-label','Entry date');title.oninput=()=>e.title=title.value;body.oninput=()=>e.body=body.value;date.onchange=()=>e.date=date.value;
 function field(label,input){const l=el('label',label);l.append(input);return l}form.append(field(labels[0],title),field('Date',date),field(labels[1],body));
 const category=el('select');category.setAttribute('aria-label','Entry category');for(const name of ['',...journalCategories[p]]){const o=el('option',name||'Uncategorized');o.value=name;category.append(o)}category.value=e.category;category.onchange=()=>e.category=category.value;form.append(field('Category (optional)',category));
 if(e.index>=0&&!e.date)form.append(el('small','This older entry has no recorded date. You can leave it undated.','journal-note'));
 let prayer=null;if(p==='Bible'){prayer=el('textarea');prayer.value=e.prayer;prayer.rows=3;prayer.maxLength=4000;prayer.placeholder='My prayer or action for today';prayer.setAttribute('aria-label','Prayer or action');prayer.oninput=()=>e.prayer=prayer.value;form.append(field('Prayer or action (optional)',prayer))}

 let uploading=false;const submit=el('button',p==='Bible'?(e.category==='Prayer'?'Save prayer':'Save reflection'):'Save entry','journal-primary');submit.type='submit';
 if(p==='Memories'){
  const privateToggle=el('input');privateToggle.type='checkbox';privateToggle.checked=e.private===true;privateToggle.onchange=()=>e.private=privateToggle.checked;
  const privateLabel=el('label',null,'home-pref memory-private-toggle');privateLabel.append(privateToggle,el('span','Keep this memory in my Private Memories folder'));
  form.append(privateLabel,el('p','Private memories are hidden from the regular gallery and yearly recap. Opening the private folder requires your app PIN.','hint'));
  const f=el('input');f.type='file';f.accept='image/jpeg,image/png,image/webp';f.setAttribute('aria-label','Choose memory photo');const holder=el('div',null,'journal-photo-preview');const photoStatus=el('p',null,'journal-note');photoStatus.setAttribute('role','status');
  function refresh(){holder.replaceChildren();if(e.photo){const im=el('img');im.src=e.photo;im.alt='Memory photo preview';holder.append(im,btn('Remove photo',()=>{e.photo='';refresh()},'journal-small'));holder.children[1].type='button'}}refresh();
  f.onchange=async()=>{if(!f.files?.[0])return;uploading=true;submit.disabled=true;f.disabled=true;photoStatus.textContent='Preparing photo…';try{e.photo=await journalCompressPhoto(f.files[0]);refresh();photoStatus.textContent='Photo ready.'}catch(err){photoStatus.textContent=err.message}finally{uploading=false;submit.disabled=false;f.disabled=false}};form.append(field('Photo (optional)',f),holder,photoStatus)
 }
 const cancel=btn('Cancel',()=>{journalEditor=null;journalMessage='';render()},'day-wood');cancel.type='button';const actions=el('div',null,'journal-editor-actions');actions.append(submit,cancel);form.append(actions);
 form.onsubmit=ev=>{ev.preventDefault();if(uploading)return;const t=title.value.trim(),v=body.value.trim();if(!t||(!date.value&&e.index<0)||(date.value&&(!validCalendarDate(date.value)||date.value>dateKey()))){journalMessage='Enter a title and a valid date (today or earlier).';render();return}if(p==='Memories'&&e.private&&!privacyHasPin()){journalMessage='Set up an app PIN in Settings before saving private memories.';render();return}
 const old=journalList(p),prior=e.index>=0?old[e.index]:null;const entry={...(prior||{}),values:[t.slice(0,120),v.slice(0,16000)],date:date.value,category:journalCategories[p].includes(category.value)?category.value:'',prayer:p==='Bible'?(prayer?.value||'').trim().slice(0,4000):undefined,photo:p==='Memories'?e.photo:undefined,private:p==='Memories'&&e.private===true};const next=[...old];if(e.index>=0)next[e.index]=entry;else next.push(entry);if(journalCommit(p,next)){if(p==='Bible'&&entry.category!=='Prayer')reflectionList=true;journalEditor=null;journalSavedOnly=false;journalQuery='';journalCategoryFilter='All';journalExpanded=null;journalMessage='Saved successfully ♡';journalCelebrating=true;window.clearTimeout(journalTimer);journalTimer=setTimeout(()=>{journalCelebrating=false;if(journalPages.includes(page)&&!journalEditor)render()},2000)}render()};panel.append(form);return panel
}
function journalEntries(p,heading){
 const panel=el('section',null,'day-paper journal-panel');const header=el('div',null,'journal-list-head');header.append(el('h2',p==='Journal'&&journalAll?'All entries':heading));const filter=btn(journalSavedOnly?'All':'♡ Saved',()=>{journalSavedOnly=!journalSavedOnly;render()},'journal-small');filter.setAttribute('aria-pressed',String(journalSavedOnly));const toggle=btn('Search',()=>{journalAll=true;journalFilterOpen=!journalFilterOpen;render()},'journal-small');toggle.setAttribute('aria-expanded',String(journalFilterOpen));const controls=el('div',null,'journal-filter-buttons');if(p==='Journal'){
  controls.append(toggle,btn(journalAll?'Recent':'View all ›',()=>{
   journalAll=!journalAll;journalExpanded=null;
   if(!journalAll){journalFilterOpen=false;journalSavedOnly=false;journalQuery='';journalCategoryFilter='All';journalSort='Newest'}
   render()
  },'journal-small leaf-all'));
  if(journalAll)controls.append(filter)
 }else controls.append(filter,toggle);
 header.append(controls);panel.append(header);
 const all=journalList(p),query=journalQuery.trim().toLowerCase(),rows=all.map((item,i)=>({item,i})).filter(({item})=>(p!=='Memories'||Boolean(item.private)===journalPrivateOnly)&&(!journalSavedOnly||item.bookmarked)&&(journalCategoryFilter==='All'||(item.category||'Uncategorized')===journalCategoryFilter)&&(!query||[...(item.values||[]),item.category,item.prayer].some(v=>String(v||'').toLowerCase().includes(query)))).sort((a,b)=>{if(!a.item.date&&b.item.date)return 1;if(a.item.date&&!b.item.date)return -1;const d=String(b.item.date||'').localeCompare(String(a.item.date||''));return journalSort==='Oldest'?-d||a.i-b.i:d||b.i-a.i});
 if(journalFilterOpen){const form=el('form',null,'journal-filters'),q=el('input'),category=el('select'),sort=el('select');q.type='search';q.placeholder='Find an entry';q.value=journalQuery;q.setAttribute('aria-label','Find an entry');category.setAttribute('aria-label','Filter category');sort.setAttribute('aria-label','Sort entries');for(const name of ['All',...journalCategories[p],'Uncategorized']){const o=el('option',name);o.value=name;category.append(o)}category.value=journalCategoryFilter;for(const name of ['Newest','Oldest']){const o=el('option',name+' first');o.value=name;sort.append(o)}sort.value=journalSort;function field(label,control){const l=el('label',label);l.append(control);return l}const apply=el('button','Apply','journal-small');apply.type='submit';const reset=btn('Reset',()=>{journalQuery='';journalCategoryFilter='All';journalSort='Newest';journalSavedOnly=false;render()},'journal-small');reset.type='button';const actions=el('div',null,'journal-filter-buttons');actions.append(apply,reset);form.append(field('Find',q),field('Category',category),field('Order',sort),actions);form.onsubmit=e=>{e.preventDefault();journalQuery=q.value.slice(0,150);journalCategoryFilter=category.value;journalSort=sort.value;render()};panel.append(form)}
 if(p!=='Journal'||journalAll)panel.append(el('p',rows.length+' of '+(p==='Memories'?all.filter(x=>Boolean(x.private)===journalPrivateOnly).length:all.length)+' entries','journal-note journal-count'));
 if(!rows.length)panel.append(el('p',all.length?'No matching entries.':'No entries yet.','journal-note'));
 for(const {item,i} of (p==='Journal'&&!journalAll?rows.slice(0,3):rows)){
  const row=el('article',null,'journal-entry');
  const lead=btn('',()=>{journalExpanded=journalExpanded===i?null:i;render()},'journal-entry-main leaf-entry');
  lead.setAttribute('aria-expanded',String(journalExpanded===i));const expanded=journalExpanded===i,hasPhoto=p==='Memories'&&typeof item.photo==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(item.photo);
  if(hasPhoto){const im=el('img');im.className='journal-thumb';im.src=item.photo;im.alt='Memory photo';lead.append(im)}
  else lead.append(el('span',p==='Notes'?'📝':p==='Memories'?'📷':p==='Bible'?'📖':({Gratitude:'🌸',Milestone:'🏅',Reflection:'🌄',Personal:'💌'})[item.category]||'📔','journal-entry-icon'));
  const words=el('span');words.append(el('strong',item.values?.[0]||'Untitled'),el('small',journalDate(item.date)+(item.category?' · '+item.category:'')));
  if(p==='Memories'&&item.private)words.append(el('small','🔒 Private memory','journal-private-badge'));
  lead.append(words,el('span',expanded?'⌄':'›','leaf-arrow'));row.append(lead);
  if(!expanded){panel.append(row);continue}
  const body=String(item.values?.[1]||'');if(body)row.append(el('p',body,'journal-entry-text'));
  if(expanded&&hasPhoto){const im=el('img');im.className='journal-full-photo';im.src=item.photo;im.alt=item.values?.[0]?'Photo for '+item.values[0]:'Memory photo';row.append(im)}
  if(expanded&&p==='Bible'&&item.prayer){const prayer=el('div',null,'journal-prayer');prayer.append(el('strong','Prayer or action'),el('p',item.prayer,'journal-entry-text'));row.append(prayer)}
  const actions=el('div',null,'journal-row-actions');
  const pin=btn(item.bookmarked?'♥':'♡',()=>{const n=journalList(p).map((x,j)=>j===i?{...x,bookmarked:!x.bookmarked}:x);journalCommit(p,n);render()},'journal-small');pin.setAttribute('aria-label',item.bookmarked?'Remove bookmark':'Bookmark entry');pin.setAttribute('aria-pressed',String(Boolean(item.bookmarked)));actions.append(pin,btn('Edit',()=>journalStartEdit(p,i),'journal-small'),btn('Delete',()=>{if(confirm('Delete this entry?')){journalCommit(p,journalList(p).filter((_,j)=>j!==i));journalExpanded=null;render()}},'journal-small'));row.append(actions);panel.append(row)
 }return panel
}

// V3.0.8 — Memories scrapbook and annual life recap, derived only from saved records.
let memoriesRecapYear=String(new Date().getFullYear());
function memoryRecapData(year){
 const yearText=String(year);
 const memories=journalList('Memories').map((item,index)=>({item,index})).filter(x=>!x.item.private&&validCalendarDate(x.item.date)&&x.item.date.startsWith(yearText));
 let calendarOccurrenceCount=0;
 const calendar=(Array.isArray(db.Calendar)?db.Calendar:[]).flatMap((item,index)=>{
  const start=item.values?.[1];if(!validCalendarDate(start))return [];
  const matches=[];
  const rule=calendarRepeatRule(item);
  if(rule==='Once'){if(start.startsWith(yearText))matches.push({item,index,date:start})}
  else{
   const from=new Date(Math.max(Date.parse(start+'T12:00:00'),Date.parse(yearText+'-01-01T12:00:00')));
   const to=new Date(yearText+'-12-31T12:00:00');
   for(let d=new Date(from);d<=to&&calendarOccurrenceCount<1500;d.setDate(d.getDate()+1)){
    const key=dateKey(d);if(calendarEventOccurs(item,key)){matches.push({item,index,date:key});calendarOccurrenceCount++}
    if(matches.length>500)break;
   }
  }
  return matches;
 });
 const tasks=(Array.isArray(db.Tasks)?db.Tasks:[]).flatMap((item,index)=>{
  if(!item.done||!item.completedAt)return [];
  const date=dateKey(new Date(item.completedAt));return date.startsWith(yearText)?[{item,index,date}]:[];
 });
 const moods=journalList('Mood').map((item,index)=>({item,index,date:item.date})).filter(x=>validCalendarDate(x.date)&&x.date.startsWith(yearText));
 const routines=Object.entries(db.dayRoutines||{}).filter(([date,phases])=>date.startsWith(yearText)&&Object.values(phases||{}).some(steps=>Object.values(steps||{}).some(Boolean)));
 const photoMemories=memories.filter(x=>typeof x.item.photo==='string'&&x.item.photo.startsWith('data:image/'));
 const timeline=[
  ...memories.map(x=>({date:x.item.date,type:'Memory',title:x.item.values?.[0]||'Untitled memory',detail:x.item.values?.[1]||'',index:x.index,photo:x.item.photo||''})),
  ...calendar.map(x=>({date:x.date,type:x.item.eventType||'Event',title:x.item.values?.[0]||'Calendar event',detail:x.item.notes||'',index:x.index})),
  ...tasks.map(x=>({date:x.date,type:'Achievement',title:x.item.values?.[0]||'Completed task',detail:'Task completed',index:x.index})),
  ...moods.map(x=>({date:x.date,type:'Mood',title:x.item.values?.[0]||'Mood check-in',detail:x.item.values?.[1]||'',index:x.index}))
 ].sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title));
 return {memories,calendar,tasks,moods,routines,photoMemories,timeline};
}
function renderMemoriesLifeRecap(){
 const year=Number(memoriesRecapYear),data=memoryRecapData(year),today=dateKey();
 const root=el('div',null,'memories-life-recap');
 const recap=el('section',null,'day-paper memories-recap-card');
 const heading=el('div',null,'memories-recap-heading');
 heading.append(el('div','A little look back ♡','memories-eyebrow'),el('h2',year+' Life Recap'));
 const yearSelect=el('select');yearSelect.setAttribute('aria-label','Choose recap year');
 const years=new Set([String(new Date().getFullYear())]);
 for(const k of [...data.memories.map(x=>x.item.date),...data.calendar.map(x=>x.date),...data.tasks.map(x=>x.date),...data.moods.map(x=>x.date)])if(validCalendarDate(k))years.add(k.slice(0,4));
 const available=[...years].sort((a,b)=>b.localeCompare(a));
 if(!available.includes(memoriesRecapYear))available.push(memoriesRecapYear);
 for(const y of available.sort((a,b)=>b.localeCompare(a))){const o=el('option',y);o.value=y;yearSelect.append(o)}
 yearSelect.value=memoriesRecapYear;yearSelect.onchange=()=>{memoriesRecapYear=yearSelect.value;render()};
 heading.append(yearSelect);recap.append(heading);
 const stats=el('div',null,'memories-recap-stats');
 const stat=(icon,label,value)=>{const box=el('div',null,'memories-recap-stat');box.append(el('span',icon),el('small',label),el('strong',String(value)));stats.append(box)};
 stat('📷','Memories',data.memories.length);
 stat('🖼️','Photos',data.photoMemories.length);
 stat('🎉','Tasks completed',data.tasks.length);
 stat('📅','Events',data.calendar.length);
 stat('💗','Mood check-ins',data.moods.length);
 stat('🌱','Active routine days',data.routines.length);
 recap.append(stats);
 recap.append(el('p','This recap is built from entries you saved in '+year+'. Missing dates are left out rather than guessed.','hint'));
 const exportButton=btn('Download '+year+' life recap (CSV)',()=>{
  const rows=[['AlphaLifaLounge · '+year+' Life Recap'],['Memories',data.memories.length],['Photos',data.photoMemories.length],['Tasks completed',data.tasks.length],['Calendar events',data.calendar.length],['Mood check-ins',data.moods.length],['Active routine days',data.routines.length],[],['Date','Type','Title','Details']];
  for(const x of data.timeline)rows.push([x.date,x.type,x.title,x.detail]);
  const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='AlphaLifaLounge-'+year+'-Life-Recap.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 },'journal-small');
 recap.append(exportButton);root.append(recap);
 const monthCard=el('section',null,'day-paper memories-month-card');
 monthCard.append(el('h2','A year at a glance'),el('p','How your saved moments were spread across the months.','hint'));
 const monthGrid=el('div',null,'memories-month-grid');
 for(let month=1;month<=12;month++){
  const prefix=year+'-'+String(month).padStart(2,'0');
  const count=data.timeline.filter(x=>x.date.startsWith(prefix)).length;
  const cell=el('div',null,'memories-month-cell');
  const meter=el('div',null,'memories-month-meter'),fill=el('span');fill.style.height=(count?Math.max(6,Math.min(100,count/Math.max(1,...Array.from({length:12},(_,i)=>data.timeline.filter(x=>x.date.startsWith(year+'-'+String(i+1).padStart(2,'0'))).length))*100)):3)+'%';meter.append(fill);
  cell.append(meter,el('small',new Date(Number(year),month-1,1).toLocaleDateString(undefined,{month:'short'})),el('strong',String(count)));
  monthGrid.append(cell);
 }
 monthCard.append(monthGrid);root.append(monthCard);
 const todayMemory=journalList('Memories').map((item,index)=>({item,index})).filter(x=>!x.item.private&&validCalendarDate(x.item.date)&&x.item.date.slice(5)===today.slice(5)&&Number(x.item.date.slice(0,4))<Number(today.slice(0,4))).sort((a,b)=>b.item.date.localeCompare(a.item.date))[0];
 if(todayMemory){
  const throwback=el('section',null,'day-paper memories-throwback');
  throwback.append(el('h2','On this day ♡'),el('p','A memory you saved on '+journalDate(todayMemory.item.date)+'.','hint'),el('strong',todayMemory.item.values?.[0]||'A little memory'));
  if(todayMemory.item.photo){const img=el('img');img.src=todayMemory.item.photo;img.alt='A memory from this day in a previous year';throwback.append(img)}
  throwback.append(btn('Open memory',()=>journalStartEdit('Memories',todayMemory.index),'journal-small'));root.append(throwback);
 }
 const photos=el('section',null,'day-paper memories-photo-card');
 const photoHead=el('div',null,'journal-list-head');photoHead.append(el('h2','Photo memories'),el('small',data.photoMemories.length+' photos'));photos.append(photoHead);
 if(!data.photoMemories.length)photos.append(el('p','Your saved memory photos will appear here. Add a photo to a memory to start your scrapbook.','journal-note'));
 else{
  const gallery=el('div',null,'memories-photo-grid');
  for(const x of data.photoMemories.slice(0,60)){
   const b=btn('',()=>journalStartEdit('Memories',x.index),'memories-photo-tile');
   const img=el('img');img.src=x.item.photo;img.alt=x.item.values?.[0]||'Saved memory photo';
   b.append(img,el('span',x.item.values?.[0]||'Memory'));
   gallery.append(b);
  }
  photos.append(gallery);if(data.photoMemories.length>60)photos.append(el('p','Showing the 60 most recent photos in this year.','hint'));
 }
 root.append(photos);
 const timeline=el('section',null,'day-paper memories-timeline-card');
 timeline.append(el('h2','Your year in moments'),el('p','Memories, events, completed tasks and mood check-ins with recorded dates.','hint'));
 if(!data.timeline.length)timeline.append(el('p','No dated moments recorded for '+year+' yet. Add a memory or event to begin your timeline.','journal-note'));
 else{
  const list=el('div',null,'memories-timeline');
  for(const item of data.timeline.slice(0,40)){
   const row=el('article',null,'memories-timeline-item');
   const marker=el('span',item.type==='Memory'?'♡':item.type==='Achievement'?'★':item.type==='Mood'?'●':'✿','memories-timeline-marker');
   const copy=el('div',null,'memories-timeline-copy');
   copy.append(el('small',journalDate(item.date)+' · '+item.type),el('strong',item.title));
   if(item.detail)copy.append(el('p',item.detail));
   if(item.photo){const img=el('img');img.src=item.photo;img.alt='';copy.append(img)}
   if(item.type==='Memory')copy.append(btn('Edit memory',()=>journalStartEdit('Memories',item.index),'journal-small'));
   row.append(marker,copy);list.append(row);
  }
  timeline.append(list);
  if(data.timeline.length>40)timeline.append(el('p','Showing the 40 most recent moments. Export the CSV for the full dated timeline.','hint'));
 }
 root.append(timeline);
 return root;
}

function renderJournal(m){
 const p=page,scene=el('section',null,'journal-scene leaf');scene.dataset.phase=m.toLowerCase();
 const top=el('div',null,'journal-top'),gear=btn('⚙',()=>{journalSettingsReturn=p;settingsFromGarden=false;settingsFromDay=false;go('Settings')},'day-wood journal-gear');gear.setAttribute('aria-label','Journal settings');const journalActions=el('div',null,'journal-header-actions');if(p!=='Journal')journalActions.append(btn('Home',()=>go('Home'),'day-wood journal-home'));journalActions.append(gear);top.append(btn(p==='Journal'?'‹ Home':'‹ Back',()=>go(p==='Journal'?'Home':'Journal'),'day-wood journal-back'),el('div','The AlphaLifaLounge','day-wood journal-brand'),journalActions);scene.append(top,el('h1',p==='Journal'||p==='Bible'?'My Journal':p,'day-wood journal-title'));
 const art=el('div',null,'journal-art');const im=el('img');im.alt='Bubu and Dudu '+({Journal:'writing and reading',Notes:'writing notes',Mood:'comforting each other',Memories:'looking through memories',Bible:'reading the Bible'}[p]);const name=journalArt[p],still=matchMedia('(prefers-reduced-motion: reduce)').matches;im.src='assets/my-journal/'+name+(still?'-still.png':'.webp');im.onerror=()=>{im.onerror=null;im.src='assets/my-journal/'+name+'-still.png'};art.append(im);if(journalCelebrating)art.append(el('span','♡','journal-celebrate'));if(p==='Journal'||p==='Bible'){
  const tabs=el('nav',null,'day-paper leaf-tabs');tabs.setAttribute('aria-label','Journal sections');
  for(const [key,title,icon] of [['Journal','Journal','📒'],['Bible','Spiritual Corner','📖']]){
   const b=btn('',()=>{if(page!==key)go(key)},'leaf-tab');
   b.setAttribute('aria-pressed',String(p===key));b.setAttribute('aria-label',title);
   b.append(el('span',icon),el('strong',title));tabs.append(b)
  }
  scene.append(tabs)
 }else scene.append(art);
 if(journalMessage){const status=el('p',journalMessage,'journal-status');status.setAttribute('role','status');scene.append(status)}
 if(journalEditor?.page===p){
  const dialog=el('dialog',null,'bloom-dialog leaf-modal'),editor=journalEditorPanel(p);
  const status=scene.querySelector('.journal-status');if(status)editor.prepend(status);
  const focus=btn('⛶ Writing mode',()=>{const full=dialog.dataset.focus!=='yes';dialog.dataset.focus=full?'yes':'no';focus.textContent=full?'Exit writing mode':'⛶ Writing mode';editor.querySelector('textarea')?.focus()},'journal-small leaf-write-mode');
  editor.prepend(focus);
  dialog.oncancel=event=>{event.preventDefault();journalEditor=null;journalMessage='';render()};
  dialog.append(editor);scene.append(dialog);$('content').replaceChildren(scene);
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  return
 }
 if(p==='Bible'){
  scene.append(biblePanel(art));
  if(readingFocus){scene.classList.add('leaf-reading');$('content').replaceChildren(scene);return}
 }else if(p==='Journal'){
  const mood=el('section',null,'day-paper journal-panel'),today=journalMoodAt(dateKey());
  const hero=el('div',null,'leaf-hero'),words=el('div',null,'leaf-words');
  words.append(el('h2','How are you feeling?'),el('strong',new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})));
  hero.append(art,words);
  mood.append(hero,journalChooseIconRow(today?.values?.[0],v=>journalSaveMood(v,today?.values?.[1]||'')));
  scene.append(mood,btn('🪶 Write an entry',()=>journalStartEdit(p),'journal-primary leaf-write'));
 }else if(p==='Mood'){
  const key=journalMoodDate||dateKey(),todayKey=dateKey(),selected=journalMoodAt(key);
  const panel=el('section',null,'day-paper journal-panel');panel.append(el('h2','How are you feeling?'));const date=el('input');date.type='date';date.max=todayKey;date.value=key;date.setAttribute('aria-label','Mood date');date.onchange=()=>journalMoodSelect(date.value);const chooser=el('div',null,'journal-mood-date');chooser.append(date,btn('Today',()=>journalMoodSelect(todayKey),'journal-small'));panel.append(chooser,journalChooseIconRow(journalMoodChoice||selected?.values?.[0],journalPickMood));
  const note=el('textarea');note.placeholder='Optional reflection…';note.setAttribute('aria-label','Mood reflection');note.maxLength=4000;note.value=journalMoodDraft??selected?.values?.[1]??'';note.oninput=()=>journalMoodDraft=note.value;panel.append(note,btn('Save Mood',()=>journalSaveMood(journalMoodChoice||selected?.values?.[0],note.value,key),'journal-primary'),el('p','Mood entries are also shown in Wellness.','journal-note'));scene.append(panel);
  const history=el('section',null,'day-paper journal-panel');history.append(el('h2','7-Day Mood History'));const grid=el('div',null,'journal-history');for(let i=6;i>=0;i--){const d=new Date(key+'T12:00:00');d.setDate(d.getDate()-i);const k=dateKey(d),day=journalMoodAt(k),x=btn('',()=>journalMoodSelect(k),'journal-history-day journal-history-button');x.append(el('span',journalMoodOptions.find(v=>v[0]===day?.values?.[0])?.[1]||'○'),el('small',d.toLocaleDateString(undefined,{weekday:'short'})),el('small',String(d.getDate())));x.setAttribute('aria-label',k+': '+(day?.values?.[0]||'Not recorded'));x.setAttribute('aria-pressed',String(k===key));grid.append(x)}history.append(grid);scene.append(history);
  const archive=el('section',null,'day-paper journal-panel');archive.append(el('h2','Mood Log'));const rows=journalList('Mood').map((e,i)=>({e,i})).sort((a,b)=>String(b.e.date||'').localeCompare(String(a.e.date||''))||b.i-a.i);if(!rows.length)archive.append(el('p','No moods recorded yet.','journal-note'));for(const {e,i} of rows){const row=el('div',null,'journal-log-row'),text=el('div');text.append(el('strong',(e.values?.[0]||'Mood')+' · '+journalDate(e.date)),el('p',e.values?.[1]||''));const actions=el('div',null,'journal-log-actions');if(validCalendarDate(e.date)&&e.date<=todayKey)actions.append(btn('Edit',()=>journalMoodSelect(e.date),'journal-small'));actions.append(btn('Delete',()=>{if(confirm('Delete this mood record from My Journal and Wellness? Other wellness details will be kept.')){if(journalCommit('Mood',journalList('Mood').filter((_,j)=>j!==i))){journalMoodChoice='';journalMoodDraft=null;journalMessage='Mood removed. Other wellness details are unchanged.'}render()}},'journal-small'));row.append(text,actions);archive.append(row)}scene.append(archive);
 }else if(!journalEditor){
  const panel=el('section',null,'day-paper journal-panel');
  panel.append(btn(p==='Notes'?'+ New Note':p==='Memories'?'+ Add Memory':'+ New Reflection',()=>journalStartEdit(p),'journal-primary'));
  if(p==='Memories'){
   const privateCount=journalList('Memories').filter(x=>x.private===true).length;
   const privateButton=btn((journalPrivateOnly?'‹ Back to all memories':'🔒 Private Memories')+' · '+privateCount,async()=>{
    if(journalPrivateOnly){journalPrivateOnly=false;privateFolderUnlocked=false;journalMessage='';render();return}
    if(!privacyHasPin()){journalMessage='Set up an app PIN in Settings before using Private Memories.';render();return}
    const pin=prompt('Enter your 6-digit app PIN to open Private Memories.');
    if(pin===null)return;
    if(await verifyPrivacyPin(pin)){journalPrivateOnly=true;privateFolderUnlocked=true;journalMessage='Private Memories unlocked for this visit.'}
    else journalMessage='Incorrect PIN. Private Memories stayed locked.';
    render();
   },'journal-small');
   panel.append(privateButton,el('p','Private memories are excluded from the public photo gallery, yearly recap and normal memory list.','journal-note'));
  }
  scene.append(panel)
 }

 if(p==='Memories')scene.append(renderMemoriesLifeRecap());
 if(p==='Journal'){
  const nav=el('div',null,'leaf-shortcuts');
  for(const [key,icon,label] of [['Notes','📝','Notes'],['Mood','💗','Mood log'],['Memories','🖼️','Memories']]){
   const b=btn('',()=>go(key),'day-paper');b.setAttribute('aria-label',label);
   b.append(el('span',icon),el('strong',label));nav.append(b)
  }
  scene.append(nav)
 }
 if(p==='Bible'){
  const fold=btn('📔 Saved reflections '+(reflectionList?'⌄':'›'),()=>{reflectionList=!reflectionList;render()},'day-paper leaf-fold');
  fold.setAttribute('aria-expanded',String(reflectionList));scene.append(fold);
  if(reflectionList)scene.append(btn('＋ New reflection',()=>journalStartEdit('Bible'),'journal-primary'),journalEntries(p,'Reflections'))
 }else if(p!=='Mood')scene.append(journalEntries(p,p==='Journal'?'Recent entries':p==='Notes'?'My Notes':journalPrivateOnly?'Private Memories':'My Memories'));
 $('content').replaceChildren(scene)
}


// V2.11.8 — personal appearance and dashboard preferences.
const gardenThemes=['Spring','Lavender','Sunset','Mint'];
const textSizes=['Comfortable','Large','Compact'];
const dashboardWidgetDefaults={routine:true,goals:true,progress:true,agenda:true,picnic:true};
function dashboardWidgetState(){
  const raw=db.dashboardWidgets&&typeof db.dashboardWidgets==='object'&&!Array.isArray(db.dashboardWidgets)?db.dashboardWidgets:{};
  return Object.fromEntries(Object.entries(dashboardWidgetDefaults).map(([k,v])=>[k,typeof raw[k]==='boolean'?raw[k]:v]));
}
function applyPersonalization(){
  const theme=gardenThemes.includes(db.gardenTheme)?db.gardenTheme:'Spring';
  const size=textSizes.includes(db.textSize)?db.textSize:'Comfortable';
  document.body.dataset.gardenTheme=theme.toLowerCase();
  document.body.dataset.textSize=size.toLowerCase();
  document.body.classList.toggle('reduce-interface-motion',db.reduceMotion===true);
}

// V2.11.7 — Smart Reports & Personal Insights. All metrics are derived from existing local records.
let insightsRange='Week';
function renderInsightsReports(){
  const today=dateKey();
  const range=insightsRange;
  const startDate=()=>{
    const d=new Date();
    if(range==='Week'){d.setDate(d.getDate()-((d.getDay()+6)%7));return dateKey(d)}
    if(range==='Month')return dateKey(new Date(d.getFullYear(),d.getMonth(),1));
    if(range==='Year')return dateKey(new Date(d.getFullYear(),0,1));
    return '0000-01-01';
  };
  const start=startDate();
  const inRange=k=>validCalendarDate(k)&&k>=start&&k<=today;
  const count=(n)=>Math.max(0,Number.isFinite(Number(n))?Number(n):0);
  const allTasks=Array.isArray(db.Tasks)?db.Tasks:[];
  const completedTasks=allTasks.filter(t=>t.done&&(!t.completedAt?range==='All time':inRange(dateKey(new Date(t.completedAt)))));
  const habitRows=Array.isArray(db.Habits)?db.Habits:[];
  let habitDone=0,habitPossible=0;
  const days=[];
  const cursor=new Date(start==='0000-01-01'?today+'T12:00:00':start+'T12:00:00');
  const dayLimit=range==='All time'?Math.min(365,Math.max(1,Math.round((new Date(today+'T12:00:00')-cursor)/86400000)+1)):370;
  for(let i=0;i<dayLimit;i++){
    const d=new Date(cursor);d.setDate(d.getDate()+i);const key=dateKey(d);
    if(key>today)break;
    days.push(key);
  }
  for(const h of habitRows.filter(h=>!h.archived)){
    for(const key of days){if(habitScheduled(h,key)){habitPossible++;if(habitChecked(h,key))habitDone++}}
  }
  const goalRows=Array.isArray(db.Goals)?db.Goals:[];
  const achievedGoals=goalRows.filter(g=>g.done&&(!g.achievedAt?range==='All time':inRange(dateKey(new Date(g.achievedAt)))));
  const plannerRows=Array.isArray(db.Planner)?db.Planner:[];
  const completedPlans=plannerRows.filter(p=>p.done&&(!p.completedAt?range==='All time':inRange(dateKey(new Date(p.completedAt)))));
  let routineDone=0,dailyGoalDone=0;
  for(const [day,phases] of Object.entries(db.dayRoutines||{}))if(inRange(day))for(const steps of Object.values(phases||{}))for(const v of Object.values(steps||{}))if(v===true)routineDone++;
  for(const [day,steps] of Object.entries(db.dayGoals||{}))if(inRange(day))for(const v of Object.values(steps||{}))if(v===true)dailyGoalDone++;
  const focusRows=focusHistory().filter(h=>inRange(h.date));
  const focusMinutes=focusRows.reduce((n,h)=>n+count(h.minutes),0);
  const financeRows=financeRecords().filter(r=>{const k=financeDate(r);return range==='All time'?!k||inRange(k):inRange(k)});
  const finance=financeTotals(financeRows);
  const savingsEvents=savingsRecords().flatMap(g=>savingsHistory(g)).filter(e=>range==='All time'?!e.date||inRange(e.date):inRange(e.date));
  const deposits=savingsEvents.filter(e=>e.kind==='Deposit').reduce((n,e)=>n+count(e.cents),0);
  const withdrawals=savingsEvents.filter(e=>e.kind==='Withdrawal').reduce((n,e)=>n+count(e.cents),0);
  const debtEvents=debtRecords().flatMap(g=>debtHistory(g)).filter(e=>range==='All time'?!e.date||inRange(e.date):inRange(e.date));
  const repayments=debtEvents.filter(e=>e.kind==='Payment').reduce((n,e)=>n+count(e.cents),0);
  const moodRows=(Array.isArray(db.Mood)?db.Mood:[]).filter(e=>inRange(e.date));
  const wellnessDays=Object.keys(db.wellnessDays||{}).filter(inRange).length;
  const bibleRead=Object.keys(bibleState().read||{}).filter(k=>bibleState().read[k]===true).length;
  if(range==='All time'){
    habitDone=habitRows.reduce((n,h)=>n+Object.values(h.history||{}).filter(v=>v===true).length,0);
  }
  gardenSyncRewards();
  const garden=gardenState(),blooms=gardenLifetime(garden),harvested=gardenHarvested(garden),seeds=gardenSeeds(garden);
  try{save()}catch{}
  const money=v=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:2}).format((Number(v)||0)/100);
  const pct=(a,b)=>b?Math.round(a/b*100):0;
  const root=el('section',null,'insights-report');
  const intro=el('section',null,'day-paper insights-intro');
  intro.append(el('h2','Your little life, in bloom ♡'),el('p','A gentle look at the progress you have recorded across AlphaLifaLounge. These insights use only your saved entries on this device.','hint'));
  const rangeRow=el('div',null,'insights-range');
  for(const label of ['Week','Month','Year','All time']){
    const b=btn(label,()=>{insightsRange=label;render()},'insights-range-btn'+(range===label?' active':''));
    b.setAttribute('aria-pressed',String(range===label));rangeRow.append(b);
  }
  intro.append(rangeRow);root.append(intro);
  const summary=el('div',null,'insights-summary-grid');
  const metric=(label,value,sub,icon)=>{
    const box=el('article',null,'day-paper insights-metric');
    box.append(el('span',icon,'insights-metric-icon'),el('span',label,'insights-metric-label'),el('strong',String(value),'insights-metric-value'),el('small',sub,'insights-metric-sub'));
    summary.append(box);
  };
  metric('Tasks completed',completedTasks.length,'of '+allTasks.length+' saved tasks','✓');
  metric('Habit check-offs',habitDone,range==='All time'?'recorded check-offs':'of '+habitPossible+' scheduled days','🌱');
  metric('Focus time',Math.round(focusMinutes)+' min',focusRows.length+' completed sessions','⏳');
  metric('Goals achieved',achievedGoals.length,'of '+goalRows.length+' saved goals','🏆');
  root.append(summary);
  const activity=el('section',null,'day-paper insights-section');
  activity.append(el('h2','Your activity'),el('p','Daily task completions and focused minutes over the last seven days.','hint'));
  const chart=el('div',null,'insights-week-chart');
  const last7=Array.from({length:7},(_,i)=>{const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-(6-i));return dateKey(d)});
  const bars=last7.map(k=>{
    const tasks=allTasks.filter(t=>t.done&&t.completedAt&&dateKey(new Date(t.completedAt))===k).length;
    const mins=focusHistory().filter(h=>h.date===k).reduce((n,h)=>n+count(h.minutes),0);
    return {key:k,tasks,mins};
  });
  const max=Math.max(1,...bars.map(x=>x.tasks),...bars.map(x=>Math.ceil(x.mins/25)));
  for(const v of bars){
    const col=el('div',null,'insights-day-column');
    const stack=el('div',null,'insights-bars');
    const taskBar=el('div',null,'insights-bar tasks-bar');taskBar.style.height=Math.max(3,v.tasks/max*72)+'px';taskBar.title=v.tasks+' tasks';
    const focusBar=el('div',null,'insights-bar focus-bar');focusBar.style.height=Math.max(3,Math.ceil(v.mins/25)/max*72)+'px';focusBar.title=v.mins+' focus minutes';
    stack.append(taskBar,focusBar);
    col.append(stack,el('small',new Date(v.key+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'}),'insights-day-label'));
    chart.append(col);
  }
  activity.append(chart);
  const legend=el('div',null,'insights-legend');legend.append(el('span','Tasks','tasks-legend'),el('span','Focus sessions','focus-legend'));activity.append(legend);
  const taskProgress=el('div',null,'insights-progress-line');
  const taskPct=pct(completedTasks.length,allTasks.length);
  taskProgress.append(el('div','Task completion'),el('strong',taskPct+'%'));
  const taskTrack=el('div',null,'insights-track');const taskFill=el('div',null,'insights-fill');taskFill.style.width=taskPct+'%';taskTrack.append(taskFill);
  activity.append(taskProgress,taskTrack);
  const habitProgress=el('div',null,'insights-progress-line');habitProgress.append(el('div','Habit consistency'),el('strong',pct(habitDone,habitPossible)+'%'));
  const habitTrack=el('div',null,'insights-track');const habitFill=el('div',null,'insights-fill habit-fill');habitFill.style.width=pct(habitDone,habitPossible)+'%';habitTrack.append(habitFill);activity.append(habitProgress,habitTrack);
  root.append(activity);
  const financeCard=el('section',null,'day-paper insights-section');
  financeCard.append(el('h2','Money snapshot'),el('p','A summary of your recorded transactions and repayments.','hint'));
  const moneyGrid=el('div',null,'insights-money-grid');
  for(const [label,value] of [['Income',money(finance.income)],['Expenses',money(finance.expense)],['Net cash flow',money(finance.net)],['Savings deposits',money(deposits)],['Savings withdrawals',money(withdrawals)],['Debt repayments',money(repayments)],['Current savings balance',money(savingsTotal())],['Outstanding debt',money(debtTotal())]]){
    const box=el('div',null,'insights-money-item');box.append(el('small',label),el('strong',value));moneyGrid.append(box);
  }
  financeCard.append(moneyGrid);
  if(financeRows.some(r=>!financeDate(r)))financeCard.append(el('small','Some older transactions have no date and are included only in All time totals.','hint'));
  root.append(financeCard);
  const personal=el('section',null,'day-paper insights-section');
  personal.append(el('h2','Wellbeing & reflection'),el('p','Your personal check-ins, reading and garden growth.','hint'));
  const personalGrid=el('div',null,'insights-personal-grid');
  const moodLatest=moodRows.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
  const latestMood=moodLatest?.values?.[0]||'No mood logged in this period';
  const items=[
    ['Mood check-ins',moodRows.length],
    ['Wellness days',wellnessDays],
    ['Bible chapters marked read',bibleRead+' total'],
    ['Garden blooms',blooms],
    ['Flowers collected',harvested],
    ['Seeds available',seeds]
  ];
  for(const [label,value] of items){const box=el('div',null,'insights-personal-item');box.append(el('small',label),el('strong',String(value)));personalGrid.append(box)}
  personal.append(personalGrid,el('p','Latest mood: '+latestMood,'insights-latest-mood'));
  root.append(personal);
  const foot=el('section',null,'day-paper insights-foot');
  foot.append(el('p','Your progress is personal. Missing entries are not counted as failures, and blank dates are not guessed.','hint'));
  foot.append(btn('Export this report (CSV)',()=>{
    const rows=[['Metric','Value'],['Range',range],['From',start],['To',today],['Tasks completed',completedTasks.length],['Habit check-offs',habitDone],['Habit scheduled days in displayed range',habitPossible],['Focus minutes',focusMinutes],['Focus sessions',focusRows.length],['Goals achieved',achievedGoals.length],['Income (PHP)',(finance.income/100).toFixed(2)],['Expenses (PHP)',(finance.expense/100).toFixed(2)],['Net cash flow (PHP)',(finance.net/100).toFixed(2)],['Savings deposits (PHP)',(deposits/100).toFixed(2)],['Savings withdrawals (PHP)',(withdrawals/100).toFixed(2)],['Debt repayments (PHP)',(repayments/100).toFixed(2)],['Current savings balance (PHP)',(savingsTotal()/100).toFixed(2)],['Outstanding debt (PHP)',(debtTotal()/100).toFixed(2)],['Mood check-ins',moodRows.length],['Wellness days',wellnessDays],['Bible chapters read',bibleRead],['Garden blooms',blooms],['Flowers collected',harvested],['Seeds available',seeds]];
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='AlphaLifaLounge-report-'+today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },'primary'));
  root.append(foot);
  $('content').append(root);
}


// V2.11.9 — data protection and offline status helpers.
function localDataBytes(){
  try{return new Blob([JSON.stringify(db)]).size}catch{return 0}
}
function bibleOfflineCount(){
  try{const raw=JSON.parse(localStorage.getItem('alpha-bible-web-cache')||'[]');return Array.isArray(raw)?raw.length:0}catch{return 0}
}
function restoreAutomaticBackup(){
  let raw;
  try{raw=JSON.parse(localStorage.getItem(autoBackupKey)||'null')}catch{throw Error('The automatic backup could not be read.')}
  const restored=validateBackup(raw);
  const previous=db,previousMode=mode;
  db=restored;mode=savedMode();
  try{localStorage.setItem('alpha-garden',JSON.stringify(db));save()}
  catch{db=previous;mode=previousMode;throw Error('Restore failed because browser storage is full. Your current data was kept.')}
  render();
}


// V3.0.9 — local app PIN and inactivity lock. This is a casual-access lock,
// not encryption: app data remains in this browser's local storage.
const privacyLockKey='alpha-garden-app-lock';
let privacyUnlocked=true,privacyFailures=0,privacyBlockedUntil=0,privacyLastActivity=Date.now(),privacyLockOverlay=null;
function privacyConfig(){
 try{const value=JSON.parse(localStorage.getItem(privacyLockKey)||'null');return value&&value.version===1&&typeof value.salt==='string'&&typeof value.hash==='string'?value:null}catch{return null}
}
function privacyHasPin(){return Boolean(privacyConfig())}
function privacyBase64(bytes){let raw='';for(const b of new Uint8Array(bytes))raw+=String.fromCharCode(b);return btoa(raw)}
async function privacyHashPin(pin,salt,iterations=150000){
 if(!globalThis.crypto?.subtle)throw Error('Secure PIN storage is unavailable in this browser. Use the HTTPS website in a supported browser.');
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,256);
 return privacyBase64(bits);
}
async function privacyCreatePin(pin,timeoutMinutes){
 if(!globalThis.crypto?.subtle||!globalThis.crypto?.getRandomValues)throw Error('Secure PIN storage is unavailable. Open AlphaLifaLounge over HTTPS in a supported browser.');
 if(!/^\d{6}$/.test(pin))throw Error('Choose exactly 6 digits for your app PIN.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iterations=150000,hash=await privacyHashPin(pin,salt,iterations);
 const config={version:1,salt:privacyBase64(salt),hash,iterations,timeoutMinutes:[1,5,10,15,30].includes(Number(timeoutMinutes))?Number(timeoutMinutes):5};
 localStorage.setItem(privacyLockKey,JSON.stringify(config));privacyUnlocked=true;privacyLastActivity=Date.now();privacyFailures=0;
}
async function verifyPrivacyPin(pin){
 const config=privacyConfig();if(!config||typeof pin!=='string'||!/^\d{6}$/.test(pin))return false;
 if(Date.now()<privacyBlockedUntil)return false;
 try{
  const actual=await privacyHashPin(pin,Uint8Array.from(atob(config.salt),c=>c.charCodeAt(0)),config.iterations||150000);
  const ok=actual===config.hash;
  if(ok){privacyFailures=0;privacyBlockedUntil=0;privacyLastActivity=Date.now();return true}
  privacyFailures++;if(privacyFailures>=5){privacyBlockedUntil=Date.now()+30000;privacyFailures=0}
  return false;
 }catch{return false}
}
function privacySetTimeout(minutes){
 const config=privacyConfig();if(!config)return;
 config.timeoutMinutes=[1,5,10,15,30].includes(Number(minutes))?Number(minutes):5;
 localStorage.setItem(privacyLockKey,JSON.stringify(config));
}
function privacyDisablePin(){
 localStorage.removeItem(privacyLockKey);privacyUnlocked=true;privacyFailures=0;privacyBlockedUntil=0;
}
privacyUnlocked=!privacyHasPin();
function privacyLockNow(){
 if(!privacyHasPin())return;
 privacyUnlocked=false;render();
}
function renderPrivacyLockScreen(){
 for(const dialog of document.querySelectorAll("dialog[open]"))dialog.close();
 if(privacyLockOverlay?.isConnected)return;
 privacyLockOverlay=el('main',null,'privacy-lock-screen');
 privacyLockOverlay.setAttribute('role','dialog');privacyLockOverlay.setAttribute('aria-modal','true');privacyLockOverlay.setAttribute('aria-label','Unlock AlphaLifaLounge');
 const panel=el('section',null,'privacy-lock-card');
 const logo=el('img');logo.src='assets/icons/app-192.png';logo.alt='AlphaLifaLounge';panel.append(logo);
 panel.append(el('h1','Welcome back ♡'),el('p','Enter your 6-digit PIN to open your little living garden.','hint'));
 const form=el('form',null,'privacy-unlock-form'),pin=el('input');pin.type='password';pin.inputMode='numeric';pin.pattern='[0-9]{6}';pin.maxLength=6;pin.minLength=6;pin.autocomplete='current-password';pin.placeholder='••••••';pin.required=true;pin.setAttribute('aria-label','Six digit app PIN');
 const status=el('p','Your app is locked.','privacy-lock-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const submit=el('button','Unlock AlphaLifaLounge','primary');submit.type='submit';form.append(pin,submit,status);
 form.onsubmit=async event=>{
  event.preventDefault();if(Date.now()<privacyBlockedUntil){status.textContent='Too many attempts. Please wait 30 seconds and try again.';return}
  submit.disabled=true;status.textContent='Checking PIN…';
  const ok=await verifyPrivacyPin(pin.value);
  if(ok){privacyUnlocked=true;privacyLastActivity=Date.now();privacyLockOverlay.remove();privacyLockOverlay=null;document.body.classList.remove('privacy-locked');render();return}
  pin.value='';pin.focus();status.textContent=Date.now()<privacyBlockedUntil?'Too many attempts. Please wait 30 seconds.':'Incorrect PIN. Please try again.';
  submit.disabled=false;
 };
 panel.append(form,el('p','Your app data is stored locally on this device. The PIN helps prevent casual access; it does not encrypt data against someone with browser storage or developer-tool access.','privacy-lock-note'));
 privacyLockOverlay.append(panel);document.body.append(privacyLockOverlay);document.body.classList.add('privacy-locked');
 setTimeout(()=>pin.focus(),50);
}
function privacyActivity(){
 if(privacyUnlocked)privacyLastActivity=Date.now();
}
function privacyCheckIdle(){
 const config=privacyConfig();if(!config||!privacyUnlocked)return;
 const minutes=[1,5,10,15,30].includes(Number(config.timeoutMinutes))?Number(config.timeoutMinutes):5;
 if(Date.now()-privacyLastActivity>=minutes*60000)privacyLockNow();
}
document.addEventListener('pointerdown',privacyActivity,{passive:true});
document.addEventListener('keydown',privacyActivity);
document.addEventListener('touchstart',privacyActivity,{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)privacyCheckIdle()});
setInterval(privacyCheckIdle,15000);


// V3.1.0 — Supabase cloud sync. Local-first: no data is uploaded until the user signs in
// and explicitly chooses initial upload/download. Subsequent local saves sync after a short debounce.
function cloudReadConfig(){
 try{
  const x=JSON.parse(localStorage.getItem(cloudConfigKey)||'null');
  if(!x||typeof x.url!=='string'||typeof x.key!=='string')return null;
  return {url:x.url.trim().replace(/\/+$/,''),key:x.key.trim()};
 }catch{return null}
}
function cloudReadMeta(){
 try{const x=JSON.parse(localStorage.getItem(cloudMetaKey)||'null');return x&&typeof x==='object'?x:null}catch{return null}
}
function cloudWriteMeta(userId,revision,updatedAt){
 const meta={userId,revision:Number(revision)||0,syncedAt:Date.now(),remoteUpdatedAt:updatedAt||new Date().toISOString()};
 localStorage.setItem(cloudMetaKey,JSON.stringify(meta));
 localStorage.removeItem(cloudLocalChangeKey);
}
function cloudSetStatus(message){
 cloudStatusText=message;
 if(cloudStatusNode?.isConnected)cloudStatusNode.textContent=message;
}
async function cloudEnsureClient(){
 const config=cloudReadConfig();
 if(!config)throw Error('Enter your Supabase Project URL and publishable/anon key first.');
 try{const u=new URL(config.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co'))throw Error()}catch{throw Error('Enter a valid HTTPS Supabase project URL, such as https://your-project.supabase.co.')}
 if(!config.key||config.key.length<20)throw Error('Enter your Supabase publishable/anon key.');
 if(!window.supabase?.createClient)throw Error('Supabase library did not load. Check your internet connection and refresh the page.');
 if(!cloudClient||cloudClientConfig!==config.url+'|'+config.key){
  cloudClient=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  cloudClientConfig=config.url+'|'+config.key;
  cloudClient.auth.onAuthStateChange((_event,session)=>{cloudUser=session?.user||null;if(!cloudUser){clearTimeout(cloudSyncTimer);cloudPendingRemote=null;cloudSetStatus('Signed out. Your local data is still available.')}});
 }
 const {data,error}=await cloudClient.auth.getSession();
 if(error)throw error;
 cloudUser=data.session?.user||null;
 return {client:cloudClient,user:cloudUser};
}
async function cloudGetRemote(client,user){
 const {data,error}=await client.from(cloudTable).select('user_id,data,revision,updated_at').eq('user_id',user.id).maybeSingle();
 if(error)throw error;
 return data||null;
}
function cloudPayload(){
 const payload=JSON.parse(JSON.stringify(db));
 const serialized=JSON.stringify(payload);
 const bytes=new Blob([serialized]).size;
 if(bytes>8*1024*1024)throw Error('Your app data is larger than the 8 MB sync limit. Export a backup and reduce large photo files before syncing.');
 return payload;
}
async function cloudApplyRemote(row,user){
 if(!row?.data)throw Error('The cloud backup is empty or unavailable.');
 const restored=validateBackup(row.data);
 const previous=db,previousMode=mode;
 try{
  cloudApplying=true;
  db=restored;mode=savedMode();
  save();
  cloudWriteMeta(user.id,row.revision,row.updated_at);
  cloudPendingRemote=null;
 }catch(error){db=previous;mode=previousMode;throw Error('Could not save the cloud copy on this device. Your existing local data was kept. '+(error.message||''))}
 finally{cloudApplying=false}
 render();
}
async function cloudInsertLocal(client,user){
 const payload=cloudPayload(),now=new Date().toISOString();
 const {data,error}=await client.from(cloudTable).insert({user_id:user.id,data:payload,revision:1,updated_at:now}).select('revision,updated_at').maybeSingle();
 if(error)throw error;
 if(!data)throw Error('Cloud upload did not return a saved revision.');
 cloudWriteMeta(user.id,data.revision,data.updated_at);
 cloudSetStatus('First backup uploaded. This device is now linked to your cloud account.');
}
async function cloudUpdateLocal(client,user,expectedRevision){
 const payload=cloudPayload(),next=Number(expectedRevision)+1,now=new Date().toISOString();
 const {data,error}=await client.from(cloudTable).update({data:payload,revision:next,updated_at:now}).eq('user_id',user.id).eq('revision',Number(expectedRevision)).select('revision,updated_at').maybeSingle();
 if(error)throw error;
 if(!data)throw Error('A newer cloud version exists. Sync again and review the conflict before uploading.');
 cloudWriteMeta(user.id,data.revision,data.updated_at);
 cloudSetStatus('Cloud backup updated · '+new Date(data.updated_at).toLocaleString());
}
async function cloudSyncNow(automatic=false){
 try{
  const {client,user}=await cloudEnsureClient();
  if(!user)throw Error('Sign in to your cloud account first.');
  const remote=await cloudGetRemote(client,user),meta=cloudReadMeta();
  const localChanged=Number(localStorage.getItem(cloudLocalChangeKey)||0);
  if(!remote){
   if(meta?.userId===user.id&&Number(meta.revision)>0){
    cloudPendingRemote=null;cloudSetStatus('The cloud copy is missing. Use Upload this device to create a new cloud backup.');
    return;
   }
   await cloudInsertLocal(client,user);return;
  }
  if(!meta||meta.userId!==user.id){
   cloudPendingRemote=remote;
   cloudSetStatus('A cloud backup already exists. Choose Download cloud copy or Upload this device; nothing has been overwritten.');
   return;
  }
  const remoteChanged=Number(remote.revision)!==Number(meta.revision);
  const localIsChanged=localChanged>Number(meta.syncedAt||0);
  if(remoteChanged&&localIsChanged){
   cloudPendingRemote=remote;
   cloudSetStatus('Sync conflict: this device and the cloud both changed. Choose which copy to keep.');
   return;
  }
  if(remoteChanged){
   await cloudApplyRemote(remote,user);
   cloudSetStatus('Downloaded the latest cloud changes.');
   return;
  }
  if(localIsChanged){
   await cloudUpdateLocal(client,user,remote.revision);return;
  }
  cloudWriteMeta(user.id,remote.revision,remote.updated_at);
  cloudSetStatus('Everything is up to date · '+new Date(remote.updated_at).toLocaleString());
 }catch(error){cloudSetStatus(error.message||'Cloud sync failed. Your local data remains available.')}
}
async function cloudUseRemote(){
 try{
  const {client,user}=await cloudEnsureClient();if(!user)throw Error('Sign in first.');
  const remote=cloudPendingRemote||await cloudGetRemote(client,user);
  if(!remote)throw Error('No cloud backup was found.');
  if(!confirm('Replace this device’s local AlphaLifaLounge data with the cloud copy? A local automatic snapshot will be saved first.'))return;
  await cloudApplyRemote(remote,user);cloudSetStatus('Cloud copy restored to this device.');
 }catch(error){cloudSetStatus(error.message||'Could not download the cloud copy.')}
}
async function cloudUploadThisDevice(){
 try{
  const {client,user}=await cloudEnsureClient();if(!user)throw Error('Sign in first.');
  const remote=await cloudGetRemote(client,user);
  if(remote&&!confirm('Replace the existing cloud backup with the data on THIS device? Other devices will receive this version after their next sync.'))return;
  if(remote)await cloudUpdateLocal(client,user,remote.revision);else await cloudInsertLocal(client,user);
 }catch(error){cloudSetStatus(error.message||'Could not upload this device.')}
}
function cloudScheduleSync(){
 if(cloudApplying||!cloudUser)return;
 const meta=cloudReadMeta();if(!meta||meta.userId!==cloudUser.id)return;
 clearTimeout(cloudSyncTimer);
 cloudSyncTimer=setTimeout(()=>cloudSyncNow(true),2200);
}
async function cloudSignIn(email,password){
 const {client}=await cloudEnsureClient();
 const {data,error}=await client.auth.signInWithPassword({email,password});
 if(error)throw error;
 cloudUser=data.user||data.session?.user||null;
 cloudSetStatus('Signed in as '+(cloudUser?.email||email)+'. Checking cloud backup…');
 await cloudSyncNow();
}
async function cloudSignUp(email,password){
 const {client}=await cloudEnsureClient();
 const {data,error}=await client.auth.signUp({email,password});
 if(error)throw error;
 cloudUser=data.session?.user||null;
 cloudSetStatus(data.session?'Account created. Checking cloud backup…':'Account created. Check your email to confirm the address, then sign in.');
 if(data.session)await cloudSyncNow();
}
async function cloudSignOut(){
 clearTimeout(cloudSyncTimer);
 if(!cloudClient){cloudSetStatus('No active cloud session.');return}
 const {error}=await cloudClient.auth.signOut();if(error)throw error;
 cloudUser=null;cloudPendingRemote=null;cloudSetStatus('Signed out. Your local data is still available.');
}


// V3.2.0 — The dashboard reads the same records as the full editors.
let loungeRoutine=false,loungeFilter='All',loungeLimit=30;
function loungeProgress(){
 const days=new Set(),today=dateKey();
 let xp=0;
 function earn(k,d,n){
  if(!validCalendarDate(d)||d>today||days.has(k+d))return;
  days.add(k+d);xp+=n
 }
 for(const [d,w] of Object.entries(db.wellnessDays||{}))if(w?.water>0)earn('water',d,10);
 for(const [d,a] of Object.entries(db.attendance||{}))if(a?.in)earn('in',d,10);
 for(const j of db.Journal||[])earn('journal',j.date,20);
 for(const m of db.Mood||[])earn('mood',m.date,10);
 for(const f of financeRecords())if(financeType(f)==='Expense')earn('expense',financeDate(f),5);
 for(const g of debtRecords())for(const e of debtHistory(g))if(e.kind==='Payment')earn('pay',e.date,50);
 for(const g of savingsRecords())for(const e of savingsHistory(g))if(e.kind==='Deposit')earn('deposit',e.date,25);
 for(const k of Object.keys(db.gardenRewards||{})){
  const kind=k.split(':')[0];
  xp+=({Tasks:15,Goals:100,HabitDay:20,Routine:10,DailyGoal:10})[kind]||0
 }
 const level=1+Math.floor(xp/500),rank=Math.min(3,Math.floor((level-1)/3));
 return {days,xp,level,rank,points:xp%500}
}

function loungeIcon(key){
 const images={Activity:'book',Profile:'happy_bear',gear:'settings',Task:'checklist',Schedule:'calendar',Journal:'book',Mood:'flower_icon',Tasks:'checklist',Sprout:'sprout'};
 const node=el('span',null,'lv-icon');node.setAttribute('aria-hidden','true');
 if(images[key]){
  const im=el('img');im.alt='';im.src='assets/icons/'+images[key]+'.png';node.append(im)
 }else node.textContent=({'My Day':'🏡',Reports:'📊',Add:'＋',Expense:'🛍️',Income:'👛','Debt payment':'🧾',Savings:'🐷',wallet:'🪙'})[key]||'🌿';
 return node
}
function loungeQuick(){
 const modal=el('dialog',null,'lv-sheet'),area=el('div',null,'lv-sheet-body');
 modal.setAttribute('aria-label','Quick Add');modal.append(area);$('content').append(modal);modal.onclose=()=>modal.remove();
 const finish=fn=>{modal.close();fn()};
 function head(title,back){
  const h=el('div',null,'lv-row');
  if(back)h.append(btn('‹ Back',menu));
  const close=btn('×',()=>modal.close());close.setAttribute('aria-label','Close Quick Add');
  h.append(el('h2',title),close);area.replaceChildren(h)
 }
 function pick(debt){
  const rows=debt?debtRecords().filter(g=>debtBalance(g)>0):savingsRecords().filter(g=>savingsBalance(g)!==null);
  const target=debt?'Debt Tracker':'Savings';
  head(debt?'Choose debt':'Choose goal',true);
  for(const g of rows)area.append(btn(g.values[0]+' · '+peso(debt?debtBalance(g):savingsBalance(g)),()=>finish(()=>{
   go(target);if(debt)debtOpen(g);else savingsOpen(g);
   document.querySelector(debt?'.debt-transaction-form':'.savings-transaction-form')?.scrollIntoView({block:'center'})
  }),'lv-card'));
  area.append(btn(debt?'＋ Add debt':'＋ New savings goal',()=>finish(()=>{go(target);$(debt?'debt-editor':'savings-editor')?.scrollIntoView({block:'center'})}),'lv-card'))
 }
 function open(k){
  if(k==='Debt payment'||k==='Savings')return pick(k==='Debt payment');
  finish(()=>{
   if(k==='Income'||k==='Expense'){go('Finance');financeStart(k)}
   else if(k==='Journal'){go('Journal');journalStartEdit('Journal')}
   else if(k==='Mood')go('Mood');
   else{go(k==='Task'?'Tasks':'Schedules');newEntryPage=page;render()}
  })
 }
 function menu(){
  head('Quick Add');
  for(const [label,keys] of [['Money',['Expense','Income','Debt payment','Savings']],['My day',['Task','Schedule','Journal','Mood']]]){
   const grid=el('div',null,'lv-grid');
   for(const k of keys){const b=btn('',()=>open(k),'lv-card');b.append(loungeIcon(k),el('strong',k));grid.append(b)}
   area.append(el('h3',label),grid)
  }
 }
 menu();modal.onclick=e=>{if(e.target===modal)modal.close()};modal.showModal()
}
function loungeFeed(){
 const entries=[];
 function add(date,label,value,dest,group){entries.push({date:date||'',label,value,dest,group})}
 for(const r of financeRecords())add(financeDate(r),financeType(r)+' · '+r.values[0],peso(financeCents(r)??r.amountCents??0),'Finance','Money');
 for(const [rows,history,dest] of [[debtRecords(),debtHistory,'Debt Tracker'],[savingsRecords(),savingsHistory,'Savings']])
  for(const g of rows)for(const e of history(g))add(e.date,e.kind+' · '+g.values[0],peso(e.cents),dest,'Money');
 for(const [key,stamp] of [['Tasks','completedAt'],['Goals','achievedAt']])for(const t of db[key]||[])if(t.done)add(t[stamp]?dateKey(new Date(t[stamp])):t.dayKey,'Completed · '+t.values[0],'✓',key,'My day');
 for(const [d,w] of Object.entries(db.dayRoutines||{})){const n=Object.values(w||{}).reduce((sum,steps)=>sum+Object.values(steps||{}).filter(Boolean).length,0);if(n)add(d,'Routine steps',String(n),'My Day','My day')}
 for(const j of db.Journal||[])add(j.date,'Journal entry','›','Journal','My day');
 for(const j of db.Mood||[])add(j.date,'Mood logged','›','Mood','My day');
 for(const [d,w] of Object.entries(db.wellnessDays||{}))if(wellnessHasDay(w))add(d,'Wellness check-in','›','Wellness','My day');
 for(const [d,a] of Object.entries(db.attendance||{}))if(a?.in)add(d,'Daily check-in',a.in,'My Day','My day');
 return entries.sort((a,b)=>b.date.localeCompare(a.date))
}
function renderLounge(){
 const root=$('content'),day=dateKey(),s=loungeProgress(),profile=page==='My Progress';
 document.body.dataset.mode=timeMode();document.body.dataset.page='Lounge';document.body.dataset.tool='no';
 const shell=el('section',null,'lv'),top=el('div',null,'lv-row lv-top'),dock=el('nav',null,'lv-dock');
 root.append(shell);shell.append(top);dock.setAttribute('aria-label','Main navigation');
 const link=(label,dest,cls='lv-card')=>btn(label,()=>go(dest),cls);
 const home=link('‹','Home','lv-small'),gear=btn('',()=>{settingsFromDay=true;go('Settings')},'lv-small');
 home.setAttribute('aria-label','Garden home');gear.append(loungeIcon('gear'));gear.setAttribute('aria-label','Settings');
 const back=link('‹','My Day','lv-small');back.setAttribute('aria-label','Back to My Day');
 top.append(page==='My Day'?home:back,el('h1',profile?'My Growth':page,'day-wood'),gear);
 for(const [label,dest] of [['My Day','My Day'],['Activity','Activity'],['Add',''],['Reports','Reports'],['Profile','My Progress']]){
  const b=btn('',()=>dest?go(dest):loungeQuick(),'lv-tab');if(page===dest)b.setAttribute('aria-current','page');
  b.append(loungeIcon(label),el('span',label));dock.append(b)
 }
 shell.append(dock);
 function meter(n,max){const p=el('progress');p.max=max;p.value=n;p.setAttribute('aria-label',n+' of '+max);return p}

 const ranks=['Little Seed','Growing Sprout','Blooming Flower','Garden Tree'];
 function panel(title,icon){
  const box=el('section',null,'lv-card lv-list'),h=el('h2');
  h.append(loungeIcon(icon),el('span',title));box.append(h);shell.append(box);return box
 }
 if(profile||page==='My Day'){
  const hero=link('',profile?'My Garden':'My Progress','lv-hero'),art=el('img');
  art.src='assets/my-garden/'+(profile?'plant':'water')+(db.reduceMotion?'-still.png':'.webp');art.alt='';
  if(!profile){
   const copy=el('div'),phase=timeMode()==='Early Morning'?'Morning':timeMode();
   copy.append(el('strong','Good '+phase.toLowerCase()+(nickname()?', '+nickname():'')+'!'),el('span',new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})));
   hero.append(copy);hero.setAttribute('aria-label','Open My Growth')
  }else{
   hero.className+=' lv-pair';hero.setAttribute('aria-label','Open My Garden')
  }
  hero.append(art);shell.append(hero)
 }
 if(page==='My Day'){
  function nextItem(){const now=new Date().toTimeString().slice(0,5),up=syncRows(day,{undated:true}).filter(r=>!r.done&&r.time&&r.time>=now).sort((a,b)=>a.time.localeCompare(b.time))[0];return up}const up=nextItem();
  const next=btn('',()=>{plannerDate=day;plannerView='Day';go('Planner')},'lv-next');
  next.append(loungeIcon('Schedule'),el('span',up?up.time+' · '+up.item.values[0]:'Open today’s agenda'),el('strong','›'));
  window.homeClockTimer=window.setInterval(()=>{
   if(page!=='My Day'||loungeRoutine||!shell.isConnected||document.querySelector('dialog[open]')||(privacyHasPin()&&!privacyUnlocked))return;
   if(dateKey()!==day){render();return}
   const item=nextItem();next.children[1].textContent=item?item.time+' · '+item.item.values[0]:'Open today’s agenda'
  },30000);

  if(dashboardWidgetState().agenda)panel('Up next','Sprout').append(next);
  const money=panel('My money','wallet'),grid=el('div',null,'lv-grid lv-money');
  const balances=financeAccountBalances(),spent=financeTotals(financeRecords().filter(r=>financeDate(r)===day)).expense;
  for(const [label,value] of [['Available',Object.values(balances).reduce((a,b)=>a+b,0)],['Spent today',spent]]){
   const b=link('','Finance','lv-balance');b.append(el('span',label),el('strong',peso(value)));grid.append(b)
  }
  const total=debtDailyTotals(debtRecords(),day),debt=link('','Debt Tracker','lv-next lv-debt'),copy=el('div');
  copy.append(el('span','Save for debts today'),el('strong',peso(total.total)));
  if(total.late)copy.append(el('small',peso(total.late)+' overdue separately'));
  if(total.excluded)copy.append(el('small',total.excluded+' outside a plan'));
  if(!total.parts.length)copy.append(el('small','Set up installments'));
  debt.append(el('span','💰'),copy,el('span','›'));money.append(grid,debt);
  const tasks=(db.Tasks||[]).filter(t=>!t.dayKey||t.dayKey===day),q=panel('Today’s tasks','Tasks');
  for(const item of tasks.slice(0,3)){
   const label=el('label',null,'lv-task'),check=el('input');check.type='checkbox';check.checked=!!item.done;
   check.onchange=()=>{if(dateKey()!==day)return render();dayCommit(()=>setTaskDone(item,check.checked),check.checked?'Task complete.':'Task reopened.')};
   label.append(check,el('span',item.values[0]));q.append(label)
  }
  if(!tasks.length)q.append(btn('＋ Add your first task',()=>{go('Tasks');newEntryPage='Tasks';render()},'lv-task'));
  if(tasks.length>3)q.append(link('All '+tasks.length+' tasks ›','Tasks','lv-task'));
  if(dayMessage)q.append(el('small',dayMessage));
  shell.append(link('Everyday Tools ›','Everyday Tools','lv-tools'));
  const shortcuts=el('div',null,'lv-grid');
  shortcuts.append(btn('Daily routines ›',()=>{loungeRoutine=true;render();window.scrollTo(0,0)},'lv-card'),btn('Reminders ›',openReminderCenter,'lv-card'),link('My Garden ›','My Garden'),link('My Journal ›','Journal'));shell.append(shortcuts)
 }else if(profile){
  const card=el('section',null,'lv-card lv-list'),line=el('div',null,'lv-row'),xp=el('div',null,'lv-row');
  line.append(el('h2',nickname()||'Gardener'),el('strong','Level '+s.level,'lv-level'));
  xp.append(el('span',s.points+' / 500 XP'),el('strong',Math.floor(s.points/5)+'%'));
  card.append(line,el('strong',ranks[s.rank]),meter(s.points,500),xp);shell.append(card);
  const rank=panel('Growth path','Sprout'),steps=el('div',null,'lv-row lv-path');
  ['🌰','🌱','🌷','🌳'].forEach((emoji,i)=>{const e=el('div',null,i===s.rank?'lv-current':'lv-step');e.append(el('span',emoji),el('strong',['Seed','Sprout','Flower','Tree'][i]));steps.append(e)});
  rank.append(steps,el('small',s.rank<3?'Next · '+ranks[s.rank+1]+' at level '+(4+s.rank*3):'Your tree is fully grown'));
  const stats=panel('This week','Schedule'),start=habitShift(day,-((new Date().getDay()+6)%7));
  let habits=0,completed=0,attendance=0;
  for(let d=start;d<=day;d=habitShift(d,1)){
   const due=habitDueList(d);habits+=due.length;completed+=due.filter(h=>habitChecked(h,d)).length;
   if(db.attendance?.[d]?.in)attendance++
  }
  const tasks=(db.Tasks||[]).filter(t=>t.dayKey?t.dayKey>=start&&t.dayKey<=day:!t.done||t.completedAt&&dateKey(new Date(t.completedAt))>=start);
  for(const [label,a,b] of [['Tasks',tasks.filter(t=>t.done).length,tasks.length],['Habits',completed,habits],['Check-ins',attendance,7]]){
   const row=el('div',null,'lv-stat');row.append(el('span',label),meter(a,b||1),el('strong',a+'/'+b));stats.append(row)
  }
  const info=el('details');info.append(el('summary','How progress works'),el('small','Tasks and habits count Monday through today, including open undated tasks. Check in under Daily routines. Every 500 XP gives one level. Tasks earn 15, habits 20, goals 100 and routine steps 10. Once per date, earn 10 for water, mood or attendance each, 20 for journaling, 5 for spending logs, 25 for deposits and 50 for debt payments. Removing these daily records can lower XP.'));stats.append(info);shell.append(stats);
  const g=gardenState(),reward=link('','My Garden','lv-card lv-next'),unlocked=g.unlocked.includes('lantern'),id=unlocked?'bench':'lantern',both=unlocked&&g.unlocked.includes('bench');
  const img=el('img');img.src='assets/my-garden/'+id+'.png';img.alt='';
  reward.append(img,el('strong',both?'Rewards unlocked · Decorate garden':unlocked?'Next reward · Bench at level 8':'Next reward · Lantern at level 5'),el('span','›'));shell.append(reward);
  shell.append(link('Achievements ›','Achievements'),link('Edit profile & settings ›','Settings'))
 }else if(page==='Activity'){
  const filters=el('div',null,'lv-row');for(const k of ['All','Money','My day']){const b=btn(k,()=>{loungeFilter=k;loungeLimit=30;render()},'lv-small');b.setAttribute('aria-pressed',String(k===loungeFilter));filters.append(b)}
  shell.append(filters);const rows=loungeFeed().filter(e=>loungeFilter==='All'||e.group===loungeFilter);
  let date=null;
  for(const r of rows.slice(0,loungeLimit)){
   if(date!==r.date){date=r.date;shell.append(el('h3',date?journalDate(date):'Undated','lv-date'))}
   const b=link('',r.dest,'lv-card lv-next');b.append(el('span',r.label),el('strong',r.value));shell.append(b)
  }
  if(!rows.length)shell.append(el('p','No activity here yet. Tap Add to get started.','lv-card'));
  if(rows.length>loungeLimit)shell.append(btn('Show more',()=>{loungeLimit+=30;render()},'lv-card'))
 }else{renderInsightsReports();shell.append(root.lastChild)}
}

function render(){if(privacyHasPin()&&!privacyUnlocked){renderPrivacyLockScreen();return}if(page!=='Memories'){journalPrivateOnly=false;privateFolderUnlocked=false}focusFinish();focusEnsureInterval();homeCleanup();homeCleanup=()=>{};applyPersonalization();applyCharacterCustomization();let m=timeMode(),isEverydayTool=groups['My Day'].includes(page);if(journalPages.includes(page)){window.clearInterval(window.homeClockTimer);document.body.classList.toggle('home',false);document.body.classList.toggle('evening',m==='Evening');document.body.classList.toggle('afternoon',m==='Afternoon');document.body.classList.toggle('early-morning',m==='Early Morning');document.body.dataset.page=page;document.body.dataset.tool='no';document.body.dataset.mode=m;document.body.dataset.journal='yes';$('hero').append($('mascot'));renderJournal(m);return}document.body.dataset.journal='no';window.clearInterval(window.homeClockTimer);document.body.classList.toggle('evening',m==='Evening');document.body.classList.toggle('early-morning',m==='Early Morning');let bg={ 'My Life':'path',Journal:'journal',Habits:'habits',Finance:'finance',Wellness:'wellness',Tasks:'path',Calendar:'path',Schedules:'path',Notes:'journal',Memories:'journal',Mood:'wellness',Focus:'wellness',Savings:'finance','Debt Tracker':'finance',Bible:'journal',Goals:'habits','My Garden':'habits'}[page]||(m==='Early Morning'?'morning':m.toLowerCase());document.body.style.setProperty('--garden',`url(assets/${bg}.webp)`);document.body.classList.toggle('home',page==='Home');document.body.classList.toggle('afternoon',m==='Afternoon');$('heading').textContent=page==='Home'?greeting(m):page;$('subtitle').textContent=page==='Home'?({'Early Morning':'A quiet little beginning. Take your time.',Morning:'A fresh day is waiting. Make it lovely.',Afternoon:'Take a little moment to grow.',Evening:'Rest well. Tomorrow is a new beginning.'}[m]):'Small steps make lovely things happen.';let completedForPage=['Tasks','Habits','Goals'].includes(page)?list(page).filter(x=>x.done).length:0;
document.body.dataset.lounge='';
if((page==='My Day'&&!loungeRoutine)||['My Progress','Activity','Reports'].includes(page)){
 $('hero').append($('mascot'));$('content').replaceChildren();renderLounge();return
}
let character=page==='Home'?'home_pair_wave':
  (page==='My Garden'||page==='Garden')?'gardening_together':
  page==='Achievements'?'goal_celebration':
  page==='Reports'?'strawberry_picking':
  page==='Journal'?'reading_garden':
  page==='Bible'?'reading_cozy':
  page==='Memories'?'holding_books':
  page==='Tasks'||page==='Goals'?(completedForPage?'goal_celebration':'goal_encouragement'):
  page==='Habits'?'standing_smile':
  page==='My Day'?'standing_smile':'reading_garden';
const mascot=$('mascot');$('hero').append(mascot);setCharacter(mascot,character);$('content').replaceChildren();
const characterStage=el('section',null,'character-stage');
const stageCopy={Home:m==='Early Morning'?'Bubu and Dudu are waking up slowly with you.':m==='Morning'?'Bubu and Dudu are ready to start the day.':m==='Afternoon'?'A little adventure together!':'Time to slow down and rest together.', 'My Garden':'Bubu and Dudu are tending the garden together.','My Day':'Little steps deserve a little celebration.','Journal':'A quiet moment to read and reflect.','Bible':'A peaceful moment for reading and reflection.',Achievements:'You did it! Bubu and Dudu are celebrating.',Reports:'Look how much your little garden has grown.'};
$('mascot').alt='Bubu and Dudu: '+(stageCopy[page]||'spending time together');
if(!isEverydayTool&&page!=='Home'&&page!=='My Day'&&page!=='Everyday Tools'&&page!=='My Garden'&&page!=='Garden'&&page!=='Reminders')characterStage.append(mascot);if(page!=='Home')characterStage.append(el('p',stageCopy[page]||'Bubu and Dudu are here with you.'));
if(!isEverydayTool&&page!=='Home'&&page!=='Everyday Tools'&&!tabs.includes(page)){let back=btn('‹ Back',()=>go(dayToolReturn===page?'Everyday Tools':page==='Settings'?(journalSettingsReturn|| (settingsFromGarden?'My Garden':settingsFromDay?'My Day':'Home')):page==='Reminders'?reminderBack:page==='About'?'Home':Object.keys(groups).find(k=>groups[k].includes(page))||'Home'),'back');const nav=el('div',null,'internal-header');back.className='day-wood back';nav.append(back,el('div','The AlphaLifaLounge','day-wood day-brand'),btn('Home',()=>go('Home'),'day-wood tools-home'));$('content').append(nav,el('h1',page,'day-wood day-title internal-page-title'))}if(!isEverydayTool&&page!=='Home'&&page!=='My Day'&&page!=='Everyday Tools'&&page!=='My Garden'&&page!=='Garden'&&page!=='Reminders')$('content').append(characterStage);$('hero').querySelector('.landmarks')?.remove();document.body.dataset.page=page;document.body.dataset.tool=isEverydayTool?'yes':'no';document.body.dataset.mode=m;document.body.style.setProperty('--scene-tint',page==='Home'?'transparent':m==='Evening'?'#80508030':m==='Afternoon'?'#ffd88b18':'transparent');if(page==='Home'){
  const story=el('section',null,'home-story');
  story.setAttribute('aria-label','Bubu and Dudu walk from their cottage to the garden signboard');
  const storyTop=el('div',null,'story-top');
  story.append(storyTop);
  const timeWash=el('div',null,'home-time-wash');timeWash.setAttribute('aria-hidden','true');story.append(timeWash);

  const walkers=el('div',null,'story-walkers');
  const speech=el('div',null,'character-greeting');
  speech.append(el('strong',greeting(m)));
  const companionReaction=characterDailyReaction();speech.append(el('span',companionReaction.message|| (m==='Early Morning'?'The world is still quiet. Let’s wake up gently.':m==='Morning'?'Let’s make today lovely!':m==='Afternoon'?'Ready for a little adventure?':'You did well today. Let’s rest together!')));
  const walkerImg=el('img'); walkerImg.id='story-walk-cycle'; walkerImg.src='./assets/characters/bubu-dudu-walk-cycle.gif'; walkerImg.alt='Bubu and Dudu travelling together from their cottage';
  const walkerArt=el('div',null,'character-art-wrap');walkerArt.append(walkerImg);
  walkers.append(speech,walkerArt); story.append(walkers);
  const seasonBadge=el('div',null,'home-season-badge');const activeSeason=characterSeasons.find(x=>x.id===resolvedCharacterSeason());seasonBadge.textContent=(activeSeason?.emoji||'🌸')+' '+(activeSeason?.name||'Spring garden');

  const sign=el('nav',null,'garden-signpost');
  sign.setAttribute('aria-label','AlphaLifaLouge destinations');
  const signHeader=el('div',null,'signboard-header');
  signHeader.append(el('strong','The AlphaLifaLounge'));
  const signDate=el('div',null,'signboard-datetime');
  const dateLabel=new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  const timeLabel=new Date().toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
  signDate.textContent=dateLabel+' · '+timeLabel;
  signHeader.append(signDate,seasonBadge);
  sign.append(signHeader);
  const signItems=[['My Day','calendar-heart','My Day'],['My Garden','flower-2','My Garden'],['My Journal','book-open','Journal']];
  for(const [label,ico,target] of signItems){
    const b=btn('',()=>go(target),'signboard-link');
    const glyph=el('span',ico==='calendar-heart'?'▦':ico==='flower-2'?'✿':'▤','signboard-icon');
    b.append(glyph,el('span',label),el('span','›','signboard-arrow'));
    sign.append(b);
  }
  const settings=btn('⚙',()=>go('Settings'),'signboard-settings');
  const reminders=btn('🔔',()=>openReminders(),'signboard-settings signboard-bell');
  reminders.type='button';reminders.setAttribute('aria-label','Today’s reminders');reminders.title='Today’s reminders';
  let reminderPanel=null;
  function updateBell(){const n=homeReminders().length;reminders.textContent='🔔';if(n&&db.homeReminders!==false){const badge=el('span',String(Math.min(n,99)),'home-reminder-count');reminders.append(badge)}}
  function closeReminders(){if(reminderPanel){reminderPanel.remove();reminderPanel=null;reminders.setAttribute('aria-expanded','false');reminders.focus?.()}}
  function openReminders(){
   if(reminderPanel){closeReminders();return}
   reminderPanel=el('section',null,'home-reminders');reminderPanel.setAttribute('role','dialog');reminderPanel.setAttribute('aria-label','Today’s reminders');
   const heading=el('div',null,'home-reminders-head'),close=btn('✕',closeReminders,'home-reminders-close');close.setAttribute('aria-label','Close reminders');heading.append(el('h2','Today’s reminders'),close);reminderPanel.append(heading,btn('Reminder Center ›',openReminderCenter,'home-reminder-item reminder-center-link'));
   const items=homeReminders();
   if(!items.length)reminderPanel.append(el('p','You’re all caught up for today. ♡'));
   for(const item of items)reminderPanel.append(btn(item.label+' ›',()=>reminderOpen(item),'home-reminder-item'));
   reminderPanel.append(btn('Open My Day',()=>go('My Day'),'home-reminder-item'));
   reminderPanel.onkeydown=e=>{if(e.key==='Escape')closeReminders()};
   story.append(reminderPanel);reminders.setAttribute('aria-expanded','true');close.focus?.();
  }
  reminders.setAttribute('aria-expanded','false');updateBell();

  settings.type='button';settings.setAttribute('aria-label','Profile and settings');settings.title='Profile and settings';
  sign.append(reminders,settings);
  story.append(sign);
  const liveSpeech=speech.cloneNode(true);liveSpeech.className="phone-live-greeting";story.append(liveSpeech);
  $('content').append(story);
  // Let the CSS walking path finish naturally. Do not switch to an .arrived
  // position on a timer: that caused the visible teleport at the end of the walk.
  window.clearTimeout(window.homeWalkTimer);
  walkers.classList.remove('arrived');
  const desktopPath=[[23,50,.38],[26,60,.48],[34,70,.62],[39,78,.78],[43,87,.96],[46,92,1.16]];
  const phonePath=[[20,31,.15],[28,37,.21],[36,41,.28],[45,45,.36],[55,49,.44],[50,51,.49]];
  const phone=matchMedia('(max-width:600px) and (orientation:portrait)');
  let start=null, idleTimer=null, reactionTimer=null, settleTimer=null, idleIndex=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Idle scenes use the site's transparent loops plus the five user-supplied
  // transparent GIFs. The filenames are explicit to prevent broken suffixes.
  const idleAnimations={
    'early morning':[
      'sleeping_together_original.gif',
      'reference-relaxed-idle.gif',
      'reference-sweet-moment.gif'
    ],
    morning:[
      'morning-idle-transparent.gif',
      'reference-relaxed-idle.gif',
      'reference-sweet-moment.gif'
    ],
    afternoon:[
      'afternoon-idle-transparent.gif',
      'reference-playful-together.gif',
      'reference-happy-reaction.gif'
    ],
    evening:[
      'evening-idle-transparent.gif',
      'reference-affectionate-pose.gif',
      'reference-sweet-moment.gif'
    ]
  };
  function swapCharacterAnimation(filename){
    window.clearTimeout(window.homeIdleSwapTimer);
    walkerImg.style.transition='opacity .18s ease';
    walkerImg.style.opacity='0';
    window.homeIdleSwapTimer=window.setTimeout(()=>{
      if(!walkers.isConnected)return;
      walkerImg.src='./assets/characters/'+filename;
      requestAnimationFrame(()=>{walkerImg.style.opacity='1';});
    },180);
  }
  function playNextIdle(){
    if(!walkers.isConnected||!walkers.classList.contains('idle-active'))return;
    const choices=idleAnimations[m.toLowerCase()]||idleAnimations.afternoon;
    const sequence=companionReaction.animation?[companionReaction.animation,...choices]:choices;
    const filename=sequence[idleIndex%sequence.length];idleIndex++;
    swapCharacterAnimation(filename);
    idleTimer=window.setTimeout(playNextIdle,8000+Math.floor(Math.random()*3000));
  }
  function beginIdle(){
    if(idleTimer)clearTimeout(idleTimer);
    walkers.classList.remove('walking');
    walkers.classList.add('arriving','idle-active');
    if(settleTimer)clearTimeout(settleTimer);
    settleTimer=window.setTimeout(()=>walkers.classList.remove('arriving'),900);
    walkers.dataset.idleMode=m.toLowerCase();
    idleIndex=0;
    if(reduced.matches){walkerImg.src='./assets/characters/'+({'Early Morning':'reference-affectionate-pose-still.png',Morning:'reference-happy-reaction-still.png',Afternoon:'reference-playful-together-still.png',Evening:'reference-affectionate-pose-still.png'}[m]);return}
    playNextIdle();
  }
  function step(now){
    if(!walkers.isConnected)return;
    if(start===null)start=now;
    const path=phone.matches?phonePath:desktopPath;
    const rawT=(reduced.matches||db.skipHomeWalk===true)?1:Math.min(1,(now-start)/12000);
    const t=rawT*rawT*(3-2*rawT);
    const q=t*(path.length-1),i=Math.min(path.length-2,Math.floor(q)),f=q-i;
    const [x,y,z]=path[i].map((v,j)=>v+(path[i+1][j]-v)*f);
    const walkingSrc=phone.matches?'./assets/characters/phone-walk.webp':'./assets/characters/bubu-dudu-walk-cycle.gif';
    walkers.dataset.idleMode=m.toLowerCase();
    if(t<1){
      if(walkerImg.getAttribute('src')!==walkingSrc)walkerImg.src=walkingSrc;
      walkers.classList.remove('idle-active','arriving');
      walkers.classList.add('walking');
    }else if(!walkers.classList.contains('idle-active')){
      walkers.classList.remove('walking');
      beginIdle();
    }
    if(phone.matches){
      story.classList.add('phone-intro');
      story.classList.toggle('phone-arrived',t===1);
      walkers.style.visibility='visible';
    }else{
      story.classList.remove('phone-intro');
      walkers.style.visibility='visible';
    }
    walkers.style.setProperty('left',x+'%','important');
    walkers.style.setProperty('top',y+'%','important');
    walkers.style.setProperty('transform','translate(-50%,-100%)','important');
    walkerArt.style.setProperty('width',(z*100)+'%','important');walkerImg.style.setProperty('width','100%','important');
    if(t<1)requestAnimationFrame(step);
  }
  walkerImg.tabIndex=0;walkerImg.setAttribute('role','button');walkerImg.setAttribute('aria-label','Say hello to Bubu and Dudu');
  function react(){
    if(!walkers.classList.contains('idle-active')||reduced.matches)return;
    if(idleTimer)clearTimeout(idleTimer);
    if(reactionTimer)clearTimeout(reactionTimer);
    walkers.classList.remove('idle-react');void walkerImg.offsetWidth;walkers.classList.add('idle-react');
    swapCharacterAnimation('reference-happy-reaction.gif');
    const heart=el('span','♡','idle-heart');walkers.append(heart);
    reactionTimer=window.setTimeout(()=>{
      heart.remove();walkers.classList.remove('idle-react');playNextIdle();
    },2400);
  }
  walkerImg.addEventListener('click',react);
  walkerImg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();react();}});
  requestAnimationFrame(step);
  const onPhoneChange=()=>{
    if(walkers.isConnected){
      if(idleTimer)clearTimeout(idleTimer);
      walkers.classList.remove('idle-active');
      start=null;requestAnimationFrame(step);
    }
  };
  phone.addEventListener?.('change',onPhoneChange);
  homeCleanup=()=>{phone.removeEventListener?.('change',onPhoneChange);clearTimeout(idleTimer);clearTimeout(reactionTimer);clearTimeout(settleTimer);window.clearTimeout(window.homeIdleSwapTimer);};
  const clockTick=()=>{updateBell();signDate.textContent=new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})+' · '+new Date().toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});};
  window.clearInterval(window.homeClockTimer);window.homeClockTimer=window.setInterval(()=>{clockTick();if(widgets.agenda&&next.isConnected)updateNext()},30000);
}else if(page==='My Garden'||page==='Garden'){renderGarden(m)}else if(page==='My Day'){renderMyDay(m)}else if(page==='Everyday Tools'){renderEverydayTools(m)}else if(groups[page]){if(page==='Journal')add('Journal',[['Title','text'],['Your reflection','textarea']]);groups[page].forEach(p=>{let c=card(p);let descriptions={Habits:'Build good habits, little by little.',Goals:'Dream it. Plan it. Achieve it.',Wellness:'Make time for yourself.',Finance:'Care for your finances.',Savings:'Grow your savings.',Bible:'Read and reflect.',Tasks:'Small tasks, big changes.',Calendar:'Keep track of special days.',Schedules:'Find your daily rhythm.',Focus:'A quiet moment to concentrate.',Notes:'Capture your ideas.',Mood:'Check in with yourself.',Memories:'Cherish little moments.',Settings:'Make this garden yours.'};c.append(el('p',descriptions[p]||'Explore '+p.toLowerCase()+' ›','hint'));linkCard(c,p)})}else if(page==='Tasks'){renderTasks()}else if(page==='Habits'){renderHabits()}else if(page==='Goals'){renderGoals()}else if(page==='Planner'){renderPlanner()}else if(page==='Calendar'){renderCalendar()}else if(page==='Schedules'){renderSchedules()}else if(page==='Focus'){renderFocus()}else if(page==='Finance'){renderFinance()}else if(page==='Savings'){renderSavings()}else if(page==='Debt Tracker'){renderDebt()}else if(page==='Wellness'){renderWellness()}else if(page==='Reminders'){renderReminders()}else if(page==='Settings'){
  const profile=card('Your profile',true),f=el('form',null,'profile-form');
  profile.append(el('strong','AlphaLifaLounge · V3.2.0','app-release'),btn('My Growth',()=>go('My Progress')));
  const nameLabel=el('label','Nickname');nameLabel.htmlFor='nickname';
  const name=el('input');name.id='nickname';name.type='text';name.maxLength=24;name.placeholder='e.g. Sky';name.value=nickname();name.autocomplete='nickname';
  const modeLabel=el('label','Garden mode');modeLabel.htmlFor='garden-mode';
  const select=el('select');select.id='garden-mode';for(const v of validModes)select.append(el('option',v));select.value=mode;
  const status=el('p',null,'profile-status');status.setAttribute('role','status');
  const preview=el('p',greeting(timeMode()),'home-greeting-preview');preview.setAttribute('aria-live','polite');
  const previewTick=()=>{const h=new Date().getHours(),phase=select.value==='Auto'?(h>=0&&h<5?'Early Morning':h>=5&&h<12?'Morning':h>=12&&h<18?'Afternoon':'Evening'):select.value;preview.textContent='Good '+phase.toLowerCase()+(name.value.trim()?', '+name.value.trim().slice(0,24):'')+'! ♡'};
  name.oninput=previewTick;select.onchange=previewTick;
  const skip=el('input');skip.type='checkbox';skip.checked=db.skipHomeWalk===true;
  const skipLabel=el('label',null,'home-pref');skipLabel.append(skip,el('span','Skip the walking introduction'));
  const notify=el('input');notify.type='checkbox';notify.checked=db.homeReminders!==false;
  const notifyLabel=el('label',null,'home-pref');notifyLabel.append(notify,el('span','Show reminder counts on Home and My Day'));
  f.append(nameLabel,name,el('p','Bubu and Dudu will greet you by this name. Leave blank for a general greeting.','hint'),modeLabel,select,el('p','Auto follows your device’s local time, including a gentle Early Morning greeting from midnight to 4:59 AM.','hint'),preview,skipLabel,notifyLabel);
  const themeLabel=el('label','Garden accent theme');themeLabel.htmlFor='garden-theme';
  const themeSelect=el('select');themeSelect.id='garden-theme';for(const v of gardenThemes)themeSelect.append(el('option',v));themeSelect.value=gardenThemes.includes(db.gardenTheme)?db.gardenTheme:'Spring';
  const sizeLabel=el('label','Text size');sizeLabel.htmlFor='garden-text-size';
  const sizeSelect=el('select');sizeSelect.id='garden-text-size';for(const v of textSizes)sizeSelect.append(el('option',v));sizeSelect.value=textSizes.includes(db.textSize)?db.textSize:'Comfortable';
  const motion=el('input');motion.type='checkbox';motion.checked=db.reduceMotion===true;
  const motionLabel=el('label',null,'home-pref');motionLabel.append(motion,el('span','Reduce decorative interface motion'));
  const motionHint=el('p','This reduces CSS transitions and decorative effects. Animated character GIFs may continue.','hint');
  const widgetTitle=el('h3','My Day dashboard widgets');
  const widgetHint=el('p','Choose which sections appear on My Day. Hidden sections keep their saved information.','hint');
  const widgetFields=el('div',null,'personal-widget-options');
  const widgetInputs={};
  const widgetNames={routine:'Daily routine',goals:'Today’s goals',progress:'My progress',agenda:'Today’s agenda',picnic:'Bubu and Dudu picnic'};
  const currentWidgets=dashboardWidgetState();
  for(const [key,labelText] of Object.entries(widgetNames)){
    const input=el('input');input.type='checkbox';input.checked=currentWidgets[key];widgetInputs[key]=input;
    const label=el('label',null,'home-pref');label.append(input,el('span',labelText));widgetFields.append(label);
  }
  f.append(themeLabel,themeSelect,sizeLabel,sizeSelect,motionLabel,motionHint,widgetTitle,widgetHint,widgetFields);
  const submit=el('button','Save settings','primary');submit.type='submit';f.append(submit,status);
  f.onsubmit=e=>{e.preventDefault();const prev=JSON.stringify(db),oldMode=mode;db.nickname=name.value.trim().slice(0,24);mode=validModes.includes(select.value)?select.value:'Auto';db.mode=mode;db.skipHomeWalk=skip.checked;db.homeReminders=notify.checked;db.gardenTheme=gardenThemes.includes(themeSelect.value)?themeSelect.value:'Spring';db.textSize=textSizes.includes(sizeSelect.value)?sizeSelect.value:'Comfortable';db.reduceMotion=motion.checked;db.dashboardWidgets=Object.fromEntries(Object.entries(widgetInputs).map(([k,v])=>[k,v.checked]));try{save();render();$('profile-saved').textContent='Settings saved.'}catch{db=JSON.parse(prev);mode=oldMode;status.textContent='Unable to save settings. Your previous settings were kept.'}};
  status.id='profile-saved';profile.append(f);
  const security=card('Privacy & app lock',true);
  security.append(el('p','Add a 6-digit PIN to help prevent casual access when someone opens AlphaLifaLounge on this device. The PIN is stored as a salted PBKDF2 hash. Your app records remain in browser storage and are not encrypted by this lock.','hint'));
  const securityForm=el('form',null,'privacy-settings-form'),pinField=el('input'),confirmField=el('input'),timeoutSelect=el('select');
  pinField.type=confirmField.type='password';pinField.inputMode=confirmField.inputMode='numeric';pinField.pattern=confirmField.pattern='[0-9]{6}';pinField.minLength=confirmField.minLength=6;pinField.maxLength=confirmField.maxLength=6;pinField.required=true;confirmField.required=true;pinField.autocomplete='new-password';confirmField.autocomplete='new-password';pinField.placeholder=confirmField.placeholder='6 digits';
  pinField.setAttribute('aria-label','New six digit PIN');confirmField.setAttribute('aria-label','Confirm six digit PIN');
  function securityField(label,input){const wrap=el('label',null,'task-field');wrap.append(el('span',label),input);return wrap}
  securityForm.append(securityField(privacyHasPin()?'New PIN':'Create a 6-digit PIN',pinField),securityField('Confirm PIN',confirmField));
  const config=privacyConfig(),timeoutLabel=el('label',null,'task-field');timeoutLabel.append(el('span','Automatically lock after inactivity'));
  for(const minutes of [1,5,10,15,30]){const o=el('option',minutes+' minutes');o.value=String(minutes);timeoutSelect.append(o)}
  timeoutSelect.value=String(config?.timeoutMinutes||5);timeoutSelect.disabled=!config;timeoutLabel.append(timeoutSelect);securityForm.append(timeoutLabel);
  const securityStatus=el('p',config?'App PIN is enabled on this device.':'App PIN is currently disabled.','profile-status');securityStatus.setAttribute('role','status');
  const savePin=el('button',config?'Update app PIN':'Enable app PIN','primary');savePin.type='submit';securityForm.append(savePin);
  securityForm.onsubmit=async event=>{
   event.preventDefault();
   if(pinField.value!==confirmField.value){securityStatus.textContent='The PIN entries do not match.';return}
   savePin.disabled=true;securityStatus.textContent='Setting up secure PIN storage…';
   try{await privacyCreatePin(pinField.value,timeoutSelect.value);pinField.value='';confirmField.value='';render();return}
   catch(error){securityStatus.textContent=error.message||'Could not set up the app PIN.'}
   finally{savePin.disabled=false}
  };
  timeoutSelect.onchange=()=>{try{privacySetTimeout(timeoutSelect.value);securityStatus.textContent='Automatic lock time updated.'}catch{securityStatus.textContent='Could not update the lock time.'}};
  security.append(securityForm,securityStatus);
  if(config){
   const securityActions=el('div',null,'privacy-security-actions');
   securityActions.append(btn('Lock now',privacyLockNow,'secondary'),btn('Disable app PIN',()=>{
    if(!confirm('Disable the app PIN on this device? Your app records will remain.'))return;
    try{privacyDisablePin();securityStatus.textContent='App PIN disabled.';render()}catch{securityStatus.textContent='Could not disable the app PIN.'}
   },'secondary'));
   security.append(securityActions);
  }
  security.append(el('p','Private Memories uses this PIN for a second check when opening the private folder. Device biometrics are not included in this browser-only release. For stronger protection, use your phone or computer screen lock.','hint'));
  const notifications=card('Reminders & notifications',true);notifications.append(btn('Open Reminder Center',()=>{reminderBack='Settings';reminderView='Today';reminderPrefsOpen=true;reminderMessage='';go('Reminders')},'primary'));

  const cloudCard=card('Cloud Sync & Cross-Device Backup',true);
  cloudCard.append(el('p','Keep a private copy of your AlphaLifaLounge data in your own Supabase project and sync it across devices. Your local copy continues working even when you are offline.','hint'));
  const cloudConfig=cloudReadConfig();
  const cloudConfigForm=el('form',null,'cloud-config-form');
  const cloudUrl=el('input');cloudUrl.type='url';cloudUrl.placeholder='https://your-project.supabase.co';cloudUrl.autocomplete='url';cloudUrl.value=cloudConfig?.url||'';
  const cloudKey=el('input');cloudKey.type='password';cloudKey.placeholder='Supabase publishable / anon key';cloudKey.autocomplete='off';cloudKey.value=cloudConfig?.key||'';
  const cloudField=(label,input)=>{const wrap=el('label',null,'task-field');wrap.append(el('span',label),input);return wrap};
  cloudConfigForm.append(cloudField('Supabase Project URL',cloudUrl),cloudField('Supabase publishable / anon key',cloudKey));
  const saveCloudConfig=el('button','Save cloud connection','primary');saveCloudConfig.type='submit';cloudConfigForm.append(saveCloudConfig);
  cloudConfigForm.onsubmit=async event=>{
   event.preventDefault();
   const url=cloudUrl.value.trim().replace(/\/+$/,''),key=cloudKey.value.trim();
   try{const parsed=new URL(url);if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.supabase.co'))throw Error()}
   catch{cloudSetStatus('Enter a valid HTTPS Supabase project URL.');return}
   if(key.length<20){cloudSetStatus('Enter your Supabase publishable/anon key.');return}
   try{
    localStorage.setItem(cloudConfigKey,JSON.stringify({url,key}));
    cloudClient=null;cloudClientConfig='';cloudUser=null;cloudPendingRemote=null;
    const {user}=await cloudEnsureClient();
    cloudSetStatus(user?'Cloud connection saved. Signed in as '+user.email+'.':'Cloud connection saved. Sign in or create your account below.');
   }catch(error){cloudSetStatus(error.message||'Could not save cloud connection.')}
  };
  cloudCard.append(cloudConfigForm);
  const authForm=el('form',null,'cloud-auth-form'),email=el('input'),password=el('input');
  email.type='email';email.placeholder='you@example.com';email.autocomplete='email';email.required=true;
  password.type='password';password.placeholder='At least 8 characters';password.autocomplete='current-password';password.minLength=8;password.required=true;
  authForm.append(cloudField('Email address',email),cloudField('Password',password));
  const authActions=el('div',null,'cloud-action-row');
  const signIn=el('button','Sign in','primary');signIn.type='submit';
  const signUp=btn('Create account',async()=>{
   if(!cloudConfig){cloudSetStatus('Save your Supabase connection settings first.');return}
   if(!email.value.trim()||password.value.length<8){cloudSetStatus('Enter a valid email and a password with at least 8 characters.');return}
   try{await cloudSignUp(email.value.trim(),password.value)}catch(error){cloudSetStatus(error.message||'Could not create account.')}
  },'secondary');signUp.type='button';
  authActions.append(signIn,signUp);authForm.append(authActions);
  authForm.onsubmit=async event=>{
   event.preventDefault();
   try{await cloudSignIn(email.value.trim(),password.value)}catch(error){cloudSetStatus(error.message||'Sign-in failed.')}
  };
  cloudCard.append(authForm);
  const cloudStatus=el('p',cloudUser?'Signed in as '+cloudUser.email+'.':cloudConfig?'Cloud connection settings saved. Sign in to begin syncing.':cloudStatusText,'cloud-sync-status');cloudStatus.setAttribute('role','status');cloudStatus.setAttribute('aria-live','polite');cloudStatusNode=cloudStatus;cloudCard.append(cloudStatus);
  const syncActions=el('div',null,'cloud-action-row');
  syncActions.append(btn('Sync now',()=>cloudSyncNow(false),'primary'));
  syncActions.append(btn('Download cloud copy',cloudUseRemote,'secondary'));
  syncActions.append(btn('Upload this device',cloudUploadThisDevice,'secondary'));
  syncActions.append(btn('Sign out',async()=>{try{await cloudSignOut()}catch(error){cloudSetStatus(error.message||'Sign out failed.')}},'secondary'));
  cloudCard.append(syncActions);
  cloudCard.append(el('p','Conflict protection: if both this device and the cloud changed since the last sync, the app pauses and asks you to choose which copy to keep. Uploading replaces the cloud copy; downloading replaces this device’s app data after confirmation.','hint'));
  cloudCard.append(el('p','Privacy: Supabase row-level security restricts each account to its own data. Data is sent over HTTPS and protected by Supabase access controls, but this is not end-to-end encryption. Your app PIN is device-local and is not uploaded.','hint'));
  cloudCard.append(el('p','Reset all app data clears this device’s records and its saved cloud connection settings, but it does not delete the backup stored in Supabase. Manage or delete that cloud row from your own Supabase project dashboard.','hint'));

  let c=card('Your data & offline access',true);
  c.append(el('p','Your local copy stays on this device. Optional cloud sync can keep a separate copy in your Supabase project. Export a backup before clearing site data or changing devices.','hint'));
  const storageSummary=el('div',null,'storage-summary');
  const dataBytes=localDataBytes();
  const prettyBytes=n=>n<1024?Math.round(n)+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
  storageSummary.append(el('div','Saved app data · '+prettyBytes(dataBytes),'storage-line'));
  storageSummary.append(el('div','Offline Bible chapters · '+bibleOfflineCount(),'storage-line'));
  const connection=el('div',navigator.onLine?'Connection · Online':'Connection · Offline','storage-line');
  connection.className='storage-line connection-status';storageSummary.append(connection);
  c.append(storageSummary);
  if(navigator.storage?.estimate){
    const quotaLine=el('div','Checking browser storage…','storage-line');
    storageSummary.append(quotaLine);
    navigator.storage.estimate().then(info=>{
      if(!quotaLine.isConnected)return;
      quotaLine.textContent='Browser storage · '+prettyBytes(info.usage||0)+' used of '+prettyBytes(info.quota||0)+' available estimate';
    }).catch(()=>{quotaLine.textContent='Browser storage estimate unavailable.'});
  }
  const dataStatus=el('p',null,'profile-status');dataStatus.setAttribute('role','status');
  const autoAvailable=(()=>{try{return Boolean(localStorage.getItem(autoBackupKey))}catch{return false}})();
  const autoMeta=(()=>{try{const v=JSON.parse(localStorage.getItem(autoBackupKey)||'null');return v?.savedAt?new Date(v.savedAt).toLocaleString():''}catch{return ''}})();
  storageSummary.append(el('div','Automatic snapshot · '+(autoAvailable?'Available'+(autoMeta?' · '+autoMeta:''):'Not available yet'),'storage-line'));
  const persistButton=btn('Request protected browser storage',async()=>{
    if(!navigator.storage?.persist){dataStatus.textContent='This browser does not offer protected storage requests.';return}
    try{const granted=await navigator.storage.persist();dataStatus.textContent=granted?'Browser storage protection was granted.':'The browser did not grant protected storage. Continue exporting backups regularly.'}
    catch{dataStatus.textContent='Could not request protected storage in this browser.'}
  },'secondary');
  c.append(persistButton);
  const autoButton=btn('Restore last automatic backup',()=>{
    if(!autoAvailable)return;
    if(!confirm('Replace current browser data with the last automatic backup? Export your current data first if needed.'))return;
    try{restoreAutomaticBackup();}catch(e){dataStatus.textContent=e.message||'Automatic restore failed.'}
  },'secondary');
  autoButton.disabled=!autoAvailable;
  c.append(autoButton);
  const onlineUpdate=()=>{connection.textContent=navigator.onLine?'Connection · Online':'Connection · Offline'};
  window.addEventListener('online',onlineUpdate,{once:true});window.addEventListener('offline',onlineUpdate,{once:true});
  c.append(btn('Export backup',()=>{try{let a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'AlphaLifaLounge-backup',version:1,exportedAt:new Date().toISOString(),data:db})],{type:'application/json'}));a.download='AlphaLifaLounge-backup-'+dateKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);dataStatus.textContent='Backup prepared.'}catch{dataStatus.textContent='Could not export backup.'}},'primary'));
  const label=el('label','Restore backup');label.htmlFor='restore-backup';
  let i=el('input');i.id='restore-backup';i.type='file';i.accept='.json,application/json';i.onchange=async()=>{if(!i.files?.[0])return;try{if(i.files[0].size>25*1024*1024)throw Error('Backup is too large.');const x=validateBackup(JSON.parse(await i.files[0].text()));const entryCount=[...groups['My Day'],...groups.Journal,'Journal'].reduce((n,k)=>n+(Array.isArray(x[k])?x[k].length:0),0);
 if(!confirm('Replace all local data with this backup?\nProfile: '+(x.nickname||'No nickname')+'\nSaved entries: '+entryCount+'\nExport your current data first if needed.'))return;const prev=db,oldMode=mode;db=x;mode=savedMode();try{save()}catch{db=prev;mode=oldMode;throw Error('Restore failed: storage is full or unavailable. Existing data was kept.')}render();$('restore-status').textContent='Backup restored.'}catch(e){dataStatus.textContent=e.message||'Invalid backup.'}finally{i.value=''}};
  dataStatus.id='restore-status';c.append(label,i,dataStatus);
  const resetBox=el('section',null,'reset-data-panel');
  resetBox.append(el('h3','Reset all app information'));
  resetBox.append(el('p','This permanently clears your saved tasks, habits, goals, plans, calendar events, schedules, finance records and transfers, savings, debts, wellness check-ins, journal entries, memories, Bible progress, garden progress, reminders and personalization settings. It also removes the automatic backup and cached Bible chapters. The website, logo and animations will remain installed. Export a backup first if you may need your information later.','hint'));
  const resetButton=btn('Reset all app data',()=>{
    if(!confirm('Reset ALL AlphaLifaLounge information on this device? This includes every page and the Finance transfer records. This cannot be undone unless you have a backup.'))return;
    const confirmation=prompt('Type RESET to permanently erase all AlphaLifaLounge information on this device.');
    if(confirmation!=='RESET'){dataStatus.textContent='Reset cancelled. No information was changed.';return}
    try{
      const removeKeys=[];
      for(let n=localStorage.length-1;n>=0;n--){
        const key=localStorage.key(n);
        if(key==='alpha-garden'||key.startsWith('alpha-garden-')||key.startsWith('alpha-bible-')||key.startsWith('alpha-ph-'))removeKeys.push(key);
      }
      for(const key of removeKeys)localStorage.removeItem(key);
      dataStatus.textContent='All app information has been reset. Reloading a fresh AlphaLifaLounge…';
      window.location.reload();
    }catch{
      dataStatus.textContent='The reset could not be completed. Please check browser storage permissions and try again.';
    }
  },'reset-data-button');
  resetButton.setAttribute('aria-label','Reset all AlphaLifaLounge information on this device');
  resetBox.append(resetButton);
  c.append(resetBox);
}else if(page==='Reports'){renderInsightsReports()}else if(page==='Achievements'){gardenSyncRewards();const g=gardenState(),blooms=gardenLifetime(g),collected=gardenHarvested(g);try{save()}catch{}const c=card('Garden achievements',true);
 for(const [label,value,target] of [['First seed earned',g.earned,1],['First flower bloomed',blooms,1],['First flower collected',collected,1],['Decorate the garden',g.unlocked.length,2],['All three flower varieties bloomed',Object.keys(gardenFlowers).filter(id=>g.harvested[id]>0||g.plots.some(p=>p&&p.type===id&&p.stage===3)).length,3],['Ten lifetime blooms',blooms,10]]){const r=el('div',null,'garden-inventory-row');r.append(el('span',(value>=target?'✓ ':'○ ')+label),el('strong',Math.min(value,target)+' / '+target));c.append(r)}
}else if(page==='About'){card('AlphaLifaLounge V3.2.0').append(el('p','Learn. Live. Plan. Grow. Your little living garden.'))}else{const c=card('Page unavailable',true);c.append(btn('Return Home',()=>go('Home'),'primary'))}if(isEverydayTool)decorateToolPage(page,m)}$('brand').onclick=()=>go('Home');$('brand').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go('Home')}};$('mascot').onclick=()=>setCharacter($('mascot'),'goal_celebration');focusFinish();focusEnsureInterval();render();setInterval(()=>{if(mode==='Auto'&&document.body.dataset.mode!==timeMode()&&(page==='Home'&&!document.querySelector?.('.home-reminders')||page==='My Day'&&!document.querySelector('dialog[open]')&&!dayEditing&&!dayDraft&&!document.querySelector?.('.day-reminders')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)))render()},30000);if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(console.warn);
if(location.hash==='#reminders'){try{history.replaceState(null,'',location.pathname+location.search)}catch{}openReminderCenter()}
if(navigator.serviceWorker?.addEventListener)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='alpha-open-reminders')openReminderCenter()});
setInterval(()=>void reminderTick(),30000);document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)void reminderTick()});void reminderTick();

function cozyIcon(tool){
 const wrap=el('span',null,'cozy-icon');wrap.setAttribute('aria-hidden','true');
 const icons={
 Tasks:'<rect x="13" y="11" width="38" height="47" rx="6" fill="#ffc15c"/><rect x="18" y="16" width="28" height="37" rx="3" fill="#fffbea"/><rect x="24" y="6" width="16" height="13" rx="5" fill="#ffa642"/><path d="M22 29l3 3 5-7m-8 17 3 3 5-7" stroke="#749829"/><path d="M35 30h6m-6 13h6"/>',
 Calendar:'<rect x="7" y="13" width="50" height="42" rx="8" fill="#fff9da"/><path d="M7 27v-5q0-9 9-9h32q9 0 9 9v5Z" fill="#ff9182"/><path d="M20 7v12M44 7v12M17 36h5m8 0h5m8 0h4M17 45h5m8 0h5"/><path fill="#b4d755" d="M38 55q0-17 21-16-1 21-21 16Z"/>',
 Finance:'<path fill="#ff9899" d="M16 21q-25 35 5 35h22q30 0 5-35Z"/><path stroke="#eda52e" stroke-width="6" d="M11 25q2-12 14-12h14q12 0 14 12"/><g fill="#ffcf55"><circle cx="26" cy="10" r="5"/><circle cx="38" cy="10" r="5"/></g><path stroke="#fff9df" stroke-width="6" d="M32 31v14m-7-7h14"/>',
 Planner:'<g transform="rotate(10 32 32)"><rect x="14" y="8" width="39" height="49" rx="6" fill="#d6a8ed"/><path d="M9 17h11M9 27h11M9 37h11M9 47h11M53 19h5v9h-5m0 5h5v9h-5" fill="#ffca59"/><path d="M29 24h15M29 32h11M29 40h13" stroke="#fff5dd"/></g>',
 Schedules:'<path d="M19 50l-5 7m31-7 5 7M9 24Q0 8 20 7L26 12M55 24Q64 8 44 7L38 12" fill="#ffbd4d"/><circle cx="32" cy="33" r="23" fill="#ff9695"/><circle cx="32" cy="33" r="17" fill="#fffae4"/><path d="M32 22v12l8 4"/>',
 Focus:'<circle cx="29" cy="35" r="25" fill="#fa8684"/><circle cx="29" cy="35" r="17" fill="#fff6d9"/><circle cx="29" cy="35" r="8" fill="#fa8684"/><path d="M29 35L48 16V9l8-6v8h6l-6 7h-9" fill="#f3bf48"/>',
 Habits:'<path d="M32 50V27Q10 31 8 8q22-1 24 19 5-21 25-20-2 23-25 20" fill="#aad854"/><path d="M6 56q1-12 13-12 12-18 24 0 13-2 15 12Z" fill="#d8945f"/>',
 Goals:'<path d="M32 29V5l21 6-21 6" fill="#ff776b"/><path d="M4 55l15-24 7 8 9-17 24 33Z" fill="#85bded"/><path d="M26 39l9-17 12 17-9-5-5 5-3-4Z" fill="white"/><path d="M4 55q15-17 32 0 13-12 23 0Z" fill="#bdda56"/>',
 Wellness:'<path d="M32 56Q-8 31 10 13q11-9 22 3 12-13 23-2 15 17-23 42Z" fill="#ff887f"/><path d="M15 31h10l5-10 6 20 5-10h9" stroke="white"/>',
 Savings:'<circle cx="32" cy="14" r="11" fill="#ffcf4f"/><path d="M12 31V17l12 6q29-6 31 15l4-5-4 7-5 16h-8l-2-5H26l-2 5h-8l-1-7Q2 45 12 31Z" fill="#ffa7ab"/><ellipse cx="14" cy="41" rx="10" ry="7" fill="#ff858f"/><path d="M11 41v1m6-1v1m5-11v1m9-4h10"/>',
 'Debt Tracker':'<path d="M13 8h38v49l-6-5-7 5-6-5-6 5-7-5-6 5Z" fill="#fff6d6"/><path d="M28 30V15h6a5 5 0 0 1 0 10h-6m-4-5h19M21 36h22m-22 8h15"/>'
 };
 wrap.innerHTML='<svg viewBox="0 0 64 64" stroke="#693b21" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none">'+icons[tool]+'</svg>';
 return wrap
}

// V3.2.0. These views share the original record editors and commit handlers.
function bloomIcon(title,kind){
 const icon=el('span',null,'bloom-icon');icon.setAttribute('aria-hidden','true');
 const match=[[/water.*plant|garden|plant/i,'🌱'],[/book|study|read|review|class/i,'📚'],[/water|drink/i,'💧'],[/walk|hike|trail/i,'⛰️'],[/stretch|yoga/i,'🧘'],[/bed|sleep/i,'🛏️'],[/run|workout|exercise/i,'👟'],[/journal|write/i,'📔'],[/money|sav(e|ing)/i,'🐷'],[/clean/i,'🧹']].find(([re])=>re.test(title));
 if(kind==='Trophy')icon.textContent='🏅';
 else if(match)icon.textContent=match[1];
 else icon.append(cozyIcon(kind));
 return icon
}
function bloomOptions(row,head,actions,title){
 const toggle=btn('•••',()=>{actions.hidden=!actions.hidden;toggle.setAttribute('aria-expanded',String(!actions.hidden))},'bloom-more');
 toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Options for '+title);
 actions.hidden=true;head.append(toggle);row.append(actions)
}
function bloomPage(p,root,dashboard,scene,banner,stats,cards){
 const [editor,panel]=cards,today=dateKey(),tasks=p==='Tasks',habits=p==='Habits',noun=tasks?'task':habits?'habit':'goal';
 const rows=tasks?list(p).filter(t=>taskMatches(t,'Today',today)):habits?habitDueList(today):list(p);
 const count=rows.filter(x=>habits?habitChecked(x,today):x.done).length;
 dashboard.classList.add('cozy');dashboard.classList.add('bloom');
 stats.replaceChildren(el('h2',tasks?'Today’s progress':habits?'Today’s habits':'My progress','cozy-head'));
 if(tasks||habits){
  const bar=el('progress');bar.max=rows.length||1;bar.value=count;bar.setAttribute('aria-label','Completed today');
  stats.append(el('strong',count+' of '+rows.length+' done'),bar)
 }else stats.append(el('strong','🌱 '+(rows.length-count)+' Active'),el('strong','🏆 '+count+' Achieved'));
 const stack=el('div',null,'feature-panels bloom-stack');
 const filters=panel.querySelector('.task-filters');
 if(!habits){
  const more=el('div',null,'bloom-extra'),primary=tasks?['Today','Upcoming','Completed']:['All','Active','Achieved'];
  const filter=tasks?taskFilter:goalFilter;
  const buttons=Array.from(filters.children);
  for(const b of buttons){
   const label=b.textContent.split(' (')[0];
   if(!primary.includes(label))more.append(b);else b.textContent=label
  }
  more.hidden=primary.includes(filter);
  const toggle=btn('☷',()=>{more.hidden=!more.hidden;toggle.setAttribute('aria-expanded',String(!more.hidden))},'bloom-filter');
  toggle.setAttribute('aria-label','More filters');toggle.setAttribute('aria-expanded',String(!more.hidden));
  filters.append(toggle,more)
 }
 stack.append(filters);panel.firstChild.remove();panel.className='bloom-records';
 const editing=tasks?taskEdit:habits?habitEdit:goalEdit;
 const show=editing||newEntryPage===p;
 const msg=editor.querySelector('.task-status');
 if(msg&&!show)stack.append(msg);
 const add=btn('＋ Add '+noun,()=>{
  newEntryPage=p;
  if(tasks){taskMessage='';taskDraft=null}
  else if(habits){habitMessage='';habitDraft=null}
  else{goalMessage='';goalDraft=null}
  render()
 },'bloom-add');
 stack.append(panel,add);scene.append(stack);dashboard.append(scene);root.replaceChildren(dashboard);
 if(!show)return;
 const dialog=el('dialog',null,'bloom-dialog');
 dialog.setAttribute('aria-label',(editing?'Edit ':'Add ')+noun);
 function dismiss(){
  newEntryPage='';
  if(tasks){taskEdit=taskDraft=null;taskMessage=''}
  else if(habits){habitEdit=habitDraft=null;habitMessage=''}
  else{goalEdit=goalDraft=null;goalMessage=''}
  render()
 }
 dialog.oncancel=e=>{e.preventDefault();dismiss()};
 const close=btn('×',dismiss,'bloom-close');close.setAttribute('aria-label','Close editor');
 editor.prepend(close);dialog.append(editor);stack.append(dialog);
 if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
}

// My Organizer uses the existing agenda, recurrence and calendar data.
function organizerTime(value){
 if(!scheduleTimeValid(value))return value;
 const [h,m]=value.split(':');
 return (Number(h)%12||12)+':'+m+(Number(h)<12?' AM':' PM')
}
function organizerRange(item){
 const from=scheduleStart(item);
 return from?organizerTime(from)+(item.scheduleEnd?' – '+organizerTime(item.scheduleEnd):''):'Anytime'
}
function organizerIcon(kind,name){
 const icon=el('span',null,'org-icon');icon.setAttribute('aria-hidden','true');
 const choice=[[/birthday/i,'🎂'],[/walk|run|jog/i,'👟'],[/lunch|dinner|breakfast/i,'🍲'],[/study|read|class/i,'📚'],[/review|notes/i,'📝'],[/meeting/i,'💬']];
 icon.textContent=choice.find(([r])=>r.test(name))?.[1]||({Schedule:'⏰',Task:'📋',Plan:'📒',Event:'📅',Holiday:'🇵🇭',Goal:'🎯',Habit:'🌱',Debt:'🧾',Savings:'🐷'})[kind]||'📅';
 return icon
}
function organizerReset(p){
 newEntryPage='';
 if(p==='Calendar'){calendarEdit=calendarDraft=null;calendarMessage=''}
 if(p==='Planner'){plannerEdit=plannerDraft=null;plannerMessage=''}
 if(p==='Schedules'){scheduleEdit=scheduleDraft=null;scheduleMessage=''}
}
function organizerSwitch(target,key){
 if(!validCalendarDate(key))return;
 const back=page==='Calendar'?calendarBack:page==='Planner'?plannerBack:scheduleBack;
 const origin=organizerPages.includes(back)?'Everyday Tools':back;
 organizerReset(page);organizerReset(target);
 calendarDate=plannerDate=scheduleDate=key;
 calendarBack=plannerBack=scheduleBack=origin;
 calendarFilter='All entries';
 page=target;render();window.scrollTo(0,0)
}
function organizerPage(p,root,dashboard,scene,banner,stats,cards){
 const cal=p==='Calendar',plan=p==='Planner',key=cal?calendarDate:plan?plannerDate:scheduleDate;
 const editing=cal?calendarEdit:plan?plannerEdit:scheduleEdit;
 const noun=cal?'event':plan?'plan':'activity';
 const editor=cards[cal?3:plan?0:1],agenda=cards[cal?2:plan?1:0];
 dashboard.classList.add('cozy');dashboard.classList.add('organizer');
 const tabs=el('nav',null,'org-tabs day-paper');tabs.setAttribute('aria-label','My Organizer');
 for(const name of organizerPages){
  const t=btn('',()=>{if(name!==p)organizerSwitch(name,key)},'org-tab');
  t.setAttribute('aria-label',name);t.setAttribute('aria-pressed',String(name===p));
  t.append(cozyIcon(name),el('span',name));tabs.append(t)
 }
 const stack=el('div',null,'feature-panels org-stack');
 scene.append(tabs,stack);
 const add=btn('＋ Add '+noun,()=>{organizerReset(p);newEntryPage=p;render()},'org-add');
 const show=editing||newEntryPage===p;
 const msg=editor.querySelector('.task-status');
 if(msg&&!show)stack.append(msg);
 if(cal){
  const month=cards[0],holidays=cards[1];
  month.firstChild.remove();
  const nav=month.querySelector('.calendar-nav'),views=month.querySelector('.calendar-view-controls'),jump=month.querySelector('.calendar-jump');
  views.append(jump.firstChild);stats.replaceChildren(nav,views);
  banner.classList.add('org-calendar-head');
  const options=el('details',null,'org-fold day-paper');
  options.append(el('summary','Date, filters & calendar files'),jump,month.querySelector('.calendar-filter'),month.querySelector('.calendar-tools'),month.querySelector('.calendar-legend'));
  const holidayPanel=el('details',null,'org-fold day-paper');
  holidayPanel.append(el('summary','🇵🇭 Philippine holidays'),holidays);
  month.prepend(banner);
  agenda.firstChild.textContent='📅 '+plannerDateLabel(key);
  stack.append(month,agenda,add,options,holidayPanel);
  if(calendarFilter!=='All entries')options.open=true
 }else{
  const weekly=(plan?plannerView:scheduleView)==='Week';
  const dates=weekly?Array.from({length:7},(_,i)=>habitShift(plannerWeekStart(key),i)):[key];
  const rows=dates.flatMap(d=>plan?plannerRows(d).filter(r=>syncCanToggle(r,d)):scheduleDue(d).map(s=>({done:scheduleChecked(s,d)})));
  const n=rows.filter(r=>r.done).length;
  stats.replaceChildren(el('h2',plan?'My agenda':'My timetable','cozy-head'));
  if(plan){
   const bar=el('progress');bar.max=rows.length||1;bar.value=n;bar.setAttribute('aria-label','Completed in selected period');
   stats.append(el('strong',n+' of '+rows.length+' done'),bar)
  }else stats.append(el('strong',rows.length+(rows.length===1?' activity':' activities')),el('span',n+' completed'));
  const controls=agenda.querySelector('.planner-controls');
  controls.classList.add('day-paper');agenda.firstChild.remove();
  stack.append(banner,controls,agenda);
  if(!plan){
   const saved=cards[2].querySelector('.schedule-template-list');
   saved.firstChild.textContent='🗂️ All saved activities ('+scheduleRecords().length+')';
   saved.classList.add('org-fold');saved.classList.add('day-paper');stack.append(saved)
  }
  stack.append(add)
 }
 dashboard.append(scene);root.replaceChildren(dashboard);
 if(!show)return;
 const modal=el('dialog',null,'bloom-dialog org-modal');
 modal.setAttribute('aria-label',(editing?'Edit ':'Add ')+noun);
 const close=()=>{organizerReset(p);render()};
 const dismiss=btn('×',close,'bloom-close');dismiss.setAttribute('aria-label','Close editor');
 modal.oncancel=e=>{e.preventDefault();close()};
 editor.prepend(dismiss);modal.append(editor);stack.append(modal);
 if(modal.showModal)modal.showModal();else modal.setAttribute('open','')
}

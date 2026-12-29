const main = document.querySelector('main')
const nav = document.querySelector('nav')
const alertBox = document.querySelector('[role=alert]')
const pages = ['Overview','Blood pressure','Assessment','Medication','Family support','Research']
const labels = {age:'Age in years', male:'Sex in dataset', BMI:'BMI (kg/m²)', heartRate:'Heart rate (bpm)', diabetes:'Diabetes', currentSmoker:'Current smoker'}
let user, state, page = 0, edit, busy = false

function escapeText(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
function now() {
  const date = new Date()
  return new Date(date - date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
const day = () => now().slice(0,10)
const button = (title,action,id='',style='') => `<button type="button" class="${style}" data-action="${action}" data-id="${escapeText(id)}">${title}</button>`
const go = (title,index) => button(title,'go',index)
const field = (name,label,type='number',value='',attrs='') => `<label>${label}<input required name="${name}" type="${type}" value="${escapeText(value)}" ${attrs}></label>`
const card = (title,html) => `<section><h2>${title}</h2>${html}</section>`
const form = (action,html,title) => `<form data-task="${action}">${html}<button>${title}</button></form>`
const row = (a,b) => `<div class="row"><div>${a}</div><div class="actions">${b}</div></div>`

function showSession(payload) {
  user = payload
  state = user.state
  edit = null
  if (!user.name) page = 0
  render()
}

async function request(data) {
  if (busy) return
  busy = true
  alertBox.hidden = true
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const options = {cache:'no-store', signal:controller.signal}
    if (data) {
      options.method = 'POST'
      options.headers = {'Content-Type':'application/json','X-Care':'1'}
      options.body = JSON.stringify({...data, revision:user?.revision, expectedUser:user?.name})
    }
    const response = await fetch('/api', options)
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw Error('The server returned an unexpected response. Check the address in the launcher.')
    }
    const payload = await response.json()
    if (payload.sessionExpired) showSession({name:null})
    if (!response.ok) throw Error(payload.error || 'Unable to save')
    if (data?.action === 'simulate') {
      document.querySelector('#simulation').innerHTML = Object.entries(payload).map(([key,value])=>
        row(({trend:'BP trend',adherence:'Medication adherence',hes:'Health engagement',reminder:'Reminder probability',family:'Family alert preview'})[key],
        typeof value==='number'?value.toFixed(3):value?'Eligible':'Inactive')).join('')
      return
    }
    showSession(payload)
  } catch (error) {
    const message = error.name === 'AbortError' || error instanceof TypeError
      ? 'Connection lost. Check the launcher window and reopen the address it shows.'
      : error.message
    if (!data) {
      main.innerHTML = card('Unable to open dashboard',
        '<p>'+escapeText(message)+'</p>'+button('Try again','retry'))
      return
    }
    alertBox.textContent = message + ' · Tap to dismiss'
    alertBox.hidden = false
  } finally {
    clearTimeout(timeout)
    busy = false
  }
}
alertBox.onclick = () => alertBox.hidden = true

function chart() {
  const rows = state.readings.slice(0,14).reverse()
  if (rows.length<2) return '<p>Add two readings to see your trend.</p>'
  const values = rows.flatMap(r=>[r.sys,r.dia])
  const low = Math.min(...values)-5, high = Math.max(...values)+5
  const points = (key,color) => {
    const xy = rows.map((r,i)=>[45+i*472/(rows.length-1), 165-144*(r[key]-low)/(high-low)])
    return `<polyline fill="none" stroke="${color}" stroke-width="3" points="${xy.join(' ')}"/>` +
      xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="${color}"><title>${rows[i].when} · ${rows[i][key]}</title></circle>`).join('')
  }
  return `<p>Latest ${rows.length} readings in order · mmHg</p>
    <svg viewBox="0 0 540 190" role="img" aria-label="Systolic and diastolic over successive readings">
    ${[0,.5,1].map(t=>`<text y="${26+t*144}" fill="#506c6a">${Math.round(high-t*(high-low))}</text><path d="M42 ${21+t*144}h480" stroke="#dae7e5"/>`).join('')}
    ${points('sys','#126a60')}${points('dia','#ce553d')}</svg>
    <p><b style="color:#126a60">● Systolic</b> &nbsp; <b style="color:#a84132">● Diastolic</b></p>
    <small>${rows[0].when.replace('T',' ')} → ${rows.at(-1).when.replace('T',' ')}</small>`
}
function today() {
  return state.medicines.map(m=>({...m,status:state.doses[day()+'/'+m.id]?.status || 'Pending'})).sort((a,b)=>a.time.localeCompare(b.time))
}
function overview() {
  const last = state.readings[0], meds = today()
  const next = meds.find(m=>m.status==='Pending')
  return `<div class="hero"><small>LATEST BLOOD PRESSURE</small>
    <strong>${last ? last.sys+' / '+last.dia+' mmHg' : 'Start your log'}</strong>
    <p>${last ? last.when.replace('T',' ') : 'Track changes with dated readings.'}</p>${go('＋ Add reading',1)}</div>
    <div class="grid">${card('Today’s schedule',`<p>${next ? next.time+' · '+escapeText(next.name) : meds.length ? 'All doses logged' : 'No medication scheduled'}</p>`+go('Manage doses',3))}
    ${card('Research assessment','<p>'+state.history.length+(state.history.length===1?' saved assessment':' saved assessments')+'</p>'+go('Explore model',2))}</div>
    ${card('Blood pressure trend',chart()+go('View log',1))}`
}
function pressure() {
  return card(edit?'Edit reading':'New reading',form('reading',
    '<div class="grid">'+field('sys','Systolic (mmHg)','number',edit?.sys)+field('dia','Diastolic (mmHg)','number',edit?.dia)+'</div>'+
    field('when','Local date and time','datetime-local',edit?.when || now()),'Save reading')+(edit?go('Cancel',1):''))+
    card('Trend',chart())+card('Reading log',state.readings.map(r=>row(`<b>${r.sys}/${r.dia} mmHg</b><br>${r.when.replace('T',' ')}`,
    button('Edit','edit',r.id)+button('Delete','delete',r.id,'muted'))).join('') || 'No entries yet.')
}
function assessment() {
  const m = user.model
  const inputs = m.fields.map((key,i)=>{
    const [min,max] = m.bounds[i]
    if (max===1) return `<label>${labels[key]}<select required name="${key}"><option value="">Select</option><option value="0">${key==='male'?'Female':'No'}</option><option value="1">${key==='male'?'Male':'Yes'}</option></select></label>`
    return field(key,labels[key]+' · '+min+'–'+max,'number','',`min="${min}" max="${max}" step="${key==='BMI'?'.01':'1'}"`)
  }).join('')
  const history = state.history.map(r=>card(escapeText(r.when)+' · '+escapeText(r.version),
    `<strong>${(r.score*100).toFixed(1)}%</strong><p>Model probability of label 1. Contributions below shift log odds from the training average. They do not establish causes.</p>`+
    Object.entries(r.impacts).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(([key,x])=>row(labels[key],(x>=0?'+':'')+x.toFixed(3))).join(''))).join('')
  return card('Research only',`<p>The CSV calls its outcome “Risk”. Its definition and time horizon are unverified. Use fictional profiles only. This output cannot diagnose hypertension or guide care.</p>
    <small>Held-out ROC-AUC ${m.metrics.auc} · ${m.metrics.test} profiles</small>`)+
    card('Sample profile', form('assess','<div class="grid">'+inputs+'</div>','Calculate and explain'))+history
}
function medication() {
  const logs = Object.values(state.doses).filter(r=>r.status!=='Pending').reverse()
  const schedule = today().map(m=>row(escapeText(m.name)+' · '+m.time+'<br><b>'+m.status+'</b>',
    ['Taken','Skipped','Missed','Pending'].map(s=>button(s,'dose',m.id,'muted')).join('')+button('Remove','stop',m.id))).join('')
  return card('Today · '+day(),'<p>Daily reminders appear here while the app is open.</p>'+(schedule||'No schedules yet.'))+
    card('Daily schedule',form('medicine',field('name','Medication name','text')+field('time','Daily time','time'),'Add schedule'))+
    card('Dose history',`<p>${logs.filter(r=>r.status==='Taken').length} taken out of ${logs.length} recorded doses</p>`+
      logs.map(r=>row(r.day+' · '+r.time+' '+escapeText(r.name),r.status)).join(''))
}
function research() {
  const result = state.history.find(r=>r.research)?.research
  if (!result) return card('Research model','<p>Save a new assessment to calculate ensemble explanations.</p>'+go('Open assessment',2))
  const number = (name,label) => field(name,label,'number','','min="0" step="any"')
  return card('Latest ensemble assessment','<p>Estimated probability of the CSV label · '+(100*result.score).toFixed(1)+'%</p>'+
    row('Bootstrap consistency',result.consistency.toFixed(4))+row('Composite risk–explainability score',result.cres.toFixed(3))+
    row('Reference probability',result.reference.toFixed(3))+
    Object.entries(result.impacts).map(([k,v])=>row(labels[k],(v>=0?'+':'')+v.toFixed(4))).join(''))+
    card('Simulate reminders','<p>Experiment with fictional parameters and your latest seven systolic readings. Enter dose totals for the period you are simulating. A higher engagement score raises the reminder probability in the printed equation. Family eligibility is a local preview.</p>'+
    form('simulate','<div class="grid">'+number('target','Scenario systolic target (mmHg)')+number('variation','Variability reference (mmHg)')+
    number('prescribed','Scheduled doses')+number('taken','Completed doses')+number('delay','Last dose delay (minutes)')+
    number('window','Allowed delay window (minutes)')+'</div>','Run scenario')+'<div id="simulation" aria-live="polite"></div>')
}
function family() {
  return card('Family support preference','<p>This demo only records your choice. No messages or health information are sent.</p>'+
    (state.consent ? row('Enabled for '+escapeText(state.contact),button('Withdraw consent','revoke')) :
    form('consent',field('contact','Support person’s nickname','text'),'Save my consent')))
}
function render() {
  document.querySelector('#exit').hidden = !user.name
  nav.innerHTML = ''
  if (!user.name) {
    main.innerHTML = `<section class="login"><h1>HypertensionCare AI</h1><p>Track readings, log doses and explore an explainable model. Academic demo · use fictional data.</p>
      <form data-task="login">${field('name','Username','text')}${field('password','Password · 8+ characters','password','','minlength="8"')}
      <div class="actions"><button>Sign in</button><button class="muted" value="register">Create account</button></div></form></section>`
    return
  }
  nav.innerHTML = pages.map((title,i)=>button(title,'go',i,i===page?'active':'')).join('')
  main.innerHTML = '<small>ACADEMIC DEMO · '+escapeText(user.name)+'</small><h1>'+pages[page]+'</h1>'+
    [overview,pressure,assessment,medication,family,research][page]()+'<small>Use fictional records only. No medical advice or emergency alerts.</small>'
}
document.querySelector('#exit').onclick = ()=>request({action:'logout'})
document.addEventListener('submit',event=>{
  event.preventDefault()
  const data = Object.fromEntries(new FormData(event.target))
  data.action = event.submitter?.value || event.target.dataset.task
  if (data.action==='reading' && edit) data.id = edit.id
  if (data.action==='assess') data.when = now().replace('T',' ')
  if (data.action==='consent') data.enabled = true
  request(data)
})
document.addEventListener('click',event=>{
  const {action,id} = event.target.dataset
  if (!action || busy) return
  if (action==='retry') return request()
  if (action==='go' || action==='edit') {
    edit = action==='edit'? state.readings.find(r=>r.id===id):null
    if (action==='go') page = Number(id)
    render()
    window.scrollTo(0,0)
  } else if (action==='dose') request({action,id,status:event.target.textContent,day:day()})
  else if (action==='revoke') request({action:'consent',enabled:false})
  else if (confirm('Remove this entry?')) request({action,id})
})
setInterval(()=>{
  if (!user?.name) return
  const due = today().filter(m=>m.status==='Pending' && m.time<=now().slice(11))
  let hint = document.querySelector('#reminder')
  if (!hint) {
    hint = document.createElement('p')
    hint.id = 'reminder'
    hint.setAttribute('role','status')
    main.prepend(hint)
  }
  hint.textContent = due.length ? due.length+' scheduled dose(s) awaiting a log. Open Medication to review.' : ''
},15000)
request()

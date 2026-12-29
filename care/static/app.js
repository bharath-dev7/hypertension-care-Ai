const main = document.querySelector('main')
const nav = document.querySelector('nav')
const alertBox = document.querySelector('[role=alert]')
const pages = ['Overview','Blood pressure','Assessment','Medication','Family support','Research']
const labels = {age:'Age', male:'Recorded sex', BMI:'BMI (kg/m²)', heartRate:'Heart rate (bpm)', diabetes:'Diabetes', currentSmoker:'Smoking'}
let user, state, page = 0, edit, busy = false
let scheduleSnapshot
let period = 14, doseEdit, manual = false, loginMode = 'login'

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
  scheduleSnapshot = user.name ? scheduleClock() : null
  edit = null
  doseEdit = null
  if (!user.name) {
    page = 0
    manual = false
    period = 14
    loginMode = 'login'
  }
  render()
}

async function request(data) {
  if (busy) return
  busy = true
  main.setAttribute('aria-busy','true')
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
      displayScenario(payload)
      return
    }
    showSession(payload)
    if (data?.action === 'assess') document.querySelector('#result')?.scrollIntoView({block:'start'})
    if (['register','login','demo','logout'].includes(data?.action)) window.scrollTo(0,0)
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
    main.removeAttribute('aria-busy')
    clearTimeout(timeout)
    busy = false
  }
}
alertBox.onclick = () => alertBox.hidden = true


const paths = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M2 12h5l3-9 4 18 3-9h5',
  'M9 4H5v17h14V4h-4 M9 2h6v5H9z M8 12h8 M8 16h5',
  'M4 20a5 5 0 0 1 0-7L13 4a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7 0z M8 9l7 7',
  'M3 21v-2a6 6 0 0 1 12 0v2 M9 3a4 4 0 1 0 .01 8A4 4 0 0 0 9 3 M16 4a4 4 0 0 1 0 7 M18 14q4 1 4 7',
  'M8 2h8 M10 2v8L4 20q-.4 2 2 2h12q2.4 0 2-2l-6-10V2 M8 15h8',
  'M12 5v14 M5 12h14',
  'M4 12h16 M14 6l6 6-6 6',
  'M4 20V10 M12 20V4 M20 20v-7',
  'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M12 7v5l3 2'
]
function icon(index) {
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[index]}"/></svg>`
}
const brand = `<div class="brand"><span>${icon(1)}</span>HypertensionCare <em>AI</em></div>`
const empty = (text,action='') => `<div class="empty"><p>${text}</p>${action}</div>`
const percent = v => (100*v).toFixed(1)+'%'
const shortDate = stamp => new Date(stamp).toLocaleDateString('en-GB',{day:'numeric',month:'short'})
const formatDate = stamp => shortDate(stamp)+' · '+stamp.slice(11,16)
const link = (title,index) => button(title+icon(7),'go',index,'link')
const badge = status => `<span class="badge ${status.toLowerCase()}">${status}</span>`

function signIn() {
  const creating = loginMode==='register'
  return `<div class="welcome"><div class="intro">
    ${brand}<div><small>Academic demo</small><h1>Your readings,<br>in context.</h1>
    <p>Follow blood pressure trends, log medication and explore the factors behind each model estimate.</p></div>
    <svg viewBox="0 0 480 96" aria-hidden="true"><path d="M0 60H88l16-20 17 20h42l21-53 28 82 26-58 16 29h46l17-20 16 20h147" fill="none" stroke="#79e3ca" stroke-width="3" stroke-linejoin="round"/></svg>
    </div><section class="login"><h2>${creating?'Create account':'Welcome back'}</h2>
    <p>Use fictional records for this local demo.</p>
    <form data-task="${loginMode}">
    ${field('name','Username','text','','maxlength="32" autocomplete="username"')}
    ${field('password','Password','password','','placeholder="At least 8 characters" minlength="8" maxlength="128" autocomplete="'+(creating?'new-password':'current-password')+'"')}
    <button value="${loginMode}">${creating?'Create account':'Sign in'}${icon(7)}</button></form>
    ${button(creating?'Sign in instead':'Create account','switch','','link')}
    <div class="divider">Or try a sample profile</div>
    ${button('Explore demo '+icon(7),'demo','','soft')}
    <small>Includes 14 readings and two assessments. Ends when you sign out.</small></section></div>`
}

function today() {
  return state.medicines.map(m=>({...m,status:state.doses[day()+'/'+m.id]?.status || 'Pending'}))
    .sort((a,b)=>a.time.localeCompare(b.time))
}
function summary(title,value,detail,idx,action,style='') {
  return `<section class="summary ${style}"><div class="label">${icon(idx)}${title}</div>
    <strong>${value}</strong><div class="between"><small>${detail}</small>${action}</div></section>`
}
function overview() {
  const last = state.readings[0]
  const score = state.history[0]
  const stats = user.adherence
  const schedule = today().map(m=>`<div class="dose"><span class="med-icon">${icon(3)}</span>
    <div><b>${escapeText(m.name)}</b><small>${m.time}</small></div>${badge(m.status)}</div>`).join('')
  const bp = last ? `${last.sys}<span> / </span>${last.dia} <small>mmHg</small>` : '—'
  const rate = stats.prescribed ? Math.round(100*stats.taken/stats.prescribed)+'%' : '—'
  return `<div class="stats">
    ${summary('Latest blood pressure',bp,last?formatDate(last.when):'No readings yet',1,link('Log',1),'primary')}
    ${summary('Model estimate',score?percent(score.score):'—',score?'CSV label 1':'No assessment yet',8,link('Assess',2))}
    ${summary('7-day completion',rate,stats.taken+' of '+stats.prescribed+' doses taken',3,link('Doses',3))}
    </div>
    <div class="split"><section id="trend">${pressurePlot(state.readings,period)}</section>
      <section><h2>Today’s medication</h2>${schedule || empty('No daily schedule yet.')}
      ${link('Manage medication',3)}</section></div>
    <section><div class="between"><h2>Recent readings</h2>${link('View all',1)}</div>${readingRows(state.readings.slice(0,3),false)}</section>`
}

function readingRows(rows,editable=true) {
  if (!rows.length) return empty('Your saved readings will appear here.')
  return `<div class="reading headerrow"><span>Date & time</span><span>Systolic</span><span>Diastolic</span></div>`+
    rows.map(r=>`<div class="reading"><span>${formatDate(r.when)}</span><b>${r.sys} <small>mmHg</small></b>
      <b>${r.dia} <small>mmHg</small></b>${editable?'<div class="actions">'+button('Edit','edit',r.id,'soft')+button('Delete','delete',r.id,'muted')+'</div>':''}</div>`).join('')
}
function pressure() {
  return `<div class="split"><section id="trend">${pressurePlot(state.readings,period)}</section>
   <section id="entry"><h2>${edit?'Edit reading':'New reading'}</h2>
   ${edit?'':intakeTools('reading')}
   ${form('reading','<div class="grid">'+field('sys','Systolic','number',edit?.sys,'min="2" max="400" placeholder="mmHg"')+
      field('dia','Diastolic','number',edit?.dia,'min="1" max="399" placeholder="mmHg"')+'</div>'+
      field('when','Local date and time','datetime-local',edit?.when || now()),'Save reading')}
    ${edit?go('Cancel',1):''}</section></div>${card('Reading log',readingRows(state.readings))}`
}

function bmiCalculator() {
  return `<div class="bmi-box">
    <label class="bmi-choice"><input type="checkbox" id="autoBMI"> Calculate BMI from height and weight</label>
    <div class="grid" id="measurements" hidden>
      <label>Height (cm)<input type="number" id="heightCm" min="1" step="any" disabled></label>
      <label>Weight (kg)<input type="number" id="weightKg" min="0.01" step="any" disabled></label>
    </div><small id="bmiHint" role="status"></small></div>`
}

function updateBMI(form) {
  const automatic = form.querySelector('#autoBMI').checked
  const height = form.querySelector('#heightCm')
  const weight = form.querySelector('#weightKg')
  const output = form.elements.BMI
  const hint = form.querySelector('#bmiHint')
  form.querySelector('#measurements').hidden = !automatic
  for (const field of [height,weight]) {
    field.disabled = !automatic
    field.required = automatic
  }
  output.readOnly = automatic
  weight.setCustomValidity('')
  hint.textContent = ''
  if (!automatic) return
  output.value = ''
  if (!height.value || !weight.value || !height.validity.valid || !weight.validity.valid) return
  const bmi = weight.valueAsNumber / (height.valueAsNumber / 100) ** 2
  output.value = Number.isFinite(bmi) ? bmi.toFixed(2) : ''
  if (!output.value || bmi < Number(output.min) || bmi > Number(output.max)) {
    hint.textContent = 'Calculated BMI is outside the model range of '+output.min+'–'+output.max+'. Check the units.'
    weight.setCustomValidity(hint.textContent)
  } else hint.textContent = 'Calculated BMI · '+output.value+' kg/m²'
}
document.addEventListener('input',event=>{
  if (event.target.matches('#autoBMI,#heightCm,#weightKg')) updateBMI(event.target.form)
})

function assessment() {
  const m = user.model
  const inputs = m.fields.map((key,i)=>{
    const [min,max] = m.bounds[i]
    if (max===1) return `<label>${labels[key]}<select required name="${key}"><option value="">Select</option><option value="0">${key==='male'?'Female':'No'}</option><option value="1">${key==='male'?'Male':'Yes'}</option></select></label>`
    return field(key,labels[key],'number','',`min="${min}" max="${max}" step="${key==='BMI'?'.01':'1'}" placeholder="${min}–${max}"`)
  }).join('')
  const history = state.history.map((r,i)=>`<details ${i===0?'open id="result"':''}>
    <summary>${escapeText(r.when.replace('T',' '))} · ${percent(r.score)}</summary>
    <div class="between"><strong>${percent(r.score)}</strong><small>${escapeText(r.version)}</small></div>
    <p>Estimated probability of label 1</p>
    ${attributionPlot(r)}
    ${r.inputs?'<p class="note">'+Object.entries(r.inputs).map(([k,v])=>labels[k]+' '+(k==='male'?(v?'Male':'Female'):['diabetes','currentSmoker'].includes(k)?(v?'Yes':'No'):v)).join(' · ')+'</p>':''}
    ${i===0?link('Compare with ensemble',5):''}
  </details>`).join('')
  return `<div class="columns"><section><h2>Sample profile</h2>
    <p>The dataset’s “Risk” label has an unverified meaning and time horizon. This estimate cannot guide diagnosis or treatment.</p>
    ${intakeTools('assess')}
    ${form('assess',bmiCalculator()+'<div class="grid">'+inputs+'</div>','Calculate and explain')}
    <p class="note">Logistic regression · ROC-AUC ${m.metrics.auc} on ${m.metrics.test} held-out profiles</p></section>
    <section><h2>Assessment history</h2>${history || empty('Submit a profile to see the model’s output and the contribution of each input.')}</section></div>`
}

function doseForm() {
  const {name,time,id,day:date,takenAt,status} = doseEdit
  const choices = ['Taken','Skipped','Missed','Pending'].map(s=>
    `<option value="${s}" ${s===status?'selected':''}>${s==='Pending'?'Clear entry':s}</option>`).join('')
  return `<section id="doseEditor"><h2>${escapeText(name)} · ${time}</h2>
    <form data-task="dose"><input type="hidden" name="id" value="${escapeText(id)}">
    <input type="hidden" name="day" value="${date}">
    <div class="grid"><label>Status for ${date}<select name="status">${choices}</select></label>
    <label id="timeLabel">Time taken<input type="time" name="actual" required value="${takenAt?.slice(11)|| (date===day()?now().slice(11):time)}"></label></div>
    <div class="actions"><button>Save dose</button>${button('Cancel','cancelDose','','muted')}</div></form></section>`
}
function medication() {
  const stats = user.adherence
  const schedule = today().map(m=>row(`<b>${escapeText(m.name)}</b> · ${m.time} ${badge(m.status)}`,
    button(m.status==='Pending'?'Log dose':'Edit dose','log',m.id)+button('Stop','stop',m.id,'muted'))).join('')
  const logs = stats.slots.map((dose,i)=>{
    const title = `<b>${escapeText(dose.name)}</b><small class="block">${shortDate(dose.day+'T00:00')} · Scheduled ${dose.time}
      ${dose.takenAt?' · Taken '+dose.takenAt.slice(11):''}</small>`
    return row(title, badge(dose.status)+(state.medicines.some(m=>m.id===dose.id)?button('Edit','correct',i,'muted'):''))
  }).join('')
  const earlier = Object.values(state.doses).filter(d=>d.status!=='Pending' &&
    !stats.slots.some(s=>d.day===s.day && s.name===d.name && s.time===d.time))
    .sort((a,b)=>(b.day+b.time).localeCompare(a.day+a.time))
    .map(d=>row(escapeText(d.name)+' · '+d.day+' · '+d.time,badge(d.status))).join('')
  return (doseEdit?doseForm():'')+`<div class="split"><section><h2>Today’s schedule</h2>
    ${schedule||empty('Add a daily schedule to begin tracking.')}<p class="note">Reminders appear here while the app is open.</p></section>
    ${card('Add a daily schedule',form('medicine',field('name','Medication name','text','','maxlength="60"')+
      '<div class="grid">'+field('time','Daily time','time')+field('start','Start date','date',day(),`max="${day()}"`)+'</div>','Add schedule'))}</div>
    <section><div class="between"><h2>Last seven days</h2>${link('Use in research',5)}</div>
    <p>${stats.taken} of ${stats.prescribed} doses taken · ${stats.unlogged} unlogged. Includes doses due and any early entries.</p>
    ${logs||empty('Scheduled doses appear here when due.')}</section>
    ${earlier?'<section><details><summary>Earlier entries</summary>'+earlier+'</details></section>':''}`
}
function research() {
  const result = state.history.find(r=>r.research)?.research
  if (!result) return card('Research model',empty('Run an assessment first to see the ensemble explanation.',go('Open assessment',2)))
  const stats = user.adherence
  const available = stats.prescribed>0 && stats.delay!==null
  const useLog = available && !manual
  const number = (key,title,value,min=0,max=1000) => field(key,title,'number',value,`min="${min}" max="${max}"`)
  const params = number('target','Systolic target (mmHg)',120,1,400)+number('variation','Variability reference',20,1,400)+
    number('window','Delay window (min)',60,1,1440)
  const doseInputs = useLog?'':number('prescribed','Scheduled doses',7,1)+number('taken','Completed doses',6)+number('delay','Last delay (min)',5,0,1440)
  const source = useLog ? `<p>${stats.taken} of ${stats.prescribed} taken · ${stats.unlogged} unlogged · ${stats.delay} min delay for the last scheduled dose marked taken. Delays are capped at the window.</p>`
    : '<p>Use fictional totals and a delay within the chosen window.</p>'
  const selector = available ? button(useLog?'Use manual values':'Use dose log','toggleSource','','link') : link('Open medication log',3)
  const simulator = state.readings.length<2 ? empty('Add at least two BP readings to run a scenario.',go('Open blood pressure',1)) :
    `<div class="between"><b>${useLog?'Seven-day log':'Manual scenario'}</b>${selector}</div>${source}
    <p class="note">Illustrative settings using up to seven recent readings. The printed equation increases reminder probability as engagement rises. Family alerts are previews only.</p>
    ${form('simulate',`<input type="hidden" name="source" value="${useLog?'log':'manual'}"><div class="grid">${params}${doseInputs}</div>`,'Run scenario')}
    <div id="simulation" aria-live="polite"></div>`
  return `<div class="columns"><section><h2>Latest ensemble estimate</h2>
    <strong>${percent(result.score)}</strong><p>Probability of CSV label 1 · three models</p>
    ${attributionPlot(result)}
    ${row('Reference probability',percent(result.reference))}
    ${row('Bootstrap consistency',result.consistency.toFixed(5))}
    ${row('Risk–explainability score',result.cres.toFixed(3))}
    <p class="note">${user.evaluation.replicas} bootstrap models · ensemble ROC-AUC ${user.evaluation.auc.toFixed(4)} on ${user.evaluation.testSize} held-out profiles</p></section>
    ${card('Reminder simulator',simulator)}</div>`
}
function displayScenario(payload) {
  const titles = {trend:'BP trend',adherence:'Medication adherence',hes:'Health engagement',reminder:'Reminder probability',family:'Family alert preview'}
  const target = document.querySelector('#simulation')
  target.innerHTML = Object.keys(titles).map(key=>{
    let value = payload[key]
    if (key==='family') value = value ? 'Eligible' : 'Inactive'
    else value = key==='reminder'?percent(value):value.toFixed(3)
    return row(titles[key],`<b>${value}</b>`)
  }).join('')
  target.scrollIntoView({block:'nearest'})
}
function family() {
  return card('Family support preference','<p>This demo only records your choice. No messages or health information are sent.</p>'+
    (state.consent ? row('Enabled for '+escapeText(state.contact),button('Withdraw consent','revoke')) :
    form('consent',field('contact','Support person’s nickname','text','','maxlength="60"'),'Save my consent'))+link('Open reminder simulator',5))
}

// Refresh time-dependent totals on navigation without discarding a form in progress.
function scheduleClock() {
  const timestamp = now()
  return timestamp.slice(0,10)+'/'+state.medicines.filter(m=>m.time<=timestamp.slice(11)).length
}
function updateReminder() {
  const hint = document.querySelector('#reminder')
  if (!hint) return
  const due = today().filter(m=>m.status==='Pending' && m.time<=now().slice(11))
  hint.hidden = !due.length
  hint.textContent = due.length+' scheduled '+(due.length===1?'dose needs':'doses need')+' a log. Review medication →'
}
function render() {
  disconnectDevice()
  const shell = document.querySelector('#shell')
  shell.classList.toggle('signed-out',!user.name)
  const aside = document.querySelector('aside')
  aside.hidden = !user.name
  if (!user.name) {
    nav.innerHTML = ''
    document.querySelector('#account').innerHTML = ''
    main.innerHTML = signIn()
    return
  }
  document.querySelector('#logo').innerHTML = brand
  nav.innerHTML = pages.map((title,i)=>button(icon(i)+title,'go',i,i===page?'active':'')).join('')
  nav.children[page].setAttribute('aria-current','page')
  document.querySelector('#account').innerHTML = `<b>${user.demo?'Sample profile':escapeText(user.name)}</b>
    <small>${user.demo?'Fictional records':'Local account'}</small>
    ${button(user.demo?'Exit demo':'Sign out','logout','','muted')}`
  const date = new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  main.innerHTML = `<header class="between"><div><small>${date}</small><h1>${pages[page]}</h1></div>
    <div class="actions">${user.demo?badge('Demo'):''}${page===0?go(icon(6)+' Add reading',1):''}
    ${button(user.demo?'Exit demo':'Sign out','logout','','mobile-exit muted')}</div></header>
    <button id="reminder" data-action="go" data-id="3" hidden></button>
    ${[overview,pressure,assessment,medication,family,research][page]()}
    <footer>HypertensionCare AI · Academic demo · Fictional data only</footer>`
  updateReminder()
  syncDoseTime()
}
function syncDoseTime() {
  const form = document.querySelector('[data-task=dose]')
  if (!form) return
  const hide = form.elements.status.value!=='Taken'
  form.elements.actual.disabled = hide
  document.querySelector('#timeLabel').hidden = hide
}
document.addEventListener('change',syncDoseTime)
document.addEventListener('input',event=>{
  if (event.target.closest('[data-task=simulate]')) document.querySelector('#simulation').replaceChildren()
})
document.addEventListener('submit',event=>{
  event.preventDefault()
  const data = Object.fromEntries(new FormData(event.target))
  data.action = event.target.dataset.task
  if (data.action==='reading' && edit) data.id = edit.id
  if (data.action==='assess') data.when = now()
  if (data.action==='consent') data.enabled = true
  if (data.action==='dose' && data.status==='Taken') data.takenAt = data.day+'T'+data.actual
  request(data)
})
document.addEventListener('click',event=>{
  const control = event.target.closest('[data-action]')
  if (!control || busy) return
  const {action,id} = control.dataset
  alertBox.hidden = true
  if (action==='retry') return request()
  if (action==='demo' || action==='logout') return request({action})
  if (action==='revoke') return request({action:'consent',enabled:false})
  if (action==='stop' || action==='delete') {
    const prompt = action==='stop'?'Stop this schedule and keep its dose history?':'Delete this reading?'
    if (confirm(prompt)) request({action,id})
    return
  }
  if (action==='range') {
    period = Number(id)
    document.querySelector('#trend').innerHTML = pressurePlot(state.readings,period)
    return
  }
  if (action==='switch') loginMode = loginMode==='login'?'register':'login'
  if (action==='toggleSource') manual = !manual
  if (action==='go') {
    page = Number(id)
    edit = doseEdit = null
    if (scheduleSnapshot !== scheduleClock()) return request()
  }
  if (action==='edit') edit = state.readings.find(r=>r.id===id)
  if (action==='log') doseEdit = {...today().find(m=>m.id===id),day:day(),...state.doses[day()+'/'+id],id}
  if (action==='correct') doseEdit = user.adherence.slots[Number(id)]
  if (action==='cancelDose') doseEdit = null
  render()
  if (action==='go') {
    window.scrollTo(0,0)
    nav.children[page].scrollIntoView({block:'nearest',inline:'nearest'})
    if (page===1 && control.textContent.includes('Add reading')) document.querySelector('[name=sys]').focus()
  }
  if (action==='edit') document.querySelector('[name=sys]').focus()
  if (doseEdit) document.querySelector('#doseEditor').scrollIntoView({block:'start'})
})
setInterval(updateReminder,15000)
request()

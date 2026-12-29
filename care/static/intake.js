// Transient suggestions only. Saving still goes through the ordinary validated form.
function intakeTools(kind) {
  const reading = kind==='reading'
  return `<div class="intake" data-kind="${kind}">
    <div class="actions">
      <button type="button" class="soft" data-scan>Scan report</button>
      <button type="button" class="soft" data-device>${reading?'Connect BP monitor':'Connect heart rate sensor'}</button>
      <input type="file" hidden accept=".jpg,.jpeg,.png,.pdf" aria-label="Select report">
    </div>
    <small>Fictional reports only · JPG, PNG or PDF page 1 · 8 MB max. Scanned on this PC.</small>
    <small>${reading?'Use a Bluetooth LE cuff with the Blood Pressure service.':'Use a watch or strap broadcasting the Bluetooth LE Heart Rate service.'} One reading per connection.</small>
    <div class="suggestion" role="status"></div>
  </div>`
}

function preview(box, fields, source) {
  const form = box.parentElement.querySelector('form')
  const panel = box.querySelector('.suggestion')
  const reading = box.dataset.kind==='reading'
  const suggestions = []
  const describe = (name, label, unit='')=>{
    const input = form.elements.namedItem(name)
    const value = fields[name]
    if (Number.isFinite(value) && value>=Number(input.min) && (!input.max || value<=Number(input.max))) {
      suggestions.push([input,value,label+' '+value+unit])
    }
  }
  if (reading && fields.sys>fields.dia && fields.dia>=1 && fields.sys<=400) {
    describe('sys','Systolic',' mmHg')
    describe('dia','Diastolic',' mmHg')
  } else if (!reading) {
    describe('age','Age')
    describe('heartRate','Pulse',' bpm')
    if (fields.heightCm && fields.weightKg) {
      describe('heightCm','Height',' cm')
      describe('weightKg','Weight',' kg')
    } else describe('BMI','BMI')
  }
  if (!suggestions.length) {
    panel.textContent = reading ? 'No clear BP pair found. Look for a line like BP: 120/80 mmHg.' :
      'No suitable profile values found. Check the labels and the ranges below.'
    return
  }
  panel.textContent = source+' · '+suggestions.map(s=>s[2]).join(' · ')
  const note = document.createElement('small')
  note.textContent = 'Verify these values before replacing the matching fields. Nothing has been saved.'
  const apply = document.createElement('button')
  apply.type = 'button'
  apply.textContent = 'Use values'
  const cancel = document.createElement('button')
  cancel.type = 'button'
  cancel.className = 'muted'
  cancel.textContent = 'Discard'
  cancel.onclick = ()=>panel.replaceChildren()
  apply.onclick = ()=>{
    if (!reading && suggestions.some(([field])=>field.id==='heightCm'||field.name==='BMI')) {
      form.querySelector('#autoBMI').checked = Boolean(fields.heightCm && fields.weightKg)
      updateBMI(form)
    }
    for (const [field,value] of suggestions) field.value = value
    if (reading) form.elements.when.value = fields.when || ''
    else updateBMI(form)
    panel.textContent = reading ? 'Check the reading and its local date and time before saving.' :
      'Review the profile and complete any blank fields below.'
    suggestions[0][0].focus()
  }
  panel.append(note,apply,cancel)
}

async function scanReport(box,file) {
  const panel = box.querySelector('.suggestion')
  if (!file.size || file.size>8*1024*1024) {
    panel.textContent = 'Choose a non-empty file up to 8 MB.'
    return
  }
  panel.textContent = 'Reading the first page locally…'
  box.querySelectorAll('button').forEach(b=>b.disabled=true)
  try {
    const response = await fetch('/api/report',{method:'POST',headers:{'X-Care':'1'},body:file,
      signal:AbortSignal.timeout(35000)})
    const result = await response.json()
    if (!response.ok) panel.textContent = result.error || 'Scan failed.'
    else if (box.isConnected) preview(box,result.fields,'Report')
  } catch {
    panel.textContent = 'Unable to scan. Check the local server or enter values manually.'
  } finally {
    box.querySelectorAll('button').forEach(b=>b.disabled=false)
  }
}

document.addEventListener('click',event=>{
  if (event.target.matches('[data-scan]')) event.target.closest('.intake').querySelector('input').click()
})
document.addEventListener('change',event=>{
  if (!event.target.matches('.intake input[type=file]')) return
  const file = event.target.files[0]
  event.target.value = ''
  if (file) scanReport(event.target.closest('.intake'),file)
})

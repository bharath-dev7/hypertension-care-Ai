// Each plot has a text equivalent in the log or adjoining numeric labels.
function pressurePlot(readings, period) {
  const oldest = new Date(day() + 'T00:00')
  oldest.setDate(oldest.getDate() - period + 1)
  const rows = readings.filter(r => new Date(r.when) >= oldest).reverse()
  const controls = [7,14,30].map(days =>
    `<button type="button" data-action="range" data-id="${days}" aria-pressed="${period===days}">${days}D</button>`
  ).join('')
  const head = `<div class="between"><h2>Blood pressure trend</h2>
    <div class="segments" aria-label="Days shown">${controls}</div></div>`
  if (rows.length < 2) return head + empty('Add two readings within this period to see a trend.', go('Add reading',1))
  const values = rows.flatMap(r => [r.sys,r.dia])
  const low = Math.floor((Math.min(...values)-4)/10)*10
  const high = Math.ceil((Math.max(...values)+4)/10)*10
  const times = rows.map(r => new Date(r.when).getTime())
  const span = times.at(-1) - times[0]
  const width = innerWidth < 600 ? 360 : 600
  const x = i => 40 + (width-65)*(span ? (times[i]-times[0])/span : i/(rows.length-1))
  const y = v => 189 - (v-low)*168/(high-low)
  const grid = [0,1,2,3,4].map(i=>{
    const value = Math.round(low+(high-low)*i/4)
    return `<text x="0" y="${y(value)+4}">${value}</text>
      <path d="M34 ${y(value)}H${width-10}" stroke="#dee9e9" stroke-dasharray="4 4"/>`
  }).join('')
  function series(key,color) {
    const points = rows.map((row,i)=>`${x(i)},${y(row[key])}`).join(' ')
    const dots = rows.map((row,i)=>`<circle cx="${x(i)}" cy="${y(row[key])}" r="4"
      stroke="white" stroke-width="1.7" fill="${color}"><title>${formatDate(row.when)} · ${row[key]} mmHg</title></circle>`).join('')
    return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>${dots}`
  }
  const sameDay = rows[0].when.slice(0,10)===rows.at(-1).when.slice(0,10)
  let previous = -100
  const captions = rows.map((row,i)=>{
    if (x(i)-previous<66 || (i<rows.length-1 && x(rows.length-1)-x(i)<66)) return ''
    previous = x(i)
    return `<text x="${x(i)}" y="216" text-anchor="middle">${sameDay ? row.when.slice(11) : shortDate(row.when)}</text>`
  }).join('')
  return head+`<div class="legend"><span>Systolic</span><span>Diastolic</span><small>mmHg</small></div>
    <svg class="plot" viewBox="0 0 ${width} 225" role="img" aria-label="${rows.length} readings. See Blood pressure for all values.">
      ${grid}${series('sys','#008578')}${series('dia','#e5814f')}${captions}</svg>`
}

function attributionPlot(result, isEnsemble=false) {
  const factors = Object.entries(result.impacts).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))
  const largest = Math.max(...factors.map(([,v])=>Math.abs(v)),1e-9)
  const rows = factors.map(([key,value])=>{
    const sign = value > 0 ? '+' : ''
    const displayed = isEnsemble ? (value*100).toFixed(2)+' pp' : value.toFixed(3)
    return `<div class="impact"><span>${labels[key]}</span>
      <div class="axis"><i class="${value<0?'lower':'higher'}" style="width:${49*Math.abs(value)/largest}%"></i></div>
      <b>${sign}${displayed}</b></div>`
  }).join('')
  return `<div class="legend"><span>Lower output</span><span>Higher output</span></div>
    ${rows}<p class="note">${isEnsemble?'Contributions in percentage points (pp) from the reference probability.':'Contributions in log odds from the model’s reference profile.'} Bars show model associations, not causes.</p>`
}

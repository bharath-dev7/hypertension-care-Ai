const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const vm = require('node:vm')

const events = {addEventListener() {}}
const context = {window:events, document:events}
vm.runInNewContext(readFileSync(join(__dirname,'static/bluetooth.js'),'utf8'),context)
const {decodeHeartRate,decodePressure} = context
const packet = (...bytes)=>new DataView(Uint8Array.from(bytes).buffer)

test('heart rate handles 8 and 16 bit readings, invalid contact and truncated bytes',()=>{
  assert.equal(decodeHeartRate(packet(0,72)).heartRate,72)
  assert.equal(decodeHeartRate(packet(1,4,1)).heartRate,260)
  assert.throws(()=>decodeHeartRate(packet(4,75)))
  assert.throws(()=>decodeHeartRate(packet(1,80)))
})

test('BP preserves device wall time and leaves unknown times blank',()=>{
  const cuff = decodePressure(packet(2,128,0,82,0,90,0,234,7,12,9,8,15,0))
  assert.deepEqual({...cuff},{sys:128,dia:82,when:'2026-12-09T08:15'})
  assert.equal(decodePressure(packet(0,120,0,80,0,90,0)).when,'')
})

test('BP converts decimal SFLOAT kPa to rounded mmHg',()=>{
  const cuff = decodePressure(packet(1,160,0xf0,107,0xf0,120,0xf0))
  assert.deepEqual({...cuff},{sys:120,dia:80,when:''})
})

test('BP rejects incomplete, reserved, reversed and flagged measurements',()=>{
  assert.throws(()=>decodePressure(packet(2,128,0,80,0,90,0)))
  assert.throws(()=>decodePressure(packet(0,255,7,80,0,90,0)))
  assert.throws(()=>decodePressure(packet(0,78,0,120,0,90,0)))
  assert.throws(()=>decodePressure(packet(28,128,0,80,0,90,0,74,0,1,1,0)))
})

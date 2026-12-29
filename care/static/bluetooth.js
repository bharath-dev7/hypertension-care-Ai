// Bluetooth SIG Heart Rate and Blood Pressure Measurement characteristics.
function decodeHeartRate(data) {
  const flags = data.getUint8(0)
  if ((flags & 6)===4) throw Error('No sensor contact.')
  const heartRate = flags & 1 ? data.getUint16(1,true) : data.getUint8(1)
  if (!heartRate) throw Error('No pulse.')
  return {heartRate}
}

function readSfloat(data, offset) {
  const raw = data.getUint16(offset,true)
  if (raw>=0x07fe && raw<=0x0802) throw Error('Reserved SFLOAT.')
  let mantissa = raw & 0xfff
  if (mantissa & 0x800) mantissa -= 4096
  return mantissa * 10 ** ((raw<<16)>>28)
}

function measurementTime(data) {
  const year = data.getUint16(7,true)
  const month = data.getUint8(9)
  const day = data.getUint8(10)
  const hour = data.getUint8(11)
  const minute = data.getUint8(12)
  if (!year || !month || !day) return ''
  const date = new Date(Date.UTC(year,month-1,day,hour,minute))
  if (date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 ||
      date.getUTCDate()!==day || hour>23 || minute>59) return ''
  // A cuff sends local wall time. Preserve it without applying a timezone offset.
  return date.toISOString().slice(0,16)
}

function decodePressure(data) {
  const flags = data.getUint8(0)
  let offset = 7
  if (flags & 2) offset += 7
  if (flags & 4) offset += 2
  if (flags & 8) offset++
  if (data.byteLength < offset + ((flags & 16) ? 2 : 0)) throw Error('Incomplete packet.')
  if ((flags & 16) && data.getUint16(offset,true)!==0) throw Error('Cuff reported a measurement warning.')
  const factor = flags & 1 ? 7.50062 : 1
  const sys = Math.round(readSfloat(data,1)*factor)
  const dia = Math.round(readSfloat(data,3)*factor)
  if (sys<=dia || dia<=0 || sys>400) throw Error('Invalid measurement.')
  return {sys,dia,when:flags & 2 ? measurementTime(data) : ''}
}

let endDeviceSession
function disconnectDevice() {
  if (endDeviceSession) endDeviceSession('Disconnected.')
}

async function readDevice(box) {
  const pressure = box.dataset.kind==='reading'
  const serviceId = pressure ? 0x1810 : 0x180d
  const characteristicId = pressure ? 0x2a35 : 0x2a37
  const panel = box.querySelector('.suggestion')
  if (!navigator.bluetooth?.requestDevice) {
    panel.textContent = 'Bluetooth unavailable here. Try a compatible browser on localhost or HTTPS, or use Scan report.'
    return
  }
  disconnectDevice()
  const controls = [...box.querySelectorAll('.actions button')]
  controls.forEach(b=>b.disabled=true)
  const cancel = document.createElement('button')
  cancel.type = 'button'
  cancel.className = 'muted'
  cancel.textContent = 'Disconnect'
  cancel.onclick = disconnectDevice
  let device, characteristic, timer, finished = false
  function finish(message) {
    if (finished) return
    finished = true
    endDeviceSession = null
    clearTimeout(timer)
    device?.removeEventListener('gattserverdisconnected',lost)
    characteristic?.removeEventListener('characteristicvaluechanged',received)
    if (device?.gatt?.connected) device.gatt.disconnect()
    controls.forEach(b=>b.disabled=false)
    panel.textContent = message
  }
  function lost() { finish('Device disconnected before a reading arrived. Please reconnect.') }
  function received(event) {
    if (finished || !box.isConnected) return
    let fields
    try {
      fields = pressure ? decodePressure(event.target.value) : decodeHeartRate(event.target.value)
    } catch {
      finish('Could not verify this reading. Check the device and try again.')
      return
    }
    finish('')
    preview(box,fields,pressure?'BP monitor':'Heart rate sensor')
  }
  endDeviceSession = finish
  panel.textContent = 'Choose a Bluetooth device in the browser.'
  try {
    device = await navigator.bluetooth.requestDevice({filters:[{services:[serviceId]}]})
    if (finished) return
    panel.textContent = 'Connecting… '
    panel.append(cancel)
    timer = setTimeout(()=>finish('No reading received. Reconnect and take a new measurement.'),90000)
    device.addEventListener('gattserverdisconnected',lost)
    const server = await device.gatt.connect()
    if (finished) { server.disconnect(); return }
    const service = await server.getPrimaryService(serviceId)
    if (finished) return
    characteristic = await service.getCharacteristic(characteristicId)
    if (finished) return
    characteristic.addEventListener('characteristicvaluechanged',received)
    await characteristic.startNotifications()
    if (finished) return
    panel.textContent = pressure ? 'Connected. Start a measurement on the cuff. ' : 'Waiting for the next pulse reading. '
    panel.append(cancel)
  } catch (error) {
    finish(error.name==='NotFoundError' ? 'No compatible device selected.' :
      'Could not connect. Check Bluetooth permissions and whether the device shares standard readings.')
  }
}
window.addEventListener('pagehide',disconnectDevice)
document.addEventListener('click',event=>{
  if (event.target.matches('[data-device]')) readDevice(event.target.closest('.intake'))
})

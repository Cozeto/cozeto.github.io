// Two gently modulated bands of stereo noise. No playback or network calls until a click.
let context
let volume
function create() {
  context = new AudioContext()
  const buffer = context.createBuffer(2, context.sampleRate * 8, context.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const channel = buffer.getChannelData(ch)
    for(let i=0;i<channel.length;i++) channel[i]=Math.random()*2-1
  }
  volume = context.createGain()
  volume.gain.value = 0
  volume.connect(context.destination)
  for(const [freq,rate,level] of [[310,.085,.26],[1100,.16,.053],[1700,.32,.018]]) {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const filter=context.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.value=freq
    filter.Q.value=.6
    const tone=context.createGain()
    tone.gain.value=level
    const lfo=context.createOscillator()
    lfo.frequency.value=rate
    const range=context.createGain()
    range.gain.value=level*.64
    lfo.connect(range).connect(tone.gain)
    source.connect(filter).connect(tone).connect(volume)
    source.start(0,rate*16)
    lfo.start()
  }
}
export async function toggle() {
  if(context?.state==='running') {
    volume.gain.setTargetAtTime(0,context.currentTime,.065)
    await new Promise(resolve=>setTimeout(resolve,320))
    await context.suspend()
    return false
  }
  if(!context) create()
  await context.resume()
  volume.gain.setTargetAtTime(.8,context.currentTime,.5)
  return true
}

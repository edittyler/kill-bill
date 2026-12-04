import * as THREE from 'three';

// All of Bill's sounds are synthesised at startup (no audio files):
// scurrying feet, digging, wrapper crinkle, squeaks and the trap snap.
// They play as 3D positional audio, so you can track Bill by ear.

function makeBuffer(ctx, seconds, fill) {
  const rate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const d = buf.getChannelData(0);
  fill(d, rate);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < d.length; i++) d[i] /= peak;
  return buf;
}

function clicks(d, rate, perSecond, len, tone = 0, lowpass = 0) {
  const n = Math.floor((d.length / rate) * perSecond);
  for (let k = 0; k < n; k++) {
    const start = Math.floor(Math.random() * (d.length - len * rate));
    const amp = 0.4 + Math.random() * 0.6;
    let last = 0;
    for (let i = 0; i < len * rate; i++) {
      const env = Math.exp((-i / (len * rate)) * 5);
      let s = (Math.random() * 2 - 1) * env * amp;
      if (tone) s += Math.sin((i / rate) * Math.PI * 2 * tone) * env * amp * 0.5;
      if (lowpass) {
        last += (s - last) * lowpass;
        s = last;
      }
      d[start + i] += s;
    }
  }
}

export class Sfx {
  constructor(camera) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    const ctx = this.listener.context;
    this.buffers = {
      scurry: makeBuffer(ctx, 1.2, (d, r) => clicks(d, r, 34, 0.006, 0, 0)),
      dig: makeBuffer(ctx, 1.6, (d, r) => clicks(d, r, 14, 0.05, 0, 0.25)),
      crinkle: makeBuffer(ctx, 1.2, (d, r) => clicks(d, r, 60, 0.004, 0, 0.9)),
      // Squirt gun, like a spray bottle trigger: a plastic "tch" as the
      // trigger snaps, then a short, bright "psst" of fine mist (high-passed
      // noise that cuts off cleanly), and a softer click as it springs back.
      squirt: makeBuffer(ctx, 0.3, (d, r) => {
        let a1 = 0;
        let a2 = 0;
        let prev = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / r;
          const n = Math.random() * 2 - 1;
          // Two cascaded one-pole high-pass stages: keep only the airy top end.
          const h1 = n - a1;
          a1 += h1 * 0.25;
          const h2 = h1 - a2;
          a2 += h2 * 0.35;
          const fine = h2 * 0.7 + (h2 - prev) * 0.3;
          prev = h2;
          let env = 0;
          if (t > 0.008 && t < 0.17) {
            const u = (t - 0.008) / 0.162;
            env = Math.min(1, u * 14) * (1 - u * 0.35) * (u > 0.85 ? (1 - u) / 0.15 : 1);
          }
          const tch = t < 0.004 ? (Math.random() * 2 - 1) * (1 - t / 0.004) * 0.9 + Math.sin(2 * Math.PI * 3200 * t) * (1 - t / 0.004) * 0.5 : 0;
          const back = t > 0.2 && t < 0.204 ? (Math.random() * 2 - 1) * (1 - (t - 0.2) / 0.004) * 0.35 : 0;
          d[i] = fine * env + tch + back;
        }
      }),
      squeak: makeBuffer(ctx, 0.35, (d, r) => {
        for (let i = 0; i < d.length; i++) {
          const t = i / r;
          const f = 2600 + Math.sin(t * Math.PI / 0.35) * 1200 + Math.sin(t * 90) * 120;
          const env = Math.sin(Math.min(1, t / 0.35) * Math.PI);
          d[i] = Math.sin(2 * Math.PI * f * t) * env;
        }
      }),
      // Four-on-the-floor disco loop, 120 bpm, two bars: kick, off-beat
      // open hats, claps on 2 and 4, and an octave-bouncing bass line.
      disco: makeBuffer(ctx, 4, (d, r) => {
        const beat = 0.5;
        const bass = [55, 110, 55, 110, 65.4, 130.8, 49, 98];
        for (let i = 0; i < d.length; i++) {
          const t = i / r;
          const b = t % beat;
          const n = Math.floor(t / beat);
          let s = Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-b * 30)) * b) * Math.exp(-b * 9) * 0.9;
          const h = (t + beat / 2) % beat;
          s += (Math.random() * 2 - 1) * Math.exp(-h * 22) * 0.25;
          if (n % 2 === 1) s += (Math.random() * 2 - 1) * Math.exp(-b * 18) * 0.35;
          const e = t % (beat / 2);
          const f = bass[Math.floor(t / (beat / 2)) % bass.length];
          s += Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.18 * Math.exp(-e * 5);
          s += Math.sin(2 * Math.PI * 523 * t) * 0.05 * (Math.floor(t * 2) % 4 === 3 ? 1 : 0) * Math.exp(-e * 8);
          d[i] = s;
        }
      }),
      gong: makeBuffer(ctx, 6, (d, r) => {
        // Inharmonic partials with long, uneven decays + a soft mallet thump.
        const parts = [[92, 1.0, 0.55], [139, 0.8, 0.7], [187, 0.65, 0.9], [251, 0.5, 1.2], [323, 0.4, 1.5], [412, 0.3, 2.0], [529, 0.22, 2.6], [688, 0.15, 3.4]];
        for (let i = 0; i < d.length; i++) {
          const t = i / r;
          let s = 0;
          for (const [f, a, k] of parts) s += a * Math.sin(2 * Math.PI * f * t * (1 + 0.004 * Math.sin(t * 3))) * Math.exp(-t * k);
          s *= 1 + 0.25 * Math.sin(t * 5.3);
          s += (Math.random() * 2 - 1) * Math.exp(-t * 40) * 0.6;
          d[i] = s * Math.min(1, t * 400);
        }
      }),
      snap: makeBuffer(ctx, 0.45, (d, r) => {
        for (let i = 0; i < d.length; i++) {
          const t = i / r;
          d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 90) + Math.sin(2 * Math.PI * 110 * t) * Math.exp(-t * 14) * 0.8;
        }
      }),
    };
    this.started = false;
  }

  resume() {
    if (this.listener.context.state !== 'running') this.listener.context.resume();
    this.started = true;
  }

  // A looping positional source attached to an object (Bill).
  attachLoop(obj) {
    const a = new THREE.PositionalAudio(this.listener);
    a.setRefDistance(3);
    a.setRolloffFactor(1.6);
    a.setDistanceModel('inverse');
    a.setLoop(true);
    obj.add(a);
    return { audio: a, current: null };
  }

  setLoop(loop, name, volume = 1) {
    if (!this.started) return;
    if (loop.current !== name) {
      if (loop.audio.isPlaying) loop.audio.stop();
      loop.current = name;
      if (name) {
        loop.audio.setBuffer(this.buffers[name]);
        loop.audio.play();
      }
    }
    loop.audio.setVolume(volume);
  }

  // A looping positional sound at a world point; returns a stop function.
  loopAt(scene, name, x, y, z, volume = 1) {
    if (!this.started) return () => {};
    const holder = new THREE.Object3D();
    holder.position.set(x, y, z);
    scene.add(holder);
    const a = new THREE.PositionalAudio(this.listener);
    a.setRefDistance(10);
    a.setRolloffFactor(0.8);
    a.setBuffer(this.buffers[name]);
    a.setLoop(true);
    a.setVolume(volume);
    holder.add(a);
    a.play();
    return () => {
      if (a.isPlaying) a.stop();
      holder.removeFromParent();
    };
  }

  // Fire-and-forget positional sound at a world point.
  playAt(scene, name, x, y, z, volume = 1) {
    if (!this.started) return;
    const holder = new THREE.Object3D();
    holder.position.set(x, y, z);
    scene.add(holder);
    const a = new THREE.PositionalAudio(this.listener);
    a.setRefDistance(4);
    a.setRolloffFactor(1.2);
    a.setBuffer(this.buffers[name]);
    a.setVolume(volume);
    a.setPlaybackRate(0.9 + Math.random() * 0.2);
    holder.add(a);
    a.onEnded = () => {
      a.isPlaying = false;
      holder.removeFromParent();
    };
    a.play();
  }
}

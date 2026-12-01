// Sons du jeu. Les bruitages sont des enregistrements (fichiers MP3 dans public/sounds, créés
// avec Fish Audio) : pour en changer un, il suffit de remplacer le fichier en gardant le même
// nom. Si un fichier manque, la flèche, la catapulte et les pièces ont un son de secours
// fabriqué par le programme (plus bas dans ce fichier). Les sons du héros, du givre et des
// pouvoirs ultimes sont eux aussi fabriqués par le programme, sans fichier.

// nom utilisé dans le code -> fichier, volume (0 à 1) et écart minimal entre deux lectures (s)
const RECORDED = {
  arrow: { file: 'fleche', volume: 0.2, gap: 0.06 },
  catapult: { file: 'catapulte', volume: 0.3, gap: 0.15 },
  coins: { file: 'pieces', volume: 0.25, gap: 0.1 },
  impact: { file: 'impact', volume: 0.5, gap: 0.12 },
  bones: { file: 'os', volume: 0.3, gap: 0.09 },
  build: { file: 'construction', volume: 0.6, gap: 0.1 },
  horn: { file: 'cor', volume: 0.38, gap: 0.5 },
  gate: { file: 'porte', volume: 0.6, gap: 0.2 },
};
const AMBIENCE = { file: 'ambiance', volume: 0.2, fade: 3 };

const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
const context = AudioContextClass ? new AudioContextClass() : null;
const master = context?.createGain();
// Un limiteur en sortie évite que le son sature quand beaucoup de bruitages se superposent.
const limiter = context?.createDynamicsCompressor();
if (limiter) {
  limiter.threshold.value = -12;
  limiter.knee.value = 10;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;
  master.connect(limiter).connect(context.destination);
}

const buffers = {}; // nom -> { buffer, start, gain }
const lastPlayed = {};
let silent = false; // vrai pendant les simulations accélérées des tests
let muted = false;
try {
  muted = localStorage.getItem('son-coupe') === '1';
} catch {
  // stockage indisponible (navigation privée) : le réglage ne sera simplement pas retenu
}
if (master) master.gain.value = muted ? 0 : 1;

const ready = () => context && !silent && context.state === 'running';

// Empêche qu'un même son se superpose à lui-même vingt fois dans la même seconde.
function tooSoon(name, gap) {
  const now = context.currentTime;
  if (now - (lastPlayed[name] ?? -1) < gap) return true;
  lastPlayed[name] = now;
  return false;
}

// ---------- Enregistrements ----------

// Mesure un son après chargement : où il commence vraiment (les MP3 ont un court silence au
// début) et de combien l'amplifier pour que tous aient la même force.
function measure(buffer) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  let first = 0;
  while (first < data.length && Math.abs(data[first]) < peak * 0.04) first++;
  return { buffer, start: Math.max(0, first / buffer.sampleRate - 0.005), gain: peak > 0 ? Math.min(6, 0.9 / peak) : 1 };
}

async function load(name, file) {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sounds/${file}.mp3`);
    if (!response.ok) throw new Error(`fichier ${file}.mp3 absent`);
    buffers[name] = measure(await context.decodeAudioData(await response.arrayBuffer()));
  } catch (error) {
    if (import.meta.env.DEV) console.warn(`Son « ${name} » indisponible :`, error.message);
  }
}

// Le jeu démarre sans attendre les sons : chacun devient disponible dès qu'il est chargé.
export const soundsReady = context
  ? Promise.all([...Object.entries(RECORDED).map(([name, def]) => load(name, def.file)), load('ambience', AMBIENCE.file)])
  : Promise.resolve();

function startBuffer(sound, volume, rate = 1) {
  const source = context.createBufferSource();
  source.buffer = sound.buffer;
  source.playbackRate.value = rate;
  const gain = context.createGain();
  gain.gain.value = volume * sound.gain;
  source.connect(gain).connect(master);
  source.start(0, sound.start);
  return gain;
}

// ---------- Sons de secours fabriqués par le programme ----------

// Une seconde de souffle (bruit blanc), matière première des sifflements et des chocs.
const noise = context?.createBuffer(1, context.sampleRate, context.sampleRate);
if (noise) {
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

// Souffle filtré dont la hauteur glisse de `from` à `to` hertz : sifflement, froissement.
function sweep({ at = 0, from, to, length, volume, attack = 0.005, q = 1.2, type = 'bandpass' }) {
  const t = context.currentTime + at;
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + length);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  source.connect(filter).connect(gain).connect(master);
  source.start(t, Math.random() * 0.5);
  source.stop(t + length + 0.02);
}

// Note qui s'éteint : `from` à `to` hertz. Sert aux chocs sourds comme aux tintements.
function tone({ at = 0, from, to = from, length, volume, type = 'sine' }) {
  const t = context.currentTime + at;
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, t);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, t + length);
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  oscillator.connect(gain).connect(master);
  oscillator.start(t);
  oscillator.stop(t + length + 0.02);
}

const SYNTHESIZED = {
  // Flèche : claquement de la corde, puis sifflement bref qui s'éloigne.
  arrow: {
    gap: 0.06,
    make(volume, pitch) {
      tone({ from: 240 * pitch, to: 130 * pitch, length: 0.07, volume: 0.1 * volume, type: 'triangle' });
      sweep({ from: 4200 * pitch, to: 1100 * pitch, length: 0.14, volume: 0.16 * volume, q: 1.6 });
    },
  },
  // Catapulte : le bras de bois claque contre sa butée, la pierre part dans un souffle grave.
  catapult: {
    gap: 0.15,
    make(volume, pitch) {
      sweep({ from: 1800, to: 600, length: 0.05, volume: 0.3 * volume, q: 0.8 });
      tone({ from: 130 * pitch, to: 52 * pitch, length: 0.22, volume: 0.5 * volume });
      sweep({ at: 0.03, from: 260 * pitch, to: 900 * pitch, length: 0.42, volume: 0.22 * volume, attack: 0.12, q: 0.9, type: 'lowpass' });
    },
  },
  // Sort de soin du mage : deux notes douces qui montent.
  heal: {
    gap: 0.4,
    make(volume, pitch) {
      tone({ from: 520 * pitch, to: 780 * pitch, length: 0.28, volume: 0.07 * volume });
      tone({ at: 0.09, from: 780 * pitch, to: 1170 * pitch, length: 0.3, volume: 0.05 * volume });
    },
  },
  // Foudre : un claquement sec, puis un grondement qui roule et s'éteint.
  thunder: {
    gap: 0.3,
    make(volume) {
      sweep({ from: 6000, to: 900, length: 0.09, volume: 0.8 * volume, q: 0.5 });
      sweep({ at: 0.03, from: 1400, to: 90, length: 1.3, volume: 0.6 * volume, attack: 0.02, q: 0.4, type: 'lowpass' });
      tone({ at: 0.02, from: 95, to: 38, length: 1.1, volume: 0.45 * volume });
    },
  },
  // Tour de givre : un souffle aigu et deux notes de cristal.
  frost: {
    gap: 0.5,
    make(volume, pitch) {
      sweep({ from: 5200 * pitch, to: 2600 * pitch, length: 0.3, volume: 0.06 * volume, q: 4 });
      tone({ from: 1760 * pitch, to: 1320 * pitch, length: 0.35, volume: 0.03 * volume });
      tone({ at: 0.06, from: 2637 * pitch, length: 0.25, volume: 0.02 * volume });
    },
  },
  // Épée du héros : sifflement de la lame, puis choc métallique.
  sword: {
    gap: 0.12,
    make(volume, pitch) {
      sweep({ from: 900 * pitch, to: 3600 * pitch, length: 0.1, volume: 0.13 * volume, q: 1.4 });
      tone({ at: 0.09, from: 1900 * pitch, to: 1500 * pitch, length: 0.16, volume: 0.06 * volume, type: 'triangle' });
      tone({ at: 0.09, from: 3120 * pitch, length: 0.1, volume: 0.03 * volume });
    },
  },
  // Boule de feu du magicien : un souffle qui gonfle, sur une note grave.
  fire: {
    gap: 0.15,
    make(volume, pitch) {
      sweep({ from: 300 * pitch, to: 1400 * pitch, length: 0.22, volume: 0.14 * volume, attack: 0.08, q: 0.9, type: 'lowpass' });
      tone({ from: 160 * pitch, to: 70 * pitch, length: 0.2, volume: 0.12 * volume });
    },
  },
  // Pouvoir ultime prêt : quatre notes qui montent.
  ready: {
    gap: 1,
    make(volume) {
      [523, 659, 784, 1047].forEach((note, i) => tone({ at: i * 0.09, from: note, length: 0.3, volume: 0.09 * volume, type: 'triangle' }));
    },
  },
  // Héros à terre : deux notes graves qui tombent.
  fall: {
    gap: 1,
    make(volume) {
      tone({ from: 300, to: 150, length: 0.4, volume: 0.16 * volume, type: 'triangle' });
      tone({ at: 0.2, from: 200, to: 90, length: 0.6, volume: 0.16 * volume, type: 'triangle' });
    },
  },
  // Invocation du roi liche : souffle qui monte sur une note sombre.
  summon: {
    gap: 0.5,
    make(volume, pitch) {
      sweep({ from: 200, to: 900, length: 0.5, volume: 0.18 * volume, attack: 0.2, q: 2 });
      tone({ from: 110 * pitch, to: 82 * pitch, length: 0.6, volume: 0.12 * volume, type: 'sawtooth' });
    },
  },
  // Pièces d'or : deux tintements clairs et rapprochés.
  coins: {
    gap: 0.1,
    make(volume, pitch) {
      for (const [at, note] of [[0, 2637], [0.075, 3136]]) {
        tone({ at, from: note * pitch, length: 0.32, volume: 0.07 * volume });
        tone({ at, from: note * pitch * 2.76, length: 0.12, volume: 0.03 * volume });
      }
    },
  },
};

// ---------- Lecture ----------

// Joue un bruitage. vary : variation aléatoire de hauteur, pour que deux tirs ne sonnent
// jamais exactement pareil. rate : 1 = normal, plus petit = plus grave.
export function play(name, { volume = 1, rate = 1, vary = 0.08 } = {}) {
  if (!ready()) return;
  const pitch = rate * (1 + (Math.random() * 2 - 1) * vary);
  // L'enregistrement passe en premier ; le son fabriqué prend le relais s'il n'y en a pas.
  const sound = buffers[name];
  if (sound) {
    if (!tooSoon(name, RECORDED[name].gap)) startBuffer(sound, RECORDED[name].volume * volume, pitch);
    return;
  }
  const synth = SYNTHESIZED[name];
  if (synth && !tooSoon(name, synth.gap)) synth.make(volume, pitch);
}

// Petit son d'interface (clic de bouton ; plus grave pour un refus).
export function blip(frequency = 620, length = 0.06, volume = 0.1) {
  if (ready()) tone({ from: frequency, to: frequency * 0.6, length, volume, type: 'triangle' });
}

// Ambiance de fond : le même enregistrement rejoué en boucle, chaque reprise fondue dans la
// fin de la précédente pour qu'on n'entende pas le raccord. À appeler à chaque image.
let nextAmbienceAt = 0;
export function tickAudio() {
  const sound = buffers.ambience;
  if (!sound || context.state !== 'running' || context.currentTime < nextAmbienceAt) return;
  const now = context.currentTime;
  const length = sound.buffer.duration - sound.start;
  const fade = Math.min(AMBIENCE.fade, length / 3);
  const level = AMBIENCE.volume * sound.gain;
  const gain = startBuffer(sound, 0);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level, now + fade);
  gain.gain.setValueAtTime(level, now + length - fade);
  gain.gain.linearRampToValueAtTime(0, now + length);
  nextAmbienceAt = now + length - fade;
}

// ---------- Réglages ----------

// Les navigateurs n'autorisent le son qu'après un premier geste du joueur.
function unlock() {
  if (context && context.state === 'suspended' && !document.hidden) context.resume();
}
for (const event of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) {
  window.addEventListener(event, unlock, { passive: true });
}
// Le son se met en pause quand on quitte le jeu (autre onglet, téléphone verrouillé).
document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (document.hidden) context.suspend();
  else context.resume();
});

export const isMuted = () => muted;
export function setMuted(value) {
  muted = value;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.03);
  try {
    localStorage.setItem('son-coupe', muted ? '1' : '0');
  } catch {
    // voir plus haut
  }
}

// Coupe les bruitages le temps d'une simulation accélérée (outils de test).
export const setSilent = (value) => (silent = value);

// Pour les tests : état du moteur audio, niveau sonore en sortie à cet instant (0 = silence,
// 1 = maximum) et mesures de chaque enregistrement chargé.
const meter = context?.createAnalyser();
limiter?.connect(meter);
const meterData = meter ? new Float32Array(meter.fftSize) : null;
function outputLevel() {
  if (!meter) return 0;
  meter.getFloatTimeDomainData(meterData);
  return +Math.max(...meterData.map(Math.abs)).toFixed(3);
}

export const audioReport = () => ({
  state: context?.state ?? 'absent',
  muted,
  level: outputLevel(),
  sounds: Object.fromEntries(
    Object.entries(buffers).map(([name, s]) => [name, { duration: +s.buffer.duration.toFixed(2), start: +s.start.toFixed(3), gain: +s.gain.toFixed(2) }]),
  ),
});

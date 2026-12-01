// Effets visuels : particules (poussière, étincelles, fumée), textes flottants, secousses d'écran.
import * as THREE from 'three';

const MAX_PARTICLES = 500;

// Toutes les particules sont dessinées en une seule fois, sous forme de points ronds et doux.
// `glow` = 1 rend la particule lumineuse (elle éclaire ce qu'il y a derrière au lieu de le cacher).
const vertexShader = /* glsl */ `
  attribute vec4 aColor;
  attribute float aSize;
  attribute float aGlow;
  uniform float uScale;
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = aSize * uScale / max(0.001, -viewPosition.z);
    vColor = aColor;
    vGlow = aGlow;
  }
`;
const fragmentShader = /* glsl */ `
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float alpha = smoothstep(1.0, 0.25, d) * vColor.a;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor.rgb * alpha, alpha * (1.0 - vGlow));
  }
`;

export function createFx(scene, camera) {
  // ---------- Particules ----------
  const position = new Float32Array(MAX_PARTICLES * 3);
  const color = new Float32Array(MAX_PARTICLES * 4);
  const size = new Float32Array(MAX_PARTICLES);
  const glow = new Float32Array(MAX_PARTICLES);
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({ life: 0 }));
  let cursor = 0;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 4).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);

  const tint = new THREE.Color();

  // Fait naître une particule. Tous les réglages sont facultatifs.
  function emit({ x, y, z, vx = 0, vy = 0, vz = 0, life = 0.6, from = 0.2, to = 0.4, hue = 0xffffff, alpha = 1, gravity = 0, drag = 0, lit = 0 }) {
    const p = particles[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    tint.set(hue);
    Object.assign(p, { x, y, z, vx, vy, vz, life, maxLife: life, from, to, r: tint.r, g: tint.g, b: tint.b, alpha, gravity, drag, lit });
  }

  // Gerbe de particules partant d'un point dans toutes les directions.
  function burst(at, count, options) {
    const { speed = 1, up = 0.5, spread = 0.1, ...rest } = options;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const push = speed * (0.4 + Math.random() * 0.6);
      emit({
        x: at.x + (Math.random() - 0.5) * spread,
        y: at.y + (Math.random() - 0.5) * spread,
        z: at.z + (Math.random() - 0.5) * spread,
        vx: Math.cos(angle) * push,
        vy: up * (0.5 + Math.random()),
        vz: Math.sin(angle) * push,
        ...rest,
        life: (rest.life ?? 0.6) * (0.7 + Math.random() * 0.6),
      });
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (p.life <= 0) {
        size[i] = 0;
        color[i * 4 + 3] = 0;
        continue;
      }
      p.life -= dt;
      const slow = Math.max(0, 1 - p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow - p.gravity * dt;
      p.vz *= slow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02 && p.gravity > 0) {
        p.y = 0.02;
        p.vy *= -0.3;
      }
      const age = 1 - Math.max(0, p.life) / p.maxLife;
      position[i * 3] = p.x;
      position[i * 3 + 1] = p.y;
      position[i * 3 + 2] = p.z;
      color[i * 4] = p.r;
      color[i * 4 + 1] = p.g;
      color[i * 4 + 2] = p.b;
      color[i * 4 + 3] = p.alpha * Math.min(1, age * 8) * (1 - age * age);
      size[i] = p.life > 0 ? p.from + (p.to - p.from) * age : 0;
      glow[i] = p.lit;
    }
    for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
  }

  // ---------- Textes flottants (« +5 ») ----------
  const TEXT_HEIGHT = 0.45; // hauteur d'un texte flottant, en cases
  const textTextures = new Map();
  const texts = [];

  function textTexture(text, fill) {
    const id = `${text}|${fill}`;
    if (textTextures.has(id)) return textTextures.get(id);
    const font = '700 52px Georgia, "Times New Roman", serif';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    canvas.width = Math.max(160, Math.ceil(ctx.measureText(text).width) + 30); // l'image s'adapte au texte
    canvas.height = 80;
    ctx.font = font; // changer la taille de l'image remet ses réglages à zéro
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(40, 24, 6, 0.95)';
    ctx.strokeText(text, canvas.width / 2, 42);
    ctx.fillStyle = fill;
    ctx.fillText(text, canvas.width / 2, 42);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.aspect = canvas.width / canvas.height;
    textTextures.set(id, texture);
    return texture;
  }

  function floatText(at, text, fill = '#ffd95a') {
    const map = textTexture(text, fill);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    sprite.position.set(at.x, at.y, at.z);
    sprite.renderOrder = 10;
    scene.add(sprite);
    texts.push({ sprite, life: 1, baseY: at.y, width: TEXT_HEIGHT * map.userData.aspect });
  }

  function updateTexts(dt) {
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt * 1.1;
      const age = 1 - Math.max(0, t.life);
      t.sprite.position.y = t.baseY + age * 0.9;
      t.sprite.material.opacity = Math.min(1, t.life * 2.5);
      const pop = 1 + Math.max(0, 0.25 - age) * 1.6;
      t.sprite.scale.set(t.width * pop, TEXT_HEIGHT * pop, 1);
      if (t.life <= 0) {
        scene.remove(t.sprite);
        t.sprite.material.dispose();
        texts.splice(i, 1);
      }
    }
  }

  // ---------- Secousse d'écran ----------
  let trauma = 0;
  const offset = new THREE.Vector3();

  return {
    emit,
    burst,
    floatText,
    shake: (amount) => (trauma = Math.min(1, trauma + amount)),
    // Décalage à ajouter à la position de la caméra pour cette image.
    cameraOffset() {
      const power = trauma * trauma * 0.35;
      return offset.set((Math.random() - 0.5) * power, (Math.random() - 0.5) * power, (Math.random() - 0.5) * power);
    },
    update(dt) {
      trauma = Math.max(0, trauma - dt * 2.2);
      updateParticles(dt);
      updateTexts(dt);
    },
    // À appeler quand la taille de l'écran change : garde les particules à la bonne taille.
    resize(drawingBufferHeight) {
      material.uniforms.uScale.value = drawingBufferHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    },
    clear() {
      for (const p of particles) p.life = 0;
      for (const t of texts) {
        scene.remove(t.sprite);
        t.sprite.material.dispose();
      }
      texts.length = 0;
    },
  };
}

// Starter: a lit metal ball drops, hits a wet floor, and rings. It only proves that picture, light and sound work.
// Replace all of it with the real film; keep the shape: EV (every event, once) feeds both draw() and sound().
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { stage, ss, clamp, mix, pulse, noise } from '../engine/stage.js';

const EV = { light: .4, hit: 1.6 };
let R, scene, cam, ball, key;

stage({
  dur: 4,
  setup(canvas) {
    R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#07080b'); scene.fog = new THREE.Fog('#07080b', 7, 16);
    scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .25;
    cam = new THREE.PerspectiveCamera(35, 1, .1, 50);
    ball = new THREE.Mesh(new THREE.SphereGeometry(.6, 64, 48), new THREE.MeshPhysicalMaterial({ color: '#e0502a', metalness: .6, roughness: .22, clearcoat: 1 })); ball.castShadow = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#15171c', roughness: .35, metalness: .3 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    key = new THREE.SpotLight('#ffe2c4', 0, 20, .6, .6); key.position.set(3, 6, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); scene.add(ball, floor, key, key.target);
  },
  resize(w, h, d) { R.setPixelRatio(d); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
  draw(t) {
    key.intensity = 260 * ss(EV.light, EV.light + .5, t);
    const k = clamp(t / EV.hit); ball.position.y = t < EV.hit ? mix(4, .6, k * k) : .6 + .5 * Math.abs(Math.sin((t - EV.hit) * 5)) * pulse(t, EV.hit, 1.8);
    const a = mix(.2, 1.1, ss(0, 4, t)), shake = .05 * pulse(t, EV.hit, 7) * Math.sin(t * 60);
    cam.position.set(Math.sin(a) * 6, 1.6 + shake, Math.cos(a) * 6); cam.lookAt(0, 1 + shake, 0); R.render(scene, cam);
  },
  sound(ac, out) {
    const tone = (at, f, len, vol, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len); };
    tone(EV.light, 90, .25, .3, 'square'); tone(EV.hit, 58, .7, 1); for (const [f, v] of [[640, .25], [1480, .14], [2310, .08]]) tone(EV.hit, f, 1.8, v);
    const n = noise(ac, .3), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; g.gain.setValueAtTime(.6, EV.hit); g.gain.exponentialRampToValueAtTime(.0001, EV.hit + .25); n.connect(f).connect(g).connect(out); n.start(EV.hit);
  },
});

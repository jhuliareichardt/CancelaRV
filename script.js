import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =========================================================================
// 0. SINTETIZADOR DE ÁUDIO (BUZZER PIEZOELÉTRICO GPIO 12 - 2000 Hz)
// =========================================================================
let audioCtx = null;
let buzzerMutado = false;
const hudBuzzerDot = document.getElementById('hud-buzzer-dot');
const hudBuzzerState = document.getElementById('hud-buzzer-state');

window.toggleMute = () => {
  buzzerMutado = !buzzerMutado;
  const btn = document.getElementById('btn-mute');
  const iconOn = document.getElementById('icon-sound-on');
  const iconOff = document.getElementById('icon-sound-off');
  const label = document.getElementById('mute-label');

  btn.classList.toggle('muted', buzzerMutado);
  iconOn.style.display = buzzerMutado ? 'none' : 'inline';
  iconOff.style.display = buzzerMutado ? 'inline' : 'none';
  label.textContent = buzzerMutado ? 'Buzzer Mudo' : 'Buzzer Ativo';
};

window.togglePinoutDrawer = () => {
  const drawer = document.getElementById('gpio-drawer');
  const arrow = document.getElementById('gpio-arrow');
  if (!drawer || !arrow) return;
  const aberto = drawer.classList.toggle('open');
  arrow.textContent = aberto ? '▲' : '▼';
};

function tocarBuzzer(duracaoMs, delayInicioMs = 0) {
  setTimeout(() => {
    hudBuzzerDot.classList.add('buzzer-active');
    hudBuzzerState.textContent = `BEEP (${duracaoMs}ms)`;

    if (!buzzerMutado) {
      try {
        if (!audioCtx) {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2000, audioCtx.currentTime);

        gain.gain.setValueAtTime(0.045, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duracaoMs / 1000);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duracaoMs / 1000);
      } catch (e) {}
    }

    setTimeout(() => {
      hudBuzzerDot.classList.remove('buzzer-active');
      hudBuzzerState.textContent = 'STANDBY';
    }, duracaoMs);
  }, delayInicioMs);
}

// =========================================================================
// 1. CONFIGURAÇÃO DA CENA, CÂMERA, RENDERER E ZOOM SUAVE NO CURSOR
// =========================================================================
const container = document.getElementById('cena-3d');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b101d);
scene.fog = new THREE.FogExp2(0x0b101d, 0.023);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 150);
camera.position.set(10.5, 9.2, 13.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enableZoom = false;
controls.rotateSpeed = 0.7;
controls.panSpeed = 0.7;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 3.0;
controls.maxDistance = 32;
controls.target.set(-0.5, 0.8, 0.8);

const cameraPresets = {
  geral:   { pos: new THREE.Vector3(10.5, 9.2, 13.5), target: new THREE.Vector3(-0.5, 0.8, 0.8) },
  cancela: { pos: new THREE.Vector3(2.4, 3.0, 6.2),   target: new THREE.Vector3(-1.9, 1.15, 2.3) },
  aerea:   { pos: new THREE.Vector3(0.0, 17.5, 5.5),  target: new THREE.Vector3(0.0, 0.0, 0.0) }
};
let camAnimando = false;
let camPosAlvo = camera.position.clone();
let camTargetAlvo = controls.target.clone();

window.setCameraPreset = (presetKey) => {
  const p = cameraPresets[presetKey];
  if (!p) return;
  camPosAlvo.copy(p.pos);
  camTargetAlvo.copy(p.target);
  camAnimando = true;
  document.querySelectorAll('.cam-btn').forEach(btn => btn.classList.remove('active'));
  const activeBtn = document.getElementById(`cam-${presetKey}`);
  if (activeBtn) activeBtn.classList.add('active');
};

controls.addEventListener('start', () => { camAnimando = false; });

const zoomRaycaster = new THREE.Raycaster();
const zoomMouseNDC = new THREE.Vector2();
const planoChao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pontoCursor3D = new THREE.Vector3();

renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  camAnimando = false;

  const direcao = Math.sign(e.deltaY);
  if (direcao === 0) return;

  const fatorPasso = 0.06;
  const distanciaAtual = camera.position.distanceTo(controls.target);
  const novaDistancia = THREE.MathUtils.clamp(
    distanciaAtual * (1 + direcao * fatorPasso),
    controls.minDistance,
    controls.maxDistance
  );

  const deltaDistancia = distanciaAtual - novaDistancia;
  if (Math.abs(deltaDistancia) < 0.001) return;

  const rect = renderer.domElement.getBoundingClientRect();
  zoomMouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  zoomMouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  zoomRaycaster.setFromCamera(zoomMouseNDC, camera);
  const atingiuChao = zoomRaycaster.ray.intersectPlane(planoChao, pontoCursor3D);

  if (atingiuChao && direcao < 0) {
    const deslocamentoAlvo = pontoCursor3D.clone().sub(controls.target).multiplyScalar(fatorPasso * 0.85);
    controls.target.add(deslocamentoAlvo);
  }

  const dirVisao = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dirVisao, novaDistancia);
}, { passive: false });

// =========================================================================
// 2. TEXTURAS PROCEDURAIS (ASFALTO, VAGAS, OLED E PLACA MERCOSUL)
// =========================================================================
function criarTexturaAsfalto() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#262b34';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  return tex;
}

function criarTexturaVaga(texto) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, 128, 32);
  return new THREE.CanvasTexture(canvas);
}

function criarTexturaOLED(linha1, linha2, corTexto = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = corTexto;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(linha1, 128, 42);

  ctx.fillStyle = corTexto;
  ctx.font = 'bold 25px "JetBrains Mono", monospace';
  ctx.fillText(linha2, 128, 90);
  return new THREE.CanvasTexture(canvas);
}

function criarTexturaPlaca(textoPlaca) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 84);

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 22);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BRASIL', 128, 15);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 252, 80);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 38px "JetBrains Mono", monospace';
  ctx.fillText(textoPlaca, 128, 63);
  return new THREE.CanvasTexture(canvas);
}

// =========================================================================
// 3. ILUMINAÇÃO CINEMATOGRÁFICA
// =========================================================================
const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.78);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xf8fafc, 1.25);
dirLight.position.set(12, 22, 12);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 45;
const d = 13;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.35);
rimLight.position.set(-12, 8, -10);
scene.add(rimLight);

// =========================================================================
// 4. MATERIAIS COMPARTILHADOS E SISTEMA DE INSPEÇÃO POR CLIQUE
// =========================================================================
const matAsfalto = new THREE.MeshStandardMaterial({ map: criarTexturaAsfalto(), roughness: 0.88, metalness: 0.05 });
const matCalcada = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
const matGrama   = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85 });
const matFaixa   = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
const matAmarelo = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.2 });
const matPreto   = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
const matMetal   = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
const matAzulPCB = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.2 });

const objetosClicaveis = [];
function registrarInfo(mesh, titulo, protocolo, desc) {
  mesh.userData = { titulo, protocolo, desc };
  objetosClicaveis.push(mesh);
}

// =========================================================================
// 5. PÁTIO DO ESTACIONAMENTO, VAGAS E PAISAGISMO
// =========================================================================
const piso = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 18), matAsfalto);
piso.position.y = -0.15;
piso.receiveShadow = true;
scene.add(piso);

const bordaBase = new THREE.Mesh(
  new THREE.BoxGeometry(22.4, 0.26, 18.4),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
);
bordaBase.position.y = -0.18;
scene.add(bordaBase);

function criarCanteiro(x, z, larg, prof, temGrama = true) {
  const calc = new THREE.Mesh(new THREE.BoxGeometry(larg, 0.14, prof), matCalcada);
  calc.position.set(x, 0.07, z);
  calc.receiveShadow = true;
  calc.castShadow = true;
  scene.add(calc);

  if (temGrama) {
    const grama = new THREE.Mesh(new THREE.BoxGeometry(larg - 0.45, 0.17, prof - 0.45), matGrama);
    grama.position.set(x, 0.085, z);
    grama.receiveShadow = true;
    scene.add(grama);
  }
}

criarCanteiro(-4.2, 4.2, 3.6, 5.2, false);
const gramaEsqFrente = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.17, 4.6), matGrama);
gramaEsqFrente.position.set(-5.15, 0.085, 4.2);
gramaEsqFrente.receiveShadow = true;
scene.add(gramaEsqFrente);

criarCanteiro(5.4, 4.2, 6.2, 5.2, true);
criarCanteiro(-7.8, -3.5, 2.2, 7.2, true);
criarCanteiro(7.8, -3.5, 2.2, 7.2, true);

for (let z = -6.5; z <= 7.0; z += 1.3) {
  const traco = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.65), new THREE.MeshStandardMaterial({ color: 0xfbbf24 }));
  traco.position.set(0, 0.008, z);
  scene.add(traco);
}

const linhaRetencao = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.015, 0.22), matFaixa);
linhaRetencao.position.set(-1.1, 0.008, 3.05);
scene.add(linhaRetencao);

for (let i = 0; i < 4; i++) {
  const zVaga = -5.6 + i * 1.45;
  const faixaEsq = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.015, 0.09), matFaixa);
  faixaEsq.position.set(-5.3, 0.008, zVaga);
  scene.add(faixaEsq);

  const faixaDir = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.015, 0.09), matFaixa);
  faixaDir.position.set(5.3, 0.008, zVaga);
  scene.add(faixaDir);

  const labelEsq = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.28),
    new THREE.MeshBasicMaterial({ map: criarTexturaVaga(`VAGA 0${i + 1}`), transparent: true })
  );
  labelEsq.rotation.x = -Math.PI / 2;
  labelEsq.rotation.z = Math.PI / 2;
  labelEsq.position.set(-4.3, 0.01, zVaga + 0.72);
  scene.add(labelEsq);

  const labelDir = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.28),
    new THREE.MeshBasicMaterial({ map: criarTexturaVaga(`VAGA 0${i + 5}`), transparent: true })
  );
  labelDir.rotation.x = -Math.PI / 2;
  labelDir.rotation.z = -Math.PI / 2;
  labelDir.position.set(4.3, 0.01, zVaga + 0.72);
  scene.add(labelDir);
}

function criarArvore(x, z, escala = 1) {
  const grupo = new THREE.Group();
  grupo.position.set(x, 0.14, z);
  grupo.scale.setScalar(escala);

  const tronco = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.13, 0.45, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.9 })
  );
  tronco.position.y = 0.22;
  tronco.castShadow = true;
  grupo.add(tronco);

  const coresCopa = [0x365314, 0x4d7c0f, 0x65a30d];
  for (let i = 0; i < 3; i++) {
    const copa = new THREE.Mesh(
      new THREE.ConeGeometry(0.62 - i * 0.12, 0.75, 7),
      new THREE.MeshStandardMaterial({ color: coresCopa[i], flatShading: true, roughness: 0.8 })
    );
    copa.position.y = 0.65 + i * 0.38;
    copa.rotation.y = i * 0.7;
    copa.castShadow = true;
    grupo.add(copa);
  }
  scene.add(grupo);
}

criarArvore(4.2, 5.3, 1.05);
criarArvore(6.1, 3.4, 0.9);
criarArvore(7.2, 5.2, 1.15);
criarArvore(-7.8, -5.6, 1.0);
criarArvore(7.8, -5.6, 1.0);

function criarPoste(x, z, dirX) {
  const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 3.3, 12), matPreto);
  mastro.position.set(x, 1.65, z);
  mastro.castShadow = true;
  scene.add(mastro);

  const braco = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.06), matPreto);
  braco.position.set(x + dirX * 0.42, 3.25, z);
  scene.add(braco);

  const luminaria = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.06, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 1.5 })
  );
  luminaria.position.set(x + dirX * 0.78, 3.21, z);
  scene.add(luminaria);

  const luzPoste = new THREE.PointLight(0xbae6fd, 2.2, 7.5, 1.8);
  luzPoste.position.set(x + dirX * 0.78, 3.0, z);
  scene.add(luzPoste);
}

criarPoste(-2.6, 5.2, 1);
criarPoste(2.6, 5.2, -1);
criarPoste(-2.6, -1.8, 1);
criarPoste(2.6, -1.8, -1);

// =========================================================================
// 6. GUARITA DE CONTROLE (ESP32 DEVKIT V1 VISÍVEL + NODE-RED + CÂMERA LPR)
// =========================================================================
const guaritaGrupo = new THREE.Group();
guaritaGrupo.position.set(-3.65, 0.14, 3.9);
scene.add(guaritaGrupo);

const corpoGuarita = new THREE.Mesh(
  new THREE.BoxGeometry(1.55, 1.95, 1.85),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 })
);
corpoGuarita.position.y = 0.975;
corpoGuarita.castShadow = true;
corpoGuarita.receiveShadow = true;
guaritaGrupo.add(corpoGuarita);

registrarInfo(
  corpoGuarita,
  "Guarita & Central ESP32 DevKit V1",
  "ESP32 • 240 MHz",
  "Microcontrolador ESP32 (arquitetura Tensilica LX6 Dual-Core 32-bit, até 240 MHz) programado em C++ via PlatformIO, conectado via USB Serial (COM9 @ 115200 bps) ao Node-RED."
);

const tetoGuarita = new THREE.Mesh(
  new THREE.BoxGeometry(1.8, 0.18, 2.1),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
);
tetoGuarita.position.y = 2.02;
tetoGuarita.castShadow = true;
guaritaGrupo.add(tetoGuarita);

const faixaMarquise = new THREE.Mesh(
  new THREE.BoxGeometry(1.82, 0.04, 2.12),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 })
);
faixaMarquise.position.y = 1.94;
guaritaGrupo.add(faixaMarquise);

const janela = new THREE.Mesh(
  new THREE.BoxGeometry(0.05, 0.85, 1.32),
  new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.2,
    roughness: 0.1,
    metalness: 0.4,
    transparent: true,
    opacity: 0.42
  })
);
janela.position.set(0.78, 1.22, 0);
guaritaGrupo.add(janela);

const bancadaInterna = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.08, 1.35),
  new THREE.MeshStandardMaterial({ color: 0x1e293b })
);
bancadaInterna.position.set(0.45, 0.85, 0);
guaritaGrupo.add(bancadaInterna);

const placaESP32 = new THREE.Mesh(
  new THREE.BoxGeometry(0.28, 0.04, 0.52),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
);
placaESP32.position.set(0.52, 0.91, 0.28);
guaritaGrupo.add(placaESP32);

const blindagemESP32 = new THREE.Mesh(
  new THREE.BoxGeometry(0.18, 0.03, 0.22),
  matMetal
);
blindagemESP32.position.set(0.52, 0.94, 0.24);
guaritaGrupo.add(blindagemESP32);

registrarInfo(
  placaESP32,
  "Microcontrolador ESP32 DevKit V1",
  "COM9 • 115200 bps",
  "Executa a leitura SPI do RFID MFRC522, recebe o OCR da Câmera LPR, mede distância no HC-SR04 e comanda o PWM do servo SG90."
);

const monitorNodeRed = new THREE.Mesh(
  new THREE.BoxGeometry(0.06, 0.36, 0.52),
  new THREE.MeshStandardMaterial({
    color: 0x020617,
    emissive: 0x10b981,
    emissiveIntensity: 0.45
  })
);
monitorNodeRed.position.set(0.42, 1.12, -0.26);
monitorNodeRed.rotation.y = 0.25;
guaritaGrupo.add(monitorNodeRed);

// CÂMERA LPR EM CIMA DA GUARITA + FEIXE DE LUZ DE LEITURA DE PLACA
const suporteCam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.35), matPreto);
suporteCam.position.set(0.55, 2.22, -0.55);
guaritaGrupo.add(suporteCam);

const cameraSeg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.16), matFaixa);
cameraSeg.position.set(0.65, 2.38, -0.55);
guaritaGrupo.add(cameraSeg);

registrarInfo(
  cameraSeg,
  "Câmera Inteligente LPR (Reconhecimento de Placas)",
  "OCR • Reconhecimento Óptico",
  "Realiza a captura óptica e reconhecimento de caracteres (OCR) da placa veicular na faixa de retenção, liberando automaticamente placas cadastradas."
);

const lenteCam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16),
  new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 })
);
lenteCam.rotation.x = Math.PI / 2;
lenteCam.position.set(0, 0, 0.18);
cameraSeg.add(lenteCam);

const ledRec = new THREE.Mesh(
  new THREE.SphereGeometry(0.025, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xef4444 })
);
ledRec.position.set(0.12, 0.06, 0.12);
cameraSeg.add(ledRec);

// Pivô do feixe ancorado na ponta da lente da câmera, apontando dinamicamente para a placa do carro
const lprBeamPivot = new THREE.Group();
scene.add(lprBeamPivot);

const lprBeamMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.0,
  side: THREE.DoubleSide,
  depthWrite: false
});
// Cone com ponta (ápice) na origem (0,0,0) e boca abrindo ao longo do eixo +Z
const lprConeGeo = new THREE.ConeGeometry(0.45, 1.0, 24, 1, true);
lprConeGeo.translate(0, -0.5, 0);
lprConeGeo.rotateX(-Math.PI / 2);
const lprBeam = new THREE.Mesh(lprConeGeo, lprBeamMat);
lprBeamPivot.add(lprBeam);

const lprSpotLight = new THREE.SpotLight(0x38bdf8, 0, 10, Math.PI / 7, 0.5, 1.2);
lprBeamPivot.add(lprSpotLight);
lprSpotLight.target.position.set(0, 0, 1);
lprBeamPivot.add(lprSpotLight.target);

let lprScanTimer = 0;

// =========================================================================
// 7. TOTEM DA CANCELA IOT (OLED + HC-SR04 + RFID + SERVO SG90 + BUZZER)
// =========================================================================
const cancelaBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.82), matPreto);
cancelaBase.position.set(-2.65, 0.18, 2.3);
scene.add(cancelaBase);

const gabinete = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.52, 0.56), matAmarelo);
gabinete.position.set(-2.65, 0.97, 2.3);
gabinete.castShadow = true;
scene.add(gabinete);

registrarInfo(
  gabinete,
  "Servomotor TowerPro SG90 (GPIO 13)",
  "PWM • GPIO 13",
  "Atuador mecânico controlado via biblioteca ESP32Servo. Posiciona a cancela em 0° (fechada) e 90° (aberta) mediante validação RFID ou LPR."
);

const tampaGab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), matPreto);
tampaGab.position.set(-2.65, 1.76, 2.3);
scene.add(tampaGab);

const oledMat = new THREE.MeshBasicMaterial({
  map: criarTexturaOLED('AGUARDANDO TAG', 'FECHADA 0°', '#ef4444')
});
const displayOLED = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.22), oledMat);
displayOLED.position.set(-2.65, 1.58, 2.585);
scene.add(displayOLED);

const placaHC = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.05), matAzulPCB);
placaHC.position.set(-2.65, 1.34, 2.6);
scene.add(placaHC);

const olhoGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.07, 16);
const olho1 = new THREE.Mesh(olhoGeo, matMetal);
olho1.rotation.x = Math.PI / 2;
olho1.position.set(-2.73, 1.34, 2.63);
scene.add(olho1);

const olho2 = olho1.clone();
olho2.position.set(-2.57, 1.34, 2.63);
scene.add(olho2);

registrarInfo(
  placaHC,
  "Sensor Ultrassônico HC-SR04",
  "TRIG 4 • ECHO 34",
  "Opera em 40 kHz calculando distância pelo tempo de eco: (duracao * 0.0343) / 2.0. Aciona o bloqueio anti-esmagamento se distância < 5,0 cm."
);

const feixeMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.14,
  side: THREE.DoubleSide,
  depthWrite: false
});
const feixeUltrassom = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 20, 1, true), feixeMat);
feixeUltrassom.rotation.z = -Math.PI / 2;
feixeUltrassom.position.set(-1.3, 1.15, 2.3);
scene.add(feixeUltrassom);

const placaRFID = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.05), matAzulPCB);
placaRFID.position.set(-2.65, 1.0, 2.6);
scene.add(placaRFID);

registrarInfo(
  placaRFID,
  "Leitor RFID MFRC522 (13,56 MHz)",
  "SPI • GPIOs 5,18,19,22,23",
  "Autenticação sem contato via protocolo SPI. Valida os UIDs cadastrados no firmware: Tag 1 (B3 28 BD 40) e Tag 2 (86 7F D0 19)."
);

const rfWaveMat = new THREE.MeshBasicMaterial({
  color: 0x10b981,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide
});
const rfWaveRing = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.12, 24), rfWaveMat);
rfWaveRing.position.set(-2.65, 1.0, 2.64);
scene.add(rfWaveRing);
let rfWaveProgress = 0;

const ledMat = new THREE.MeshStandardMaterial({
  color: 0xef4444,
  emissive: 0xef4444,
  emissiveIntensity: 1.8
});
const ledStatus = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 14), ledMat);
ledStatus.position.set(-2.73, 1.13, 2.635);
scene.add(ledStatus);

const buzzerMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(0.048, 0.048, 0.045, 16),
  matPreto
);
buzzerMesh.rotation.x = Math.PI / 2;
buzzerMesh.position.set(-2.57, 1.13, 2.63);
scene.add(buzzerMesh);

registrarInfo(
  buzzerMesh,
  "Buzzer (GPIO 12) & LED (GPIO 2)",
  "Sinalização Audiovisual",
  "LED (GPIO 2) permanece HIGH enquanto a cancela está aberta. Buzzer (GPIO 12) emite bipe duplo de 100ms na liberação e bipe longo de 300ms em acesso negado ou bloqueio."
);

const mancal = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.22), matPreto);
mancal.position.set(-2.32, 1.4, 2.3);
scene.add(mancal);

const pivoCancela = new THREE.Group();
pivoCancela.position.set(-2.25, 1.4, 2.3);
scene.add(pivoCancela);

const numListras = 14;
const largListra = 0.25;
for (let i = 0; i < numListras; i++) {
  const seg = new THREE.Mesh(
    new THREE.BoxGeometry(largListra, 0.13, 0.09),
    i % 2 === 0 ? matAmarelo : matPreto
  );
  seg.position.set((i + 0.5) * largListra, 0, 0);
  seg.castShadow = true;
  pivoCancela.add(seg);

  registrarInfo(
    seg,
    "Barreira Articulada Anti-Esmagamento",
    "0° a 90° • HC-SR04",
    "Permanece travada em 90° enquanto o sensor ultrassônico detectar distância < 5,0 cm, fechando automaticamente após a passagem livre."
  );
}

const pontaCancela = new THREE.Mesh(
  new THREE.SphereGeometry(0.065, 12, 12),
  ledMat
);
pontaCancela.position.set(numListras * largListra + 0.04, 0, 0);
pivoCancela.add(pontaCancela);

// =========================================================================
// 8. VEÍCULOS DETALHADOS (COM PLACA MERCOSUL, FARÓIS, LANTERNAS E VIDROS)
// =========================================================================
function criarVeiculo(corHex, x, z, rotY, ehCaminhao = false, comFarois = false, placaTexto = null) {
  const grupo = new THREE.Group();
  grupo.position.set(x, 0, z);
  grupo.rotation.y = rotY;

  const compChassi = ehCaminhao ? 2.65 : 2.15;
  const chassi = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.44, compChassi),
    new THREE.MeshStandardMaterial({ color: corHex, roughness: 0.28, metalness: 0.2 })
  );
  chassi.position.y = 0.36;
  chassi.castShadow = true;
  grupo.add(chassi);

  const cabine = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.42, ehCaminhao ? 0.88 : 1.12),
    new THREE.MeshStandardMaterial({ color: ehCaminhao ? 0xf8fafc : corHex, roughness: 0.25, metalness: 0.15 })
  );
  cabine.position.set(0, 0.74, ehCaminhao ? 0.78 : -0.08);
  cabine.castShadow = true;
  grupo.add(cabine);

  const vidro = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.3, ehCaminhao ? 0.9 : 1.14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 })
  );
  vidro.position.set(0, 0.74, ehCaminhao ? 0.78 : -0.08);
  grupo.add(vidro);

  const zFrente = compChassi / 2 + 0.01;
  const zTras = -compChassi / 2 - 0.01;

  if (placaTexto) {
    const placaMat = new THREE.MeshBasicMaterial({ map: criarTexturaPlaca(placaTexto) });
    const placaMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), placaMat);
    placaMesh.position.set(0, 0.31, zFrente + 0.005);
    grupo.add(placaMesh);
    grupo.userData.placaMesh = placaMesh;
  }

  const farolMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: comFarois ? 2.2 : 0.4
  });
  const lanternaMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: comFarois ? 1.8 : 0.4
  });

  [-0.38, 0.38].forEach(lx => {
    const farol = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.04), farolMat);
    farol.position.set(lx, 0.42, zFrente);
    grupo.add(farol);

    const lanterna = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.04), lanternaMat);
    lanterna.position.set(lx, 0.42, zTras);
    grupo.add(lanterna);
  });

  if (comFarois) {
    const spotFarol = new THREE.SpotLight(0xe0f2fe, 5.5, 9, Math.PI / 5, 0.5, 1.5);
    spotFarol.position.set(0, 0.5, zFrente);
    spotFarol.target.position.set(0, 0.0, zFrente + 4);
    grupo.add(spotFarol);
    grupo.add(spotFarol.target);
  }

  const pneuGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.15, 16);
  const calotaGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12);
  const posRodas = [[-0.58, 0.21, 0.68], [0.58, 0.21, 0.68], [-0.58, 0.21, -0.68], [0.58, 0.21, -0.68]];
  posRodas.forEach(([rx, ry, rz]) => {
    const pneu = new THREE.Mesh(pneuGeo, matPreto);
    pneu.rotation.z = Math.PI / 2;
    pneu.position.set(rx, ry, rz);
    grupo.add(pneu);

    const calota = new THREE.Mesh(calotaGeo, matMetal);
    calota.rotation.z = Math.PI / 2;
    calota.position.set(rx, ry, rz);
    grupo.add(calota);
  });

  scene.add(grupo);
  return grupo;
}

criarVeiculo(0x2563eb, -5.3, -2.7, Math.PI / 2, true, false);
criarVeiculo(0xd97706, 5.3, -4.15, -Math.PI / 2, false, false);

const Z_FORA_RUA      = 9.5;
const Z_INICIAL_CARRO = 4.7;
const Z_SOB_CANCELA   = 2.3;
const Z_DENTRO_PATIO  = -1.6;

const carroBranco = criarVeiculo(0xf8fafc, -1.1, Z_INICIAL_CARRO, Math.PI, false, true, 'ABC-1D23');

registrarInfo(
  carroBranco.children[0],
  "Veículo de Teste (RFID + Placa ABC-1D23)",
  "UID / LPR OCR",
  "Equipado com transponder RFID de 13,56 MHz e placa dianteira padrão Mercosul (ABC-1D23) lida pela câmera LPR sobre a guarita."
);

const CORES_CARROS = [0xf8fafc, 0x38bdf8, 0xe2e8f0, 0xfbbf24, 0xa78bfa];
let indiceCorCarro = 0;

function chamarNovoCarro(corFixa = null, placaTexto = 'ABC-1D23') {
  if (corFixa !== null) {
    carroBranco.children[0].material.color.setHex(corFixa);
    carroBranco.children[1].material.color.setHex(corFixa);
  } else {
    indiceCorCarro = (indiceCorCarro + 1) % CORES_CARROS.length;
    carroBranco.children[0].material.color.setHex(CORES_CARROS[indiceCorCarro]);
    carroBranco.children[1].material.color.setHex(CORES_CARROS[indiceCorCarro]);
  }
  if (carroBranco.userData.placaMesh) {
    carroBranco.userData.placaMesh.material.map.dispose();
    carroBranco.userData.placaMesh.material.map = criarTexturaPlaca(placaTexto);
    carroBranco.userData.placaMesh.material.needsUpdate = true;
  }
  carroBranco.position.z = Z_FORA_RUA;
}

// =========================================================================
// 9. LÓGICA DE SIMULAÇÃO IOT (EXATA DO FIRMWARE main.cpp + LPR)
// =========================================================================
const terminalLogs = document.getElementById('terminal-logs');
const badgeStatus = document.getElementById('badge-status');
const statusTexto = document.getElementById('status-texto');
const distanciaValor = document.getElementById('distancia-valor');
const distanciaBarra = document.getElementById('distancia-barra');
const hudLedDot = document.getElementById('hud-led-dot');
const hudLedState = document.getElementById('hud-led-state');

const btnObstaculo = document.querySelector('.btn-obs');

let anguloAlvo = 0;
let zAlvoCarro = Z_INICIAL_CARRO;
let cancelaAberta = false;
let obstaculoAtivo = false;
let timerFechamento = null;
let timerLPR = null;

function atualizarBotaoObstaculo() {
  if (!btnObstaculo) return;
  btnObstaculo.disabled = !cancelaAberta;
  btnObstaculo.title = cancelaAberta
    ? 'Simular veículo/objeto parado sob a cancela aberta (< 5,0 cm)'
    : 'Libere a passagem primeiro para testar o anti-esmagamento';
}

function dispararOndaRF(corHex) {
  rfWaveMat.color.setHex(corHex);
  rfWaveProgress = 0.01;
}

function syntaxHighlightJSON(obj) {
  const json = JSON.stringify(obj);
  return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, (match) => {
    let cls = 'json-num';
    if (/^"/.test(match)) {
      cls = /:$/.test(match) ? 'json-key' : 'json-str';
    }
    return `<span class="${cls}">${match}</span>`;
  });
}

function atualizarJSON(payload) {
  const agora = new Date();
  const hora = agora.toTimeString().split(' ')[0];
  const linha = document.createElement('div');
  linha.className = 'log-line latest';
  linha.innerHTML = `<span class="log-time">[${hora}]</span>${syntaxHighlightJSON(payload)}`;

  Array.from(terminalLogs.children).forEach(el => el.classList.remove('latest'));
  terminalLogs.appendChild(linha);

  while (terminalLogs.children.length > 3) {
    terminalLogs.removeChild(terminalLogs.firstChild);
  }
  terminalLogs.scrollTop = terminalLogs.scrollHeight;
}

function atualizarTelemetriaDistancia(cm) {
  const bloqueado = cm < 5.0;
  distanciaValor.textContent = `${cm.toFixed(1)} cm`;
  distanciaValor.classList.toggle('danger', bloqueado);

  const pct = Math.min(100, Math.max(5, (cm / 60) * 100));
  distanciaBarra.style.width = `${pct}%`;
  distanciaBarra.classList.toggle('danger', bloqueado);

  feixeMat.color.setHex(bloqueado ? 0xef4444 : 0x38bdf8);
  feixeMat.opacity = bloqueado ? 0.34 : 0.14;
}

function atualizarLED(ligado) {
  hudLedDot.classList.toggle('led-on', ligado);
  hudLedState.textContent = ligado ? 'HIGH (3.3V)' : 'LOW (0V)';
}

function atualizarEstadoVisual(tipo, textoBadge, oledLinha1, oledLinha2, corHex) {
  badgeStatus.className = `glass-panel ${tipo}`;
  statusTexto.textContent = textoBadge;
  ledMat.color.setHex(corHex);
  ledMat.emissive.setHex(corHex);

  if (oledMat.map) oledMat.map.dispose();
  const cssHex = '#' + corHex.toString(16).padStart(6, '0');
  oledMat.map = criarTexturaOLED(oledLinha1, oledLinha2, cssHex);
  oledMat.needsUpdate = true;
}

atualizarJSON({ topico: "ctw/cancela/status", status: "online" });
atualizarTelemetriaDistancia(54.0);
atualizarLED(false);
atualizarBotaoObstaculo();

window.aproximarTagAutorizada = (uidTag = 'B3 28 BD 40') => {
  clearTimeout(timerFechamento);
  clearTimeout(timerLPR);
  obstaculoAtivo = false;
  lprScanTimer = 0;

  if (carroBranco.position.z < 1.0) {
    chamarNovoCarro();
  }

  cancelaAberta = true;
  anguloAlvo = Math.PI / 2;
  atualizarBotaoObstaculo();

  dispararOndaRF(0x10b981);
  atualizarLED(true);
  tocarBuzzer(100, 0);
  tocarBuzzer(100, 150);

  atualizarEstadoVisual('status-open', 'CANCELA ABERTA', 'ACESSO LIBERADO', 'ABERTA 90°', 0x10b981);
  atualizarJSON({ topico: "ctw/cancela/eventos", evento: "acesso_permitido", tag: uidTag });

  zAlvoCarro = Z_DENTRO_PATIO;
  atualizarTelemetriaDistancia(54.0);

  timerFechamento = setTimeout(() => {
    if (!obstaculoAtivo) fecharCancela();
  }, 6500);
};

window.simularLeituraPlaca = (placa = 'ABC-1D23') => {
  clearTimeout(timerFechamento);
  clearTimeout(timerLPR);
  obstaculoAtivo = false;

  chamarNovoCarro(0x0284c7, placa);
  zAlvoCarro = Z_INICIAL_CARRO;

  lprScanTimer = 1.6;
  atualizarEstadoVisual('status-warn', `LENDO PLACA (${placa})...`, 'CAMERA LPR', 'ESCANEANDO...', 0x38bdf8);
  atualizarJSON({ topico: "ctw/cancela/lpr", status: "capturando_placa", placa: placa });

  timerLPR = setTimeout(() => {
    cancelaAberta = true;
    anguloAlvo = Math.PI / 2;
    atualizarBotaoObstaculo();

    atualizarLED(true);
    tocarBuzzer(100, 0);
    tocarBuzzer(100, 150);

    atualizarEstadoVisual('status-open', 'CANCELA ABERTA', `PLACA ${placa}`, 'LPR LIBERADO', 0x10b981);
    atualizarJSON({ topico: "ctw/cancela/eventos", evento: "acesso_placa_lpr", placa: placa });

    zAlvoCarro = Z_DENTRO_PATIO;
    atualizarTelemetriaDistancia(54.0);

    timerFechamento = setTimeout(() => {
      if (!obstaculoAtivo) fecharCancela();
    }, 6500);
  }, 1300);
};

window.aproximarTagNegada = () => {
  clearTimeout(timerLPR);
  if (carroBranco.position.z < 1.0) {
    chamarNovoCarro();
  }

  dispararOndaRF(0xef4444);
  tocarBuzzer(300, 0);

  atualizarEstadoVisual('status-closed', 'ACESSO NEGADO — TAG NÃO CADASTRADA', 'ACESSO NEGADO', 'UID INVALIDO', 0xef4444);
  atualizarJSON({ topico: "ctw/cancela/eventos", evento: "acesso_negado", tag: "9F 41 C2 08" });

  if (!cancelaAberta) {
    atualizarLED(false);
    zAlvoCarro = Z_INICIAL_CARRO;
  }
};

window.simularObstaculo = () => {
  if (!cancelaAberta) return;

  obstaculoAtivo = true;
  clearTimeout(timerFechamento);

  zAlvoCarro = Z_SOB_CANCELA;
  anguloAlvo = Math.PI / 2;
  atualizarTelemetriaDistancia(3.1);
  tocarBuzzer(300, 0);

  atualizarLED(true);
  atualizarEstadoVisual('status-warn', 'BLOQUEIO ANTI-ESMAGAMENTO (< 5,0 cm)', 'OBSTACULO < 5CM', 'TRAVADA 90°', 0xf59e0b);
  atualizarJSON({ topico: "ctw/cancela/alertas", alerta: "objeto_bloqueando" });
};

window.liberarPassagem = () => {
  obstaculoAtivo = false;
  atualizarTelemetriaDistancia(54.0);

  if (cancelaAberta) {
    zAlvoCarro = Z_DENTRO_PATIO;
    atualizarEstadoVisual('status-open', 'CAMINHO LIVRE — FECHANDO EM 3.5s...', 'CAMINHO LIVRE', 'FECHANDO...', 0x10b981);
    clearTimeout(timerFechamento);
    timerFechamento = setTimeout(fecharCancela, 3500);
  } else {
    zAlvoCarro = Z_INICIAL_CARRO;
    atualizarLED(false);
    atualizarEstadoVisual('status-closed', 'CANCELA FECHADA', 'AGUARDANDO TAG', 'FECHADA 0°', 0xef4444);
  }
};

function fecharCancela() {
  if (obstaculoAtivo) return;
  cancelaAberta = false;
  anguloAlvo = 0;
  atualizarBotaoObstaculo();
  atualizarLED(false);
  atualizarEstadoVisual('status-closed', 'CANCELA FECHADA', 'AGUARDANDO TAG', 'FECHADA 0°', 0xef4444);
  atualizarJSON({ topico: "ctw/cancela/eventos", evento: "cancela_fechada" });
}

// =========================================================================
// 10. INTERATIVIDADE RAYCASTER (CLIQUE NOS COMPONENTES 3D PARA INSPECIONAR)
// =========================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const painelInfo = document.getElementById('painel-info');

function atualizarPointer(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener('pointermove', (e) => {
  atualizarPointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objetosClicaveis);
  renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  atualizarPointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objetosClicaveis);
  if (hits.length > 0 && painelInfo) {
    const data = hits[0].object.userData;
    document.getElementById('info-titulo').textContent = data.titulo;
    document.getElementById('info-badge').textContent = data.protocolo;
    document.getElementById('info-desc').textContent = data.desc;

    painelInfo.classList.remove('highlight-card');
    void painelInfo.offsetWidth;
    painelInfo.classList.add('highlight-card');
  }
});

// =========================================================================
// 11. LOOP DE ANIMAÇÃO E REDIMENSIONAMENTO RESPONSIVO
// =========================================================================
const clock = new THREE.Clock();
const posLenteMundo = new THREE.Vector3();
const posPlacaMundo = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const t = clock.getElapsedTime();

  pivoCancela.rotation.z += (anguloAlvo - pivoCancela.rotation.z) * 0.1;
  carroBranco.position.z += (zAlvoCarro - carroBranco.position.z) * 0.018;

  // Faz a câmera em cima da guarita rastrear a placa e dispara o cone de luz direto da lente
  if (carroBranco.userData.placaMesh) {
    carroBranco.userData.placaMesh.getWorldPosition(posPlacaMundo);
  } else {
    posPlacaMundo.set(carroBranco.position.x, 0.31, carroBranco.position.z - 1.08);
  }
  cameraSeg.lookAt(posPlacaMundo);

  if (lprScanTimer > 0) {
    lprScanTimer -= dt;
    lenteCam.getWorldPosition(posLenteMundo);
    lprBeamPivot.position.copy(posLenteMundo);
    lprBeamPivot.lookAt(posPlacaMundo);
    lprBeam.scale.set(1, 1, posLenteMundo.distanceTo(posPlacaMundo));

    const pulso = 0.28 + Math.sin(t * 28) * 0.14;
    lprBeamMat.opacity = Math.max(0.1, pulso);
    lprSpotLight.intensity = 14 + Math.sin(t * 28) * 6;
    lenteCam.material.emissiveIntensity = 2.5;
  } else {
    lprBeamMat.opacity = 0;
    lprSpotLight.intensity = 0;
    lenteCam.material.emissiveIntensity = 0.6;
  }

  if (obstaculoAtivo) {
    feixeMat.opacity = 0.22 + Math.sin(t * 8) * 0.12;
  }

  if (rfWaveProgress > 0 && rfWaveProgress < 1) {
    rfWaveProgress += 0.035;
    const escala = 1 + rfWaveProgress * 2.6;
    rfWaveRing.scale.set(escala, escala, 1);
    rfWaveMat.opacity = (1 - rfWaveProgress) * 0.85;
  } else {
    rfWaveProgress = 0;
    rfWaveMat.opacity = 0;
  }

  if (camAnimando) {
    camera.position.lerp(camPosAlvo, 0.07);
    controls.target.lerp(camTargetAlvo, 0.07);
    if (camera.position.distanceTo(camPosAlvo) < 0.05) {
      camAnimando = false;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

animate();
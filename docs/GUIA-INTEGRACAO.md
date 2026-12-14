# Guia de Integração e Deploy — Gêmeo Digital WebAR (MA77 / SENAI)

> **Responsável por este documento e pelo `index.html`:** João (WebAR / A-Frame / AR.js / HUD)
> **Objetivo:** permitir que Victor (`script.js`), Julia (`assets/`) e Jhulia (`style.css` e `README.md`)
> acoplem suas partes **sem editar a cena 3D** e sem conflito de merge.

---

## 1. Divisão de responsabilidades (contrato de trabalho)

| Arquivo / pasta | Dono | O que entrega | Pode editar `index.html`? |
|---|---|---|---|
| `index.html` | **João** | Estrutura WebAR, cena 3D, HUD semântico, bootstrap de modo | — |
| `script.js` | **Victor** | Simulação, eventos, integração Node-RED/MQTT, preenchimento do HUD | ❌ (só consome IDs/eventos) |
| `assets/` | **Julia** | Texturas, sons, marcador para impressão, modelos glTF | ❌ (só registra em `<a-assets>`) |
| `style.css` | **Jhulia** | Layout, tema, responsividade, estados visuais | ❌ (só consome classes) |
| `README.md` | **Jhulia** | Documentação oficial do repositório | ❌ |

**Regra de ouro:** qualquer nova entidade 3D, mudança de coordenada ou ID deve ser pedida ao João.
Victor, Julia e Jhulia trabalham **apenas** pelos contratos das seções 3 a 6.

---

## 2. Árvore de repositório ideal

```
cancela-rv/                        <- raiz do repositório (= raiz publicada no Pages)
├─ index.html                      <- João (WebAR + cena + HUD unificado)
├─ style.css                       <- Jhulia (layout, tema, responsividade)
├─ script.js                       <- Victor (simulação + telemetria)
├─ README.md                       <- Jhulia (documentação oficial)
├─ .nojekyll                       <- opcional: impede o Jekyll de ignorar pastas com "_"
├─ docs/
│  ├─ GUIA-INTEGRACAO.md           <- este documento (João)
│  ├─ marcador-hiro.pdf            <- opcional: marcador pronto para impressão (Julia)
│  └─ legado/
│     ├─ projeto-vr-threejs.html   <- protótipo Three.js anterior (referência)
│     └─ README-projeto-vr.md      <- registro da entrega 3D da Julia
└─ assets/
   ├─ marcadores/
   │  ├─ hiro.png                  <- marcador oficial do AR.js (imprimir ~80 mm)
   │  └─ hiro-alto-contraste.svg   <- opcional (versão vetorial para impressão)
   ├─ texturas/
   │  ├─ asfalto.jpg               <- #tx-asfalto
   │  ├─ concreto.jpg              <- #tx-concreto
   │  ├─ totem-metal.jpg           <- #tx-totem
   │  ├─ carro-pintura.jpg         <- #tx-carro
   │  └─ logo-senai.png            <- #tx-logo
   ├─ modelos/
   │  ├─ carro-sedan.glb           <- #mdl-carro (EM USO no veículo de teste)
   │  ├─ camera-seguranca.glb      <- opcional (catalogado)
   │  ├─ estacionamento.glb        <- opcional (catalogado)
   │  └─ bar.glb                   <- opcional (catalogado)
   ├─ sons/
   │  ├─ beep-ok.mp3               <- #sfx-ok
   │  ├─ beep-erro.mp3             <- #sfx-erro
   │  └─ alarme.mp3                <- #sfx-alarme
   └─ icones/
      └─ favicon.svg               <- opcional
```

**Por que essa estrutura?**

- `index.html`, `style.css` e `script.js` **na raiz**: o GitHub Pages publica a raiz do repositório;
  os caminhos relativos `./style.css` e `./script.js` funcionam tanto em `usuario.github.io/repo/`
  quanto em um subdiretório, inclusive localmente.
- `assets/` separado por tipo: evita dezenas de arquivos misturados na raiz e facilita o cache.
- Caminhos **relativos com `./`**: o site funciona igual em `https://usuario.github.io/repo/` e em
  `http://localhost:8000/` sem trocar nada.
- **Nunca** use caminhos absolutos (`/assets/...`): quebram em repositórios de projeto no Pages.

---

## 3. Contrato — IDs do DOM (para Victor e Jhulia)

### 3.1 Controles de simulação (Victor: `addEventListener('click')`)

| ID | `data-acao` | Comportamento esperado |
|---|---|---|
| `#btn-tag1` | `tag1` | Tag válida `B3 28 BD 40` → LED HIGH, bip duplo, braço 0°→90°, evento `acesso_permitido` |
| `#btn-tag2` | `tag2` | Tag válida `86 7F D0 19` → mesma rotina de abertura e registro JSON |
| `#btn-ler-placa` | `ler-placa` | LPR/OCR valida `ABC-1D23`, destaca o feixe e libera o acesso (LPR + RFID) |
| `#btn-nao-cadastrada` | `tag-invalida` | Tag `FF 12 9A 04` → braço permanece 0°, LED vermelho, bip longo e `acesso_negado` |
| `#btn-obstaculo` | `obstaculo` | Distância 3,2 cm → alerta, feixe vermelho e trava anti-esmagamento (`objeto_bloqueando`) |
| `#btn-liberar` | `liberar` | Volta a 54,0 cm, fecha em segurança (0°) e publica `cancela_fechada` |

> Todos são `<button type="button">` dentro de `<nav class="hud__controles">`.
> O grid é **2×3** no desktop (3 colunas × 2 linhas) e 2 colunas em telas estreitas.

### 3.2 Leitura / escrita no HUD (Victor)

| ID | Tipo | Conteúdo esperado | Observação |
|---|---|---|---|
| `#hud-status` | texto | `CANCELA FECHADA`, `CANCELA ABERTA`, `BLOQUEIO ANTI-ESMAGAMENTO` | o CSS estiliza por `data-status` no pai (`fechada`, `aberta`, `bloqueio`, `negado`) |
| `#hud-status-detalhe` | texto | frase curta de contexto | opcional |
| `#hud-placa` | texto | `ABC-1D23` | usar `data-vazio="true"` quando não houver leitura |
| `#hud-distancia` | texto | `54.0 cm` / `3.2 cm` | sempre com unidade |
| `#hud-rfid` | texto | UID/tag (`B3 28 BD 40`) | opcional |
| `#hud-evento` | texto | `acesso_permitido`, `acesso_negado`, `cancela_fechada`, `objeto_bloqueando` | espelha os tópicos `ctw/cancela/eventos` |

### 3.3 Estados (Victor escreve, Jhulia estiliza)

| Elemento | Atributo | Valores permitidos |
|---|---|---|
| `#hud-painel` | `data-status` | `neutro` \| `autorizado` \| `negado` \| `bloqueio` |
| `#hud-conexao` | `data-estado` | `inicializando` \| `conectado` \| `erro` |
| `#hud-conexao-texto` | texto | ex.: `Node-RED conectado` |
| `#hud-alerta` | `hidden` | **presente** = sem obstáculo; **removido** = obstáculo detectado |
| `#hud-aviso` | `hidden` | **removido** = exibir erro (câmera, HTTPS, marcador) |
| `#hud-aviso-texto` | texto | mensagem do erro |
| `#hud-modo` | texto | preenchido pelo bootstrap (`AR — marcador Hiro` / `Inspeção 3D`) |
| `#hud-alternar-modo` | `href` | preenchido pelo bootstrap (`?ar=0` ↔ `./`) |
| `body` | `class` | `modo-ar` \| `modo-inspecao` (útil para esconder HUD/dicas) |

### 3.4 Classes do HUD (já estilizadas em `style.css`)

```
.hud / .hud-layer          #hud (contêiner fixo, pointer-events: none)
.pointer-auto              painéis interativos (pointer-events: auto)
.glass-panel               cartão translúcido com blur

.hud__topo                 .hud__identidade   .hud__marca
.hud__eyebrow              .hud__titulo       .hud__titulo-destaque
.hud__subtitulo            .hud__acoes        .hud__conexao  .hud__conexao-led
.btn-icone                 .cam-controls      .cam-btn

.hud__conteudo             .middle-panels
#painel-info               .panel-kicker      .kicker-label  .proto-badge
.gpio-toggle-btn           .gpio-drawer       .gpio-table    .hud__specs
.hud__telemetria           .telemetry-stack

.hud__cartao               .hud__cartao--status  .hud__cartao--alerta
.hud__cartao--log          .hud__cartao-titulo
.status-badge              .status-led           .hud__status
.hud__status-detalhe       .hud__metricas        .hud__metrica
.sensor-card               .meter-track          .meter-fill    .meter-threshold
.actuators-row             .actuator-pill        .actuator-dot
.hud__alerta-texto         .hud__log             .hud__log-item
.hud__log-item--vazio

.bottom-dock               .hud__controles       .hud__controles-titulo
.hud__botoes               .action-btn           .btn-auth / .btn-deny
.btn-obs / .btn-free       .mqtt-console         #terminal-logs
.hud__rodape-info          .hud__modo            .hud__alternar-modo
.hud__dica                 .hud__aviso
```

**Sugestão de CSS por estado** (combina com o que o Victor escreve):

```css
#hud-painel[data-status="autorizado"] .hud__status { color: #00e676; }
#hud-painel[data-status="negado"]     .hud__status { color: #ff5252; }
#hud-painel[data-status="bloqueio"]   .hud__status { color: #ffc107; }
#hud-conexao[data-estado="conectado"] .hud__conexao-led { background: #00e676; }
[data-vazio="true"] { opacity: .45; }
```

> Na versão unificada o **CSS de emergência foi removido**: o `style.css` já é entregue
> completo e carregado no `<head>`, imediatamente após os CDNs. As camadas (`z-index` e
> `pointer-events`) estão na seção 1 do CSS: canvas em `z-index: 0`, HUD em `z-index: 10`
> com `pointer-events: none`, e apenas os painéis interativos com `pointer-events: auto`.

### 3.5 IDs complementares da interface unificada

Estes elementos vieram do painel técnico da Julia e são atualizados por `script.js`
(sincronização de telemetria) ou pelo bootstrap do `index.html`:

| ID | Função | Quem atualiza |
|---|---|---|
| `#distancia-valor` / `#distancia-barra` | Leitura e barra do HC-SR04 (0–60 cm, trava em 5 cm) | `script.js` |
| `#hud-led-dot` / `#hud-led-state` | Indicador do LED (GPIO 2) | `script.js` |
| `#hud-buzzer-dot` / `#hud-buzzer-state` | Indicador do buzzer (GPIO 12) | `script.js` |
| `#terminal-logs` | Console JSON dos payloads Node-RED/MQTT | `script.js` |
| `#btn-mute` / `#mute-label` | Liga/desliga o áudio do buzzer | `script.js` |
| `#btn-gpio` / `#gpio-drawer` / `#gpio-arrow` | Gaveta da Tabela 1 (GPIOs) | bootstrap |
| `#btn-ficha` | Abre a ficha técnica em telas pequenas | bootstrap |
| `#cam-geral` / `#cam-cancela` / `#cam-aerea` | Presets de câmera (modo `?ar=0`) | bootstrap |

---

## 4. Contrato — IDs da cena A-Frame (para Victor e Julia)

### 4.1 Estrutura e grupos

| ID | Elemento | Função | Quem usa |
|---|---|---|---|
| `#cena-ar` | `<a-scene>` | Raiz A-Frame/AR.js | Victor (eventos `loaded`, `renderstart`) |
| `#camera-ar` | `<a-entity camera>` | Câmera controlada pelo AR.js (fica **fora** do marcador) | — (removida no modo `?ar=0`) |
| `#marcador-hiro` | `<a-marker preset="hiro">` | Âncora do AR (emite `markerFound` / `markerLost`) | Victor (avisos no HUD) |
| `#ancora-ar` | `<a-entity scale="0.06 0.06 0.06">` | Âncora de escala dentro do `<a-marker>` (o AR.js anula `scale` posto no próprio marcador) | Victor / João |
| `#mundo-ar` | `<a-entity scale="1 1 1">` | Grupo raiz do mundo 3D (filho de `#ancora-ar`) | Victor (slider de escala) / João |
| `#pista`, `#faixa-rolamento` | `<a-box>` | Base do estacionamento (10 × 8 m) | Julia (textura) |
| `#guarita` | `<a-box>` | Guarita / posto de controle | Julia (textura) |
| `#totem` | `<a-box>` | Totem de controle | Julia (textura) |
| `#display-totem` | `<a-box>` | Display emissivo do totem | Victor (cor/status opcional) |
| `#texto-totem-3d` | `<a-text>` | Texto do display (`APROXIME`, `LIBERADO`, `NEGADO`) | Victor |
| `#leitor-rfid`, `#antena-rfid` | `<a-box>` | Módulo MFRC522 | Julia (textura) |
| `#led-status` | `<a-sphere>` | **LED de status** | Victor |
| `#pivo-cancela` | `<a-entity>` | Pivô (referência geométrica, não animar) | — |
| `#braco-cancela` | `<a-entity>` | **Braço articulado** | Victor |
| `#sensor-ultrassonico` | `<a-box>` | Corpo do HC-SR04 | Julia |
| `#feixe-ultrassonico` | `<a-box>` | **Zona de detecção semitransparente** | Victor |
| `#camera-lpr` / `#cabeca-lpr` | `<a-entity>` | Câmera LPR (yaw / pitch) | Victor (giro opcional) |
| `#campo-visao-lpr` | `<a-cone>` | Campo de visão da câmera | Victor (destacar/ocultar) |
| `#veiculo-3d` | `<a-entity>` | **Grupo do veículo** (anime a posição) | Victor |
| `#modelo-carro` | `<a-gltf-model>` | Modelo glTF do carro (`#mdl-carro`) | Julia |
| `#carroceria-fallback` | `<a-entity visible="false">` | Carroceria de primitivas exibida se o `.glb` falhar | João |
| `#placa-veiculo` | `<a-box>` | Chapa da placa (sobre o para-choque do modelo) | Julia |
| `#texto-placa-3d` | `<a-text>` | **Placa dinâmica** | Victor |
| `#luz-ambiente`, `#luz-sol`, `#luz-preenchimento` | `<a-entity light>` | Iluminação fixa (sem sombras, por performance) | — |

> ⚠️ Os elementos `#pivo-cancela`, `#mundo-ar` e `#braco-cancela` **não devem ser movidos**:
> as coordenadas internas dependem deles (ver seção 5).

### 4.2 Mapa de coordenadas (1 unidade = 1 metro, antes da escala do grupo)

```
+X direita · +Y cima · +Z lado do observador (saída)
Pista ................ 10 (X) × 8 (Z), topo em y = 0
Cancela (linha) ...... z = 0, pivô em x = -1,90 / y = 1,05
Totem / RFID ........ x = -2,10 · z = -1,60 (face útil para +X)
Guarita ............. x = -3,60 · z = -2,60
HC-SR04 ............. x = +1,05 (poste) · sensor y = 0,95 · aponta para -X
Câmera LPR .......... x = +2,20 · z = +0,30 · y = 2,45
Veículo (centro) .... x = -0,70 · z = -3,10 · frente em +Z (placa em z local 1,672)
Faixa de parada ..... z = -0,60 · eixo da pista em x = -0,70
```

**Convenções de rotação do braço da cancela**

| Estado | `rotation` | Efeito |
|---|---|---|
| Fechada | `0 0 0` | Braço horizontal bloqueando a pista |
| Aberta | `0 0 90` | Braço vertical (gira em Z, pivô correto) |

### 4.3 Hook de animação — braço da cancela (Victor)

O `#braco-cancela` já vem com **duas animações declaradas**:

```html
animation__abrir ="property: rotation; to: 0 0 90; dur: 1200; easing: easeInOutQuad; startEvents: cancela-abrir"
animation__fechar="property: rotation; to: 0 0 0;  dur: 1400; easing: easeInOutQuad; startEvents: cancela-fechar"
```

Uso:

```js
const braco = document.querySelector('#braco-cancela');
braco.emit('cancela-abrir');    // 0 0 0   -> 0 0 90
braco.emit('cancela-fechar');   // 0 0 90  -> 0 0 0
```

Se preferir controlar o tempo no JS, basta `braco.setAttribute('rotation', '0 0 90')`
(nesse caso remova as animações para não competir).

### 4.4 API pública `window.CANCELA_AR` (Victor)

O bootstrap do `index.html` expõe (sem lógica de negócio):

```js
window.CANCELA_AR = {
  modo: 'ar' | 'inspecao',
  cena: <a-scene>,          // #cena-ar
  mundo: <a-entity>,        // #mundo-ar
  marcador: <a-marker>,     // #marcador-hiro (null no modo inspeção)
  refs: {
    bracoCancela, ledStatus, feixeUltrassonico,
    veiculo, textoPlaca, textoTotem, cameraLpr
  }
};
```

> O `script.js` é carregado com `defer`, portanto roda **depois** deste bloco.
> Use `CANCELA_AR.refs.*` em vez de espalhar `querySelector` pelo código.

### 4.5 Modo de visualização (importante para não duplicar lógica)

| URL | O que acontece |
|---|---|
| `index.html` (ou `?ar=1`) | Carrega **AR.js** + `<a-marker preset="hiro">`; webcam; conteúdo ancorado no marcador |
| `?ar=0` | **Não carrega AR.js**; remove o marcador; promove `#mundo-ar` para a raiz; câmera virtual com `look-controls` (arrastar para olhar) e fundo opaco |

Motivos técnicos (não “desfazer” sem entender):

1. **AR.js só no modo AR** — o sistema `arjs` do 3.4.5 cria a sessão no evento `renderstart`
   com `sourceType: webcam`. Se o script fosse carregado também no modo inspeção, o navegador
   pediria a câmera no desktop sem necessidade.
2. **Sem AR.js não existe o componente `arjs-anchor`** do `<a-marker>`; por isso o bootstrap
   re-parenta o mundo para a cena (e o marcador é descartado).
3. **`logarithmicDepthBuffer` desligado** — o material SDF do `<a-text>` do A-Frame 1.4 não
   implementa o log-depth: com ele ligado, o texto da placa ficava “atrás” da chapa.
   Por isso a câmera define `near: 0.05` / `far: 500`.
4. **Câmera/HTML transparentes** — a cena usa `renderer="alpha: true"` e não tem `<a-sky>`.
   O vídeo do AR.js fica em `z-index: -2` (`position: fixed; object-fit: cover`) e o canvas
   em `z-index: -1`. `html`, `body` e `.a-canvas` são transparentes. Sem essa ordem, um fundo
   opaco cobre a webcam e a câmera “some” após ~1 s.
5. **Câmera explícita** — `<a-entity id="camera-ar" camera>` fica fora do marcador (padrão
   AR.js). No modo `?ar=0` ela é removida para não disputar o render com a câmera virtual.

---

## 5. Contrato — Assets (Julia)

### 5.1 Texturas: registre em `<a-assets>` e aplique por `src`

```html
<!-- dentro de <a-assets timeout="10000"> no index.html -->
<img id="tx-asfalto" src="./assets/texturas/asfalto.jpg" crossorigin="anonymous">
```

Depois, no elemento correspondente, troque `color` por:

```html
<a-box id="pista" ... material="src: #tx-asfalto; repeat: 4 3; roughness: 1"></a-box>
```

| Textura sugerida | Elemento alvo |
|---|---|
| `tx-asfalto` | `#pista`, `#faixa-rolamento` |
| `tx-concreto` | `#guarita` |
| `tx-totem` | `#totem` |
| `tx-carro` | `#modelo-carro` (opcional — o glTF já traz o material próprio) |
| `tx-logo` | painel/placa do totem (opcional) |

> Use JPG ≤ 1024 px e ≤ 300 KB por textura (peso importa no celular).
> `crossorigin="anonymous"` é obrigatório no GitHub Pages para não “envenenar” o canvas.

### 5.2 Marcador para impressão

Baixe o marcador oficial (verificado, HTTP 200, CORS `*`):

```
https://ar-js-org.github.io/AR.js/data/images/hiro.png
```

- Imprima em papel **fosco** (brilho atrapalha o rastreamento), ~80 mm de lado.
- Deixe uma borda branca de ~10% ao redor.
- Salve também em `assets/marcadores/hiro.png` para o repositório/README.
- O PDF opcional (`docs/marcador-hiro.pdf`) deve ter o marcador **sem escala distorcida**.

### 5.3 Sons (opcional, combinado com Victor)

```html
<audio id="sfx-ok"     src="./assets/sons/beep-ok.mp3"></audio>
<audio id="sfx-erro"   src="./assets/sons/beep-erro.mp3"></audio>
<audio id="sfx-alarme" src="./assets/sons/alarme.mp3"></audio>
```

Tocar em Victor: `document.querySelector('#sfx-ok').components.sound.playSound()`
(ou `playSound()` via entidade `<a-entity sound="src: #sfx-ok">`).

### 5.4 Modelo glTF do veículo (implementado)

O carro de teste usa o arquivo `assets/modelos/carro-sedan.glb`:

```html
<a-assets>
  <a-asset-item id="mdl-carro" src="./assets/modelos/carro-sedan.glb"></a-asset-item>
</a-assets>

<a-entity id="veiculo-3d" position="-0.70 0 -3.10">
  <a-gltf-model id="modelo-carro" src="#mdl-carro" scale="1 1 1"></a-gltf-model>
  <!-- fallback de primitivas, visível somente se o .glb falhar -->
  <a-entity id="carroceria-fallback" visible="false"> ... </a-entity>
</a-entity>
```

- O modelo já está em escala métrica (1,64 × 1,12 × 3,31 m) e com a **frente para +Z**,
  mesma convenção da placa (`z` local **1,672**).
- **Nunca remova `#veiculo-3d`** — é o grupo que o Victor anima.
- Os modelos `camera-seguranca.glb`, `estacionamento.glb` e `bar.glb` estão catalogados em
  `assets/modelos/` e podem ser ativados como `<a-gltf-model>` quando a equipe quiser.

---

## 6. Deploy no GitHub Pages (passo a passo)

### 6.1 Conectar a pasta ao repositório já criado (CancelaRV)

O repositório existe no GitHub (criado pela Jhulia), então **não** se usa `git init` do zero:
primeiro conecte a pasta ao remote e alinhe a branch com a do GitHub.

```bash
# 1) identidade (uma vez, apenas neste repositório)
git config user.name "João <sobrenome>"
git config user.email "seu-email@exemplo.com"

# 2) padroniza a branch local como main (GitHub usa main por padrão)
git branch -M main

# 3) conecta ao repositório da Jhulia (veja a URL em Code > HTTPS)
git remote add origin https://github.com/<usuario>/CancelaRV.git

# 4) confira se o remoto já tem commits
git ls-remote --heads origin

# 5) SE aparecer refs/heads/main, traga o histórico dela antes de commitar
git fetch origin
git switch -C main origin/main
```

Depois, o commit do seu escopo:

```bash
git add index.html docs/GUIA-INTEGRACAO.md
git status
git commit -m "feat(webar): cena 3D, HUD e guia de integracao"
git push -u origin main
```

> Se o passo 4 vier **vazio** (repositório sem commits), pule o passo 5 e apenas commite/pushe.
> Se o passo 5 recusar por "untracked working tree file would be overwritten", significa que a
> Jhulia já subiu um arquivo com o mesmo nome: puxe a versão dela, mescle o conteúdo e commite.

Para os próximos envios, sempre atualize antes:

```bash
git pull --rebase origin main
git push
```

### 6.2 Ativar o Pages

1. GitHub → repositório → **Settings** → **Pages**.
2. **Source:** `Deploy from a branch`.
3. **Branch:** `main` · **Folder:** `/ (root)` → **Save**.
4. Aguarde 1–3 minutos. A URL aparece no topo:
   `https://<usuario>.github.io/<repositorio>/`
5. Marque **Enforce HTTPS** (a câmera **só** funciona em HTTPS ou `localhost`).

### 6.3 Teste rápido

| Onde | URL | O que validar |
|---|---|---|
| Desktop | `https://<usuario>.github.io/<repo>/?ar=0` | Cena 3D, HUD, botões, arrastar para olhar |
| Celular | `https://<usuario>.github.io/<repo>/` | Permissão de câmera, marcador Hiro, conteúdo ancorado |
| Local | `python -m http.server 8000` → `http://localhost:8000/?ar=0` | Cena sem depender do Pages |

> No celular via IP da rede (`http://192.168.x.x:8000`) a câmera **não** abre: contexto inseguro.
> Use o Pages (HTTPS) ou um túnel HTTPS (ngrok, Cloudflare Tunnel).

### 6.4 Atualizações

```bash
git add .
git commit -m "Ajustes de textura/HUD"
git push
```

O Pages republica sozinho em ~1 min. Se o celular “grudar” na versão antiga, force o recarregamento
(modo anônimo ou limpar cache do site).

---

## 7. Checklist de integração (antes de entregar)

- [ ] `style.css` e `script.js` existem na raiz (senão o console mostra 404 — esperado só durante o desenvolvimento).
- [ ] Nenhum arquivo do projeto usa caminho absoluto (`/assets/...`).
- [ ] Nomes de arquivos **sem acento e sem espaço** (`carro-sedan.glb`, `beep-ok.mp3`).
- [ ] `index.html` abre em `?ar=0` sem erro no console (além dos 404 de CSS/JS enquanto não entregues).
- [ ] Botões disparam os estados no HUD (`data-status`) e no 3D (`#led-status`, `#braco-cancela`).
- [ ] `#braco-cancela` vai de `0 0 0` para `0 0 90` e volta.
- [ ] `#texto-placa-3d` muda de valor sem sumir (não religar `logarithmicDepthBuffer`).
- [ ] `#feixe-ultrassonico` fica vermelho e `#hud-alerta` aparece com distância < 5 cm.
- [ ] No celular: marcador detectado em < 3 s com boa luz; cena não “treme” demais.
- [ ] `README.md` (Jhulia) tem: link do Pages, foto/print do marcador e instruções de uso.

---

## 8. Solução de problemas (troubleshooting)

| Sintoma | Causa provável | Solução |
|---|---|---|
| Tela preta no celular | Página em HTTP | Publicar no Pages (HTTPS) ou usar `localhost` |
| Pedido de câmera não aparece | Permissão negada antes / navegador bloqueou | Reabrir o site, liberar câmera nas configurações do navegador |
| Cena aparece, mas “flutua”/treme | Pouca luz, marcador brilhante/pequeno | Imprimir em papel fosco, ~80 mm, luz difusa |
| Marcador nunca é detectado | Conteúdo fora de `<a-marker>` ou `.patt` bloqueado | Manter o mundo dentro de `#marcador-hiro`; conferir o console |
| Texto da placa invisível | `logarithmicDepthBuffer: true` | Manter **false** (ver seção 4.5) |
| `setAttribute('visible', …)` “volta sozinho” | Chamada durante o carregamento da cena | Executar depois do evento `loaded` da `a-scene` |
| 404 de `style.css` / `script.js` | Arquivos ainda não entregues | Esperado durante o desenvolvimento |
| Modelo 3D “gigante” no AR | Escala do grupo | Ajustar `#mundo-ar` (`scale 0.15` é o padrão) |
| Site 404 no Pages após push | Branch/pasta errada ou cache de deploy | Conferir Settings → Pages; aguardar 3 min |

---

## 9. Notas técnicas (para a apresentação)

1. **Versões fixas e compatíveis:** A-Frame **1.4.2** + AR.js **3.4.5**.
   Não atualizar apenas um dos dois (A-Frame 1.5+ quebra a sessão de câmera do AR.js 3.4.x).
2. **CDNs verificados** (HTTP 200 + `Access-Control-Allow-Origin: *`):
   - `https://aframe.io/releases/1.4.2/aframe.min.js`
   - `https://cdn.jsdelivr.net/gh/AR-js-org/AR.js@3.4.5/aframe/build/aframe-ar.js`
   - `https://ar-js-org.github.io/AR.js/data/data/camera_para.dat` (parâmetros de câmera)
   - `https://ar-js-org.github.io/AR.js/three.js/examples/marker-training/examples/pattern-files/pattern-hiro.patt`
3. **Rastreamento por marcador** (`preset="hiro"`, matriz 3×3, `mono_and_matrix`) — mais leve e
   estável que NFT para um projeto acadêmico e funciona em celulares modestos.
4. **Performance:** ~50 primitivas, sem sombras, sem pós-processamento, texturas ≤ 1 MP.
   Meta: 30–60 FPS em Android intermediário.
5. **Acessibilidade:** HUD com `aria-live`, `role="alert"` no anti-esmagamento, botões com
   `type="button"` e rótulos explícitos; cena 3D é decorativa (a informação está no HUD).
6. **Fidelidade ao sistema real:** a cena reproduz a lógica do ESP32 — RFID libera, HC-SR04
   (< 5 cm) bloqueia o fechamento, LED/buzzer sinalizam, e o LPR/OCR valida a placa — permitindo
   demonstrar o gêmeo digital sem hardware.

---

*Documento de integração — João · Projeto MA77 / SENAI · Gêmeo Digital WebAR.*

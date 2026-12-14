# CancelaRV — Gêmeo Digital WebAR do Controle de Acesso

> **Projeto MA77 · SENAI** — Sistema Inteligente de Controle de Acesso para Estacionamentos
> com Sistema Anti-Esmagamento, reproduzido como gêmeo digital em Realidade Aumentada.

Aplicação WebAR (HTML5 + CSS3 + JavaScript + **A-Frame 1.4.2** + **AR.js 3.4.5**) que simula,
no navegador, o firmware de um controlador **ESP32**: leitura **RFID MFRC522** (13,56 MHz),
medição por **HC-SR04** (trava anti-esmagamento em **< 5 cm**), acionamento do **servo SG90**
(**0°** fechada / **90°** aberta), sinalização por **LED e buzzer** e validação de placa por
**LPR/OCR**, com telemetria **JSON** no formato usado pelo **Node-RED/MQTT**.

## Objetivo

Reproduzir, no navegador e em Realidade Aumentada, o comportamento do protótipo
físico de controle de acesso do estacionamento do SENAI CENTROWEG: reconhecer a
credencial (RFID **ou** placa LPR), abrir a cancela em **90°**, fechar sozinha em
**2 s** quando a via está livre e **nunca fechar** com obstáculo a menos de
**5 cm** (trava anti-esmagamento do HC-SR04). Todas as ações do painel geram os
mesmos payloads JSON que o firmware publica no **Node-RED**.

O projeto é 100% estático (HTML + CSS + JavaScript) e serve como gêmeo digital
para demonstração em sala, feira e apresentação do relatório MA77.

---

## 1. Como usar

### 1.1 No celular (Realidade Aumentada)

1. Abra a URL publicada em **HTTPS** (GitHub Pages ou Vercel).
2. Permita o acesso à câmera.
3. Aponte para o **marcador Hiro** impresso (`assets/marcadores/hiro.png` — veja a seção 5).
4. Use os seis botões do HUD para simular as tags autorizadas, a leitura LPR,
   a tag inválida, o obstáculo anti-esmagamento e a liberação da passagem.
5. Toque nos componentes da maquete (guarita/ESP32, totem/RFID, HC-SR04,
   cancela/servo e câmera LPR) para abrir a ficha técnica correspondente.

> A câmera **só** funciona em `https://` ou em `localhost`. Em `http://192.168.x.x` o
> navegador bloqueia o acesso à câmera por segurança.

### 1.2 No desktop (inspeção 3D, sem câmera)

Abra a mesma URL com `?ar=0`:

```
https://<usuario>.github.io/CancelaRV/?ar=0
```

Nesse modo o AR.js **não** é carregado, o marcador é removido e uma câmera virtual é criada.
Arraste o fundo para girar/olhar e use os presets **Visão Geral / Foco Cancela & Sensores / Vista Aérea**.

### 1.3 Localmente

```bash
# na raiz do repositório
python -m http.server 8000
```

- Inspeção 3D: `http://localhost:8000/?ar=0`
- AR: `http://localhost:8000/` (a câmera funciona em `localhost`)

### 1.4 No tablet

O layout foi ajustado para tablets (iPad, Galaxy Tab e similares):

- **Retrato**: o HUD vira modo compacto; a ficha de hardware abre pelo botão **Hardware**.
- **Paisagem (modo AR)**: a ficha começa recolhida para não cobrir a câmera;
  o botão **Hardware** a abre sobre a cena.
- **Toque**: os botões de simulação têm alvo mínimo de 48 px e o hover não "gruda".
- **Tela cheia**: adicione a página à tela inicial (Safari: *Compartilhar → Adicionar à Tela de Início*;
  Chrome: *menu → Adicionar à tela inicial*). Ela abre sem as barras do navegador.

> Em tablet, a câmera também exige **HTTPS**. O domínio da Vercel já entrega HTTPS.
> Segure o tablet na horizontal para ver a pista inteira sem cortes.

---

## 2. Controles da simulação

O dock inferior esquerdo tem um grid **2×3** com as seis ações do controlador:

| # | Botão | O que simula | Efeitos |
|---|---|---|---|
| 1 | **Tag 1 Autorizada** | RFID válida `B3 28 BD 40` | LED **HIGH**, bip duplo, braço **0° → 90°**, veículo atravessa e evento `acesso_permitido`; fecha sozinho em **2 s** se a via estiver livre |
| 2 | **Tag 2 Autorizada** | RFID válida `86 7F D0 19` | Mesma rotina de abertura e registro JSON com a tag 2 |
| 3 | **Ler Placa (ABC-1D23)** | Captura da câmera **LPR/OCR** | Destaca o feixe da LPR, valida a placa, cruza com o RFID e libera o acesso |
| 4 | **Tag Não Cadastrada** | RFID inválida `FF 12 9A 04` | Braço permanece em **0°**, LED vermelho, bip longo de erro (300 ms), evento `acesso_negado` |
| 5 | **Obstáculo (< 5 cm)** | HC-SR04 detecta objeto a **3,2 cm** | Feixe vermelho, alarme, trava anti-esmagamento e evento `objeto_bloqueando` |
| 6 | **Liberar Passagem** | Remove o obstáculo (volta a **54,0 cm**) | Fecha a cancela em segurança (**0°**) e publica `cancela_fechada` |

Controles extras do HUD:

- **Ficha de hardware** — tabela de GPIOs e detalhes do componente 3D clicado.
- **Buzzer Ativo/Mudo** — liga ou desliga o áudio real do buzzer (Web Audio API).
- **Visão Geral / Foco Cancela & Sensores / Vista Aérea** — presets da câmera no modo
  inspeção; no modo AR ajustam a escala da maquete sobre o marcador.
- **Terminal Node-RED Serial In** — mostra em tempo real os payloads JSON de
  `ctw/cancela/status`, `ctw/cancela/eventos` e `ctw/cancela/alertas`.

---

## 3. Estrutura do repositório

```
CancelaRV/
├─ index.html                    # página única: HUD + cena WebAR + bootstrap
├─ style.css                     # identidade visual, camadas e responsividade
├─ script.js                     # simulação IoT, anti-esmagamento e telemetria
├─ vercel.json                   # deploy estático + cache dos modelos glTF
├─ README.md                     # este documento
├─ LICENSE
├─ assets/
│  └─ modelos/
│     ├─ carro-sedan.glb         # veículo de teste (em uso)
│     ├─ camera-seguranca.glb    # modelo opcional catalogado
│     ├─ estacionamento.glb      # modelo opcional catalogado
│     └─ bar.glb                 # modelo opcional catalogado
└─ docs/
   ├─ GUIA-INTEGRACAO.md         # contrato de IDs, coordenadas e deploy
   └─ legado/
      ├─ projeto-vr-threejs.html # protótipo Three.js anterior (referência)
      └─ README-projeto-vr.md    # registro da entrega 3D da Julia
```

**Caminhos relativos:** todos os recursos usam `./assets/...`, `./style.css` e `./script.js`.
Isso funciona igual em `https://usuario.github.io/CancelaRV/`, em um domínio Vercel e em
`http://localhost:8000/`, sem trocar nada.

---

## 4. Divisão de tarefas da equipe

| Integrante | Responsabilidade | Arquivos |
|---|---|---|
| **João Vitor Kasteller Debeterco** | Arquitetura WebAR (A-Frame/AR.js), cena 3D de inspeção, estrutura do HUD, bootstrap de modos e integração final | `index.html`, `docs/GUIA-INTEGRACAO.md` |
| **Victor Gabriel Kostetzer** | Lógica de simulação IoT, eventos, anti-esmagamento, payloads JSON/Node-RED e preenchimento do HUD | `script.js` |
| **Jhulia Gabriela Torres Reichardt** | Identidade visual, layout, responsividade, estados visuais e documentação do repositório | `style.css`, `README.md` |
| **Julia Aldrovandi Ferreira** | Pesquisa e montagem do cenário 3D, fichas técnicas/GPIO e assets tridimensionais | `assets/modelos/*.glb`, ficha técnica no HUD, protótipo em `docs/legado/` |

As regras de integração (IDs, eventos e coordenadas) estão em
[`docs/GUIA-INTEGRACAO.md`](docs/GUIA-INTEGRACAO.md).

---

## 5. Marcador para impressão (AR.js)

O modo AR usa o marcador **Hiro** padrão do AR.js:

```
https://ar-js-org.github.io/AR.js/data/images/hiro.png
```

- Imprima em papel **fosco**, com cerca de **80 mm** de lado.
- Deixe uma borda branca de ~10% ao redor do marcador.
- Salve uma cópia em `assets/marcadores/hiro.png` para o repositório.
- Luz difusa e marcador sem brilho melhoram muito a estabilidade do rastreamento.

---

## 6. Deploy

### GitHub Pages

1. **Settings → Pages**.
2. **Source:** `Deploy from a branch`.
3. **Branch:** `main` · **Folder:** `/ (root)` → **Save**.
4. Aguarde 1–3 minutos e ative **Enforce HTTPS**.

### Vercel (domínio próprio ou `*.vercel.app`)

O projeto é 100% estático — não há build. O `vercel.json` já define cache dos `.glb` e
o MIME `model/gltf-binary`.

1. Acesse <https://vercel.com/new> e conecte sua conta do GitHub.
2. Selecione o repositório **CancelaRV** (é preciso ter acesso a ele; se necessário, faça um *fork*).
3. **Framework Preset:** `Other` · **Root Directory:** `.` (raiz).
4. **Build Command:** vazio · **Output Directory:** vazio (ou `.`).
5. **Branch:** `main` (padrão) — é a branch que contém a versão WebAR unificada.
6. Clique em **Deploy**. Em ~1 minuto você recebe uma URL `https://cancela-rv.vercel.app`
   (ou similar), já com HTTPS.

**Domínio próprio:** em *Project → Settings → Domains → Add*, informe o domínio.
- Domínio raiz (`cancelarv.com.br`): registro **A** para `76.76.21.21`.
- Subdomínio (`ar.cancelarv.com.br`): **CNAME** para `cname.vercel-dns.com`.
- Ou troque os *nameservers* do domínio para os da Vercel (configuração automática).

A Vercel entrega HTTPS automaticamente, então a câmera do tablet/celular funciona.

---

## 7. Notas técnicas

- **Versões fixas e compatíveis:** A-Frame **1.4.2** + AR.js **3.4.5**. Não atualize apenas
  um dos dois (A-Frame 1.5+ quebra a sessão de câmera do AR.js 3.4.x).
- **Não habilite `logarithmicDepthBuffer`** (fica desligado por padrão): o material SDF do
  `<a-text>` do A-Frame 1.4 não implementa log-depth e o texto da placa desapareceria.
- **AR.js só é carregado no modo AR** (`?ar=1`, padrão). No modo `?ar=0` a cena usa câmera
  virtual, sem pedir permissão de webcam, e a câmera do AR.js (`#camera-ar`) é removida.
- **Correção da câmera (AR.js):** a cena usa `renderer="alpha: true"` e **não** possui
  `<a-sky>`. A ordem de camadas é: vídeo da webcam `z-index: -2`; canvas `.a-canvas`
  `z-index: -1`; cena `0`; HUD `10`. `html`, `body` e `.a-canvas` são transparentes e o
  `<video>` injetado pelo AR.js é fixado em tela cheia com `object-fit: cover`.
  Sem isso, um fundo opaco cobre a câmera e ela parece "sumir" após ~1 s.
- **HUD:** `pointer-events: none` na camada e `pointer-events: auto` só nos painéis
  interativos; assim os botões são clicáveis e a cena continua arrastável nas áreas livres.
- **Cena 3D:** toda a maquete fica dentro de `<a-marker preset="hiro">`, dentro de
  `#ancora-ar` com `scale="0.06 0.06 0.06"` (pista, calçadas, canteiros, árvores, postes,
  vagas, guarita, totem, cancela, HC-SR04, veículo e carros estacionados). A câmera do
  AR.js fica **fora** do marcador.
  No AR.js, 1 unidade = 1 lado do marcador impresso (~8 cm). A escala vai na âncora
  (entidade filha) e **nunca** no `<a-marker>`: o AR.js reescreve a matriz do marcador a
  cada frame e anula o `scale` posto nele. Com a maquete em tamanho real a câmera do
  celular ficava dentro da maquete.
- **Fundo do render:** o AR.js deixa o buffer do WebGL opaco. O bootstrap do modo AR
  chama `renderer.setClearColor(0x000000, 0)` em `renderstart`/`loaded`; sem isso o canvas
  cobre o vídeo e a cena aparece sobre um fundo preto.
- **Inspeção por toque:** o clique no canvas usa `THREE.Raycaster` e ignora os feixes
  translúcidos (`data-ignorar-inspecao`), para selecionar o componente correto.
- **Performance:** ~90 primitivas, sem sombras, sem pós-processamento. O carro usa um único
  glTF de ~170 KB.
- **Acessibilidade:** HUD com `aria-live`, `role="alert"` no anti-esmagamento e botões
  `type="button"` com rótulos explícitos.

---

## 8. Créditos dos modelos 3D

Os modelos em `assets/modelos/` foram baixados de bibliotecas públicas e são usados apenas
para fins acadêmicos:

- **Car by Quaternius** — carro do veículo de teste (em uso).
- **Security Camera by J-Toastie**, **Parking Lot by Alex Safayan** e
  **Bar by Poly by Google** — modelos catalogados, disponíveis para uso futuro.

Consulte a licença original de cada asset antes de reutilizá-lo fora deste projeto.

---

## 9. Solução de problemas

| Sintoma | Causa provável | Solução |
|---|---|---|
| Tela preta no celular | Página em HTTP | Publicar em HTTPS (Pages/Vercel) ou usar `localhost` |
| Câmera não é solicitada | Permissão negada ou bloqueada | Liberar a câmera nas configurações do navegador |
| Câmera aparece e some após ~1 s | Fundo opaco sobre o vídeo do AR.js ou CSS em cache | Recarregar sem cache; manter `html`, `body` e `.a-canvas` transparentes (seção 1 do `style.css`) |
| Cena treme ou “flutua” | Pouca luz / marcador brilhante | Papel fosco, ~80 mm, luz difusa |
| Marcador não é detectado | Conteúdo fora do `<a-marker>` ou `.patt` bloqueado | Conferir o console e manter o mundo dentro de `#marcador-hiro` |
| Texto da placa invisível | `logarithmicDepthBuffer: true` | Manter **false** |
| Veículo aparece sem o modelo | `.glb` não carregou | A cena exibe a carroceria de fallback; conferir `assets/modelos/carro-sedan.glb` |
| Página 404 no Pages | Branch/pasta errada ou cache | Conferir Settings → Pages e aguardar o deploy |

---

*Projeto acadêmico MA77 / SENAI — Gêmeo Digital WebAR. Uso educacional.*

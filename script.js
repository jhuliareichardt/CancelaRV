/**
 * ============================================================================
 * PROJETO .....: SENAI CENTROWEG — Sistema Inteligente de Controle de Acesso
 *                Estacionamento com Sistema Anti-Esmagamento — Gêmeo Digital WebAR
 * DISCIPLINA ..: Realidade Virtual aplicada à Simulação Industrial — MA77 / SENAI
 * RESPONSÁVEL .: Victor Gabriel Kostetzer — simulação IoT, LPR/OCR,
 *                anti-esmagamento, HUD e payloads JSON (Node-RED/MQTT)
 * REVISÃO .....: João Vitor Kasteller Debeterco — integração WebAR/A-Frame
 * ARQUIVO .....: script.js
 * ----------------------------------------------------------------------------
 * O QUE ESTE ARQUIVO FAZ
 *   1. Lê os elementos da cena 3D expostos por window.CANCELA_AR (index.html).
 *   2. Simula o controlador ESP32: RFID MFRC522, LPR, HC-SR04, servo SG90,
 *      LED (GPIO 2) e buzzer (GPIO 12).
 *   3. Atualiza o HUD industrial e publica os payloads JSON no terminal.
 *   4. Permite clicar nos componentes 3D para inspecionar a pinagem.
 * ============================================================================
 */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // ==========================================================================
  // 1. REFERÊNCIAS DA API PÚBLICA E ELEMENTOS DO DOM
  // ==========================================================================
  const app = window.CANCELA_AR || {};
  const refs = app.refs || {};

  const cena = app.cena || document.getElementById('cena-ar');
  const marcador = app.marcador || document.getElementById('marcador-hiro');

  const bracoCancela = refs.bracoCancela || document.getElementById('braco-cancela');
  const ledStatus = refs.ledStatus || document.getElementById('led-status');
  const feixeUltrassonico = refs.feixeUltrassonico || document.getElementById('feixe-ultrassonico');
  const veiculo = refs.veiculo || document.getElementById('veiculo-3d');
  const textoPlaca3d = refs.textoPlaca || document.getElementById('texto-placa-3d');
  const textoTotem3d = refs.textoTotem || document.getElementById('texto-totem-3d');
  const campoVisaoLpr = refs.campoVisaoLpr || document.getElementById('campo-visao-lpr');

  // HUD — conexão e avisos
  const hudConexao = document.getElementById('hud-conexao');
  const hudConexaoTexto = document.getElementById('hud-conexao-texto');
  const hudAviso = document.getElementById('hud-aviso');
  const hudAvisoTexto = document.getElementById('hud-aviso-texto');

  // HUD — status e métricas
  const hudPainel = document.getElementById('hud-painel');
  const hudStatus = document.getElementById('hud-status');
  const hudStatusDetalhe = document.getElementById('hud-status-detalhe');
  const hudPlaca = document.getElementById('hud-placa');
  const hudDistancia = document.getElementById('hud-distancia');
  const hudRfid = document.getElementById('hud-rfid');
  const hudEvento = document.getElementById('hud-evento');

  // HUD — sensor, atuadores, alerta e terminal
  const distanciaValor = document.getElementById('distancia-valor');
  const distanciaBarra = document.getElementById('distancia-barra');
  const hudLedDot = document.getElementById('hud-led-dot');
  const hudLedState = document.getElementById('hud-led-state');
  const hudBuzzerDot = document.getElementById('hud-buzzer-dot');
  const hudBuzzerState = document.getElementById('hud-buzzer-state');
  const hudAlerta = document.getElementById('hud-alerta');
  const hudAlertaTexto = document.getElementById('hud-alerta-texto');
  const terminalLogs = document.getElementById('terminal-logs');

  // HUD — card de inspeção de hardware
  const infoTitulo = document.getElementById('info-titulo');
  const infoDesc = document.getElementById('info-desc');
  const infoComponente = document.getElementById('info-componente');
  const infoComponenteTitulo = document.getElementById('info-componente-titulo');
  const infoComponenteSpecs = document.getElementById('info-componente-specs');

  // Controles
  const btnTag1 = document.getElementById('btn-tag1');
  const btnTag2 = document.getElementById('btn-tag2');
  const btnLerPlaca = document.getElementById('btn-ler-placa');
  const btnNaoCadastrada = document.getElementById('btn-nao-cadastrada');
  const btnObstaculo = document.getElementById('btn-obstaculo');
  const btnLiberar = document.getElementById('btn-liberar');
  const btnMute = document.getElementById('btn-mute');

  // ==========================================================================
  // 2. CREDENCIAIS E COMPONENTES DO RELATÓRIO
  // ==========================================================================
  const TAGS_AUTORIZADAS = {
    tag1: { tag: 'B3 28 BD 40', uid: 'B3:28:BD:40' },
    tag2: { tag: '86 7F D0 19', uid: '86:7F:D0:19' }
  };

  const TAG_INVALIDA = { tag: 'FF 12 9A 04', uid: 'FF:12:9A:04' };
  const PLACA_VALIDA = 'ABC-1D23';
  const PLACA_INVALIDA = 'XXX-0000';

  /** Fichas técnicas exibidas ao clicar nos componentes 3D. */
  const DETALHES_COMPONENTES = {
    esp32: {
      nome: 'ESP32 DevKit V1',
      descricao: 'Controlador principal da guarita: executa o firmware, lê o RFID, dispara o HC-SR04, comanda o servo e publica a telemetria.',
      specs: [
        'MCU dual-core 240 MHz · Wi-Fi 802.11 b/g/n',
        'Alimentação 5 V (USB) / lógica 3,3 V',
        'RFID: SDA 5 · RST 22 · SCK 18 · MOSI 23 · MISO 19',
        'HC-SR04: TRIG 4 · ECHO 34',
        'Servo SG90: PWM GPIO 13',
        'LED GPIO 2 · Buzzer GPIO 12'
      ]
    },
    rfid: {
      nome: 'Leitor RFID MFRC522',
      descricao: 'Leitor de tags a 13,56 MHz no totem frontal. A UID lida é comparada ao banco de credenciais antes da liberação.',
      specs: [
        'Frequência: 13,56 MHz · interface SPI',
        'SDA/SS GPIO 5 · RST GPIO 22',
        'SCK GPIO 18 · MOSI GPIO 23 · MISO GPIO 19',
        'Alcance típico: 2 a 5 cm',
        'Tags válidas: B3 28 BD 40 e 86 7F D0 19'
      ]
    },
    ultrassonico: {
      nome: 'Sensor HC-SR04',
      descricao: 'Mede a distância sob a cancela. Abaixo de 5 cm aciona a trava anti-esmagamento e impede o fechamento do braço.',
      specs: [
        'Ultrassom a 40 kHz · alcance 2 a 400 cm',
        'TRIG GPIO 4 · ECHO GPIO 34',
        'Leitura normal simulada: 54,0 cm',
        'Bloqueio simulado: 3,2 cm (trava em 5,0 cm)',
        'Feixe verde = livre · feixe vermelho = bloqueado'
      ]
    },
    servo: {
      nome: 'Servomotor SG90',
      descricao: 'Atua na articulação da cancela. O braço parte de 0° (fechado) e sobe para 90° (aberto), girando pela ponta esquerda.',
      specs: [
        'Sinal PWM no GPIO 13',
        'Curso de 0° a 180° · torque ~1,8 kg·cm',
        'Posição fechada: 0° (barra horizontal)',
        'Posição aberta: 90° (barra vertical)',
        'Tempo de abertura/fechamento: 1,2 s'
      ]
    },
    lpr: {
      nome: 'Câmera LPR / OCR',
      descricao: 'Câmera de visão computacional instalada no topo da guarita. Reconhece a placa do veículo e cruza a leitura com a tag RFID.',
      specs: [
        'Campo de visão apontado para a pista',
        'OCR da placa ABC-1D23',
        'Autenticação combinada: LPR + RFID',
        'Confiança simulada: 98%',
        'Evento publicado em ctw/cancela/eventos'
      ]
    }
  };

  // ==========================================================================
  // 3. ESTADO OPERACIONAL DO CONTROLADOR
  // ==========================================================================
  const estado = {
    cancelaAberta: false,
    obstaculoAtivo: false,
    aguardandoFechamento: false,
    timerFechamento: null,
    intervaloAlarme: null,
    timerBuzzerHud: null,
    audioCtx: null,
    somMudo: false,
    lprEmAndamento: false
  };

  // ==========================================================================
  // 4. ÁUDIO DO BUZZER (WEB AUDIO API)
  // ==========================================================================
  function garantirAudioContext() {
    if (!estado.audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) { estado.audioCtx = new AudioContextClass(); }
    }
    if (estado.audioCtx?.state === 'suspended') {
      estado.audioCtx.resume().catch(() => {});
    }
  }

  /**
   * Toca o buzzer passivo (GPIO 12) por síntese.
   * ok   -> bip duplo curto (acesso liberado)
   * erro -> bip longo de 300 ms (acesso negado)
   * alarme -> bipe intermitente do anti-esmagamento
   */
  function tocarBuzzer(tipo) {
    sinalizarBuzzerHud(tipo);
    if (estado.somMudo) { return; }

    garantirAudioContext();
    if (!estado.audioCtx) { return; }

    const ctx = estado.audioCtx;
    const agora = ctx.currentTime;

    if (tipo === 'ok') {
      [0, 0.14].forEach((atraso, indice) => {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(indice === 0 ? 1046.5 : 1318.5, agora + atraso);
        ganho.gain.setValueAtTime(0.12, agora + atraso);
        ganho.gain.exponentialRampToValueAtTime(0.001, agora + atraso + 0.1);
        osc.connect(ganho);
        ganho.connect(ctx.destination);
        osc.start(agora + atraso);
        osc.stop(agora + atraso + 0.11);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();
    ganho.connect(ctx.destination);
    osc.connect(ganho);

    if (tipo === 'erro') {
      // Bip longo de erro: 300 ms
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, agora);
      ganho.gain.setValueAtTime(0.14, agora);
      ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.3);
      osc.start(agora);
      osc.stop(agora + 0.31);
    } else {
      // Alarme intermitente do anti-esmagamento
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, agora);
      ganho.gain.setValueAtTime(0.09, agora);
      ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.16);
      osc.start(agora);
      osc.stop(agora + 0.17);
    }
  }

  function iniciarAlarmeContinuo() {
    pararAlarmeContinuo();
    tocarBuzzer('alarme');
    estado.intervaloAlarme = setInterval(() => {
      if (estado.obstaculoAtivo) {
        tocarBuzzer('alarme');
      } else {
        pararAlarmeContinuo();
      }
    }, 900);
  }

  function pararAlarmeContinuo() {
    if (estado.intervaloAlarme) {
      clearInterval(estado.intervaloAlarme);
      estado.intervaloAlarme = null;
    }
  }

  // ==========================================================================
  // 5. ATUALIZAÇÃO DO HUD E PAYLOADS JSON
  // ==========================================================================
  function registrarPayload(payload) {
    const json = JSON.stringify(payload);
    console.info('[Node-RED MQTT]', json);

    if (!terminalLogs) { return; }

    const agora = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    const linha = document.createElement('div');
    linha.className = 'log-line latest';

    const carimbo = document.createElement('span');
    carimbo.className = 'log-time';
    carimbo.textContent = `[${agora}] `;

    linha.appendChild(carimbo);
    linha.appendChild(document.createTextNode(json));
    Array.from(terminalLogs.children).forEach((el) => el.classList.remove('latest'));
    terminalLogs.appendChild(linha);

    while (terminalLogs.children.length > 7) {
      terminalLogs.removeChild(terminalLogs.firstElementChild);
    }
    terminalLogs.scrollTop = terminalLogs.scrollHeight;
  }

  function atualizarMetrica(elemento, valor, vazio = false) {
    if (!elemento) { return; }
    elemento.textContent = valor;
    if (vazio) {
      elemento.setAttribute('data-vazio', 'true');
    } else {
      elemento.removeAttribute('data-vazio');
    }
  }

  function atualizarDistancia(valorCm) {
    const texto = `${valorCm.toFixed(1)} cm`;
    const bloqueado = valorCm < 5;

    if (distanciaValor) {
      distanciaValor.textContent = texto;
      distanciaValor.classList.toggle('danger', bloqueado);
    }
    if (distanciaBarra) {
      const pct = Math.min(100, Math.max(3, (valorCm / 60) * 100));
      distanciaBarra.style.width = `${pct}%`;
      distanciaBarra.classList.toggle('danger', bloqueado);
    }
    atualizarMetrica(hudDistancia, texto);
  }

  function atualizarStatus(chave, titulo, detalhe) {
    if (hudPainel) { hudPainel.dataset.status = chave; }
    if (hudStatus) { hudStatus.textContent = titulo; }
    if (hudStatusDetalhe) { hudStatusDetalhe.textContent = detalhe; }
  }

  /**
   * Atualiza LED físico (3D) e o mini-card do HUD.
   * #00e676 = liberado (HIGH) · #fbbf24 = alerta · #ef4444 = negado · #334155 = LOW
   */
  function atualizarLed(corHex) {
    const cor = String(corHex).toLowerCase();
    const ligado = cor !== '#334155';

    ledStatus?.setAttribute('material', {
      color: corHex,
      emissive: ligado ? corHex : '#000000',
      emissiveIntensity: ligado ? 1.4 : 0.0,
      roughness: 0.4,
      metalness: 0.0
    });

    if (!hudLedDot || !hudLedState) { return; }
    hudLedDot.classList.remove('led-on', 'led-warn', 'led-erro');

    if (cor === '#00e676') {
      hudLedDot.classList.add('led-on');
      hudLedState.textContent = 'HIGH (3.3V)';
    } else if (cor === '#fbbf24') {
      hudLedDot.classList.add('led-warn');
      hudLedState.textContent = 'HIGH (3.3V)';
    } else if (cor === '#ef4444') {
      hudLedDot.classList.add('led-erro');
      hudLedState.textContent = 'HIGH (3.3V)';
    } else {
      hudLedState.textContent = 'LOW (0V)';
    }
  }

  function sinalizarBuzzerHud(tipo) {
    if (!hudBuzzerDot || !hudBuzzerState) { return; }

    if (estado.somMudo) {
      hudBuzzerState.textContent = 'MUDO';
      return;
    }

    hudBuzzerDot.classList.add('buzzer-active');
    hudBuzzerState.textContent = 'ATIVO';

    if (estado.timerBuzzerHud) { clearTimeout(estado.timerBuzzerHud); }
    estado.timerBuzzerHud = setTimeout(() => {
      hudBuzzerDot.classList.remove('buzzer-active');
      hudBuzzerState.textContent = estado.obstaculoAtivo ? 'ALARME' : 'STANDBY';
    }, tipo === 'erro' ? 320 : 280);
  }

  // ==========================================================================
  // 6. CONTROLE DA CENA 3D
  // ==========================================================================
  function atualizarTotem3D(texto) {
    textoTotem3d?.setAttribute('value', texto);
  }

  function atualizarPlaca3D(placa) {
    textoPlaca3d?.setAttribute('value', placa);
  }

  function atualizarFeixe(bloqueado) {
    if (!feixeUltrassonico) { return; }

    if (bloqueado) {
      feixeUltrassonico.removeAttribute('animation__pulsar');
      feixeUltrassonico.setAttribute('material', {
        color: '#ff2d2d',
        opacity: 0.42,
        transparent: true,
        depthWrite: false,
        side: 'front'
      });
    } else {
      feixeUltrassonico.setAttribute('material', {
        color: '#4cd137',
        opacity: 0.13,
        transparent: true,
        depthWrite: false,
        side: 'front'
      });
      feixeUltrassonico.setAttribute(
        'animation__pulsar',
        'property: material.opacity; from: 0.07; to: 0.20; dur: 1400; dir: alternate; loop: true; easing: easeInOutSine'
      );
    }
  }

  function animarVeiculo(destinoZ, duracaoMs = 1800) {
    if (!veiculo) { return; }
    veiculo.removeAttribute('animation__deslocar');
    veiculo.setAttribute('animation__deslocar', {
      property: 'position',
      to: `-0.70 0 ${destinoZ}`,
      dur: duracaoMs,
      easing: 'easeInOutQuad'
    });
  }

  function reposicionarVeiculo() {
    if (!veiculo) { return; }
    veiculo.removeAttribute('animation__deslocar');
    veiculo.setAttribute('position', '-0.70 0 -3.10');
  }

  function limparTimerFechamento() {
    if (estado.timerFechamento) {
      clearTimeout(estado.timerFechamento);
      estado.timerFechamento = null;
    }
  }

  // ==========================================================================
  // 7. ABERTURA / FECHAMENTO E TRAVA ANTI-ESMAGAMENTO
  // ==========================================================================
  function abrirCancela(origem) {
    limparTimerFechamento();
    estado.aguardandoFechamento = true;

    if (!estado.cancelaAberta) {
      bracoCancela?.emit('cancela-abrir');
      estado.cancelaAberta = true;
    }

    atualizarStatus(
      'aberta',
      'CANCELA ABERTA',
      `Acesso liberado por ${origem}. Fechamento automático em 2 s se a via estiver livre.`
    );
    atualizarLed('#00e676');
    atualizarTotem3D('LIBERADO');
    atualizarDistancia(54.0);
    atualizarFeixe(false);
    tocarBuzzer('ok');
  }

  /**
   * Fecha a cancela com verificação do HC-SR04. Se houver obstáculo, mantém
   * o braço aberto e aciona a trava anti-esmagamento.
   */
  function fecharCancelaComSeguranca(origem = 'automática') {
    if (estado.obstaculoAtivo) {
      estado.aguardandoFechamento = estado.cancelaAberta;
      acionarObstaculo(3.2);
      return false;
    }

    limparTimerFechamento();
    estado.aguardandoFechamento = false;

    if (estado.cancelaAberta) {
      bracoCancela?.emit('cancela-fechar');
      estado.cancelaAberta = false;
    }

    atualizarStatus('fechada', 'CANCELA FECHADA', 'Via livre. Cancela fechada e sistema pronto.');
    atualizarLed('#334155');
    atualizarTotem3D('APROXIME');
    atualizarDistancia(54.0);
    atualizarFeixe(false);
    atualizarMetrica(hudEvento, 'cancela_fechada');
    if (hudBuzzerState && !estado.obstaculoAtivo) { hudBuzzerState.textContent = 'STANDBY'; }

    registrarPayload({
      topico: 'ctw/cancela/eventos',
      evento: 'cancela_fechada'
    });
    return true;
  }

  /** Agenda o fechamento automático 2 s após a abertura. */
  function agendarFechamentoAutomatico() {
    limparTimerFechamento();
    estado.timerFechamento = setTimeout(() => {
      estado.timerFechamento = null;
      fecharCancelaComSeguranca('temporizada');
    }, 2000);
  }

  function acionarObstaculo(distanciaCm = 3.2) {
    estado.obstaculoAtivo = true;

    // Cancela o fechamento agendado; a trava assume o controle.
    if (estado.timerFechamento) {
      clearTimeout(estado.timerFechamento);
      estado.timerFechamento = null;
    }
    estado.aguardandoFechamento = estado.cancelaAberta;

    atualizarDistancia(distanciaCm);
    atualizarStatus(
      'bloqueio',
      'BLOQUEIO ANTI-ESMAGAMENTO',
      `Objeto a ${distanciaCm.toFixed(1)} cm (< 5,0 cm). Fechamento bloqueado até a via ser liberada.`
    );
    atualizarLed('#fbbf24');
    atualizarTotem3D('BLOQUEIO');
    atualizarFeixe(true);
    atualizarMetrica(hudEvento, 'objeto_bloqueando');

    if (hudAlerta) { hudAlerta.hidden = false; }
    if (hudAlertaTexto) {
      hudAlertaTexto.textContent =
        `Objeto detectado a ${distanciaCm.toFixed(1)} cm (< 5,0 cm) — fechamento da cancela bloqueado.`;
    }

    iniciarAlarmeContinuo();

    registrarPayload({
      topico: 'ctw/cancela/alertas',
      alerta: 'objeto_bloqueando'
    });
  }

  function liberarObstaculo() {
    estado.obstaculoAtivo = false;
    pararAlarmeContinuo();

    if (hudAlerta) { hudAlerta.hidden = true; }
    if (hudBuzzerDot) { hudBuzzerDot.classList.remove('buzzer-active'); }
    if (hudBuzzerState) { hudBuzzerState.textContent = 'STANDBY'; }

    atualizarDistancia(54.0);
    atualizarFeixe(false);

    const precisaFechar = estado.cancelaAberta || estado.aguardandoFechamento;
    if (precisaFechar) {
      // publicarCancelaFechada = true: o braço vai para 0° e o evento é logado.
      fecharCancelaComSeguranca('manual');
    } else {
      // Braço já estava em 0°: ainda assim registra o fechamento, como o
      // firmware do ESP32 faz ao fim do ciclo (tópico ctw/cancela/eventos).
      atualizarStatus('fechada', 'CANCELA FECHADA', 'Zona do sensor desobstruída. Via livre.');
      atualizarLed('#334155');
      atualizarTotem3D('APROXIME');
      atualizarMetrica(hudEvento, 'cancela_fechada');
      registrarPayload({
        topico: 'ctw/cancela/eventos',
        evento: 'cancela_fechada',
        distancia_cm: 54.0
      });
    }
  }

  // ==========================================================================
  // 8. AÇÕES DOS BOTÕES
  // ==========================================================================
  function executarAcessoAutorizado(chaveTag, origem) {
    if (estado.obstaculoAtivo) {
      acionarObstaculo(3.2);
      return;
    }

    const credencial = TAGS_AUTORIZADAS[chaveTag];
    if (!credencial) { return; }

    reposicionarVeiculo();
    atualizarPlaca3D(PLACA_VALIDA);
    atualizarMetrica(hudPlaca, PLACA_VALIDA);
    atualizarMetrica(hudRfid, credencial.tag);
    atualizarMetrica(hudEvento, 'acesso_permitido');

    abrirCancela(origem);
    animarVeiculo(2.30, 1800);

    registrarPayload({
      topico: 'ctw/cancela/eventos',
      evento: 'acesso_permitido',
      tag: credencial.tag,
      placa_lpr: PLACA_VALIDA,
      metodo: origem
    });

    agendarFechamentoAutomatico();
  }

  function simularTag1() {
    executarAcessoAutorizado('tag1', 'RFID (Tag 1)');
  }

  function simularTag2() {
    executarAcessoAutorizado('tag2', 'RFID (Tag 2)');
  }

  /** Destaca o campo de visão da câmera LPR por alguns instantes. */
  function destacarCampoLpr() {
    if (!campoVisaoLpr) { return; }
    campoVisaoLpr.setAttribute('material', {
      color: '#00e676',
      opacity: 0.24,
      transparent: true,
      depthWrite: false,
      side: 'double',
      emissive: '#00e676',
      emissiveIntensity: 0.5
    });
    setTimeout(() => {
      campoVisaoLpr.setAttribute('material', {
        color: '#ffd54f',
        opacity: 0.07,
        transparent: true,
        depthWrite: false,
        side: 'double',
        emissive: '#000000',
        emissiveIntensity: 0.0
      });
    }, 1800);
  }

  function simularLeituraPlaca() {
    if (estado.lprEmAndamento) { return; }
    estado.lprEmAndamento = true;

    reposicionarVeiculo();
    atualizarPlaca3D(PLACA_VALIDA);
    atualizarMetrica(hudPlaca, PLACA_VALIDA);
    atualizarMetrica(hudEvento, 'placa_reconhecida');
    destacarCampoLpr();

    registrarPayload({
      topico: 'ctw/cancela/eventos',
      evento: 'placa_reconhecida',
      placa_lpr: PLACA_VALIDA,
      confianca: 0.98
    });

    setTimeout(() => {
      estado.lprEmAndamento = false;
      if (!estado.obstaculoAtivo) {
        executarAcessoAutorizado('tag1', 'LPR + RFID');
      }
    }, 900);
  }

  function simularTagInvalida() {
    limparTimerFechamento();
    estado.aguardandoFechamento = false;

    // Garante o braço fechado sem publicar um fechamento extra.
    if (estado.cancelaAberta) {
      bracoCancela?.emit('cancela-fechar');
      estado.cancelaAberta = false;
    }

    reposicionarVeiculo();
    atualizarPlaca3D(PLACA_INVALIDA);
    atualizarMetrica(hudPlaca, PLACA_INVALIDA);
    atualizarMetrica(hudRfid, TAG_INVALIDA.tag);
    atualizarMetrica(hudEvento, 'acesso_negado');
    atualizarDistancia(54.0);
    atualizarFeixe(false);

    atualizarStatus(
      'negado',
      'CANCELA FECHADA',
      'Acesso negado: tag não cadastrada. O braço permanece em 0°.'
    );
    atualizarLed('#ef4444');
    atualizarTotem3D('NEGADO');

    if (hudAlerta) { hudAlerta.hidden = true; }
    tocarBuzzer('erro');

    registrarPayload({
      topico: 'ctw/cancela/eventos',
      evento: 'acesso_negado',
      tag: TAG_INVALIDA.tag,
      placa_lpr: PLACA_INVALIDA
    });
  }

  // ==========================================================================
  // 9. INSPEÇÃO DOS COMPONENTES 3D (RAYCASTING)
  // ==========================================================================
  function exibirDetalhesComponente(chave) {
    const detalhe = DETALHES_COMPONENTES[chave];
    if (!detalhe) { return; }

    if (infoTitulo) { infoTitulo.textContent = `Prototipagem IoT — ${detalhe.nome}`; }
    if (infoDesc) { infoDesc.textContent = detalhe.descricao; }

    if (infoComponente && infoComponenteTitulo && infoComponenteSpecs) {
      infoComponente.hidden = false;
      infoComponenteTitulo.textContent = `Componente selecionado: ${detalhe.nome}`;
      infoComponenteSpecs.innerHTML = '';
      detalhe.specs.forEach((spec) => {
        const li = document.createElement('li');
        li.textContent = spec;
        infoComponenteSpecs.appendChild(li);
      });
    }
  }

  function configurarInspecao3D() {
    if (typeof THREE === 'undefined') { return; }

    const canvas = cena?.querySelector('canvas.a-canvas');
    if (!canvas) {
      setTimeout(configurarInspecao3D, 500);
      return;
    }

    let inicioX = 0;
    let inicioY = 0;

    canvas.addEventListener('pointerdown', (evento) => {
      inicioX = evento.clientX;
      inicioY = evento.clientY;
    });

    canvas.addEventListener('pointerup', (evento) => {
      // Ignora arrastar/olhar: só trata como clique se o dedo quase não moveu.
      if (Math.abs(evento.clientX - inicioX) > 8 || Math.abs(evento.clientY - inicioY) > 8) {
        return;
      }

      const camera = cena.camera;
      if (!camera) { return; }

      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((evento.clientX - rect.left) / rect.width) * 2 - 1,
        -((evento.clientY - rect.top) / rect.height) * 2 + 1
      );

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);

      const alvos = Array.from(document.querySelectorAll('[data-componente]'))
        .map((el) => el.object3D)
        .filter(Boolean);

      const intersecoes = raycaster.intersectObjects(alvos, true);

      // Percorre TODAS as interseções: feixes translúcidos e cones de visão são
      // marcados com data-ignorar-inspecao para não "roubar" o clique.
      for (const intersecao of intersecoes) {
        let objeto = intersecao.object;
        let componente = null;

        while (objeto) {
          const el = objeto.el;
          if (el && el.dataset) {
            if (el.dataset.ignorarInspecao !== undefined) { break; }
            if (el.dataset.componente) {
              componente = el.dataset.componente;
              break;
            }
          }
          objeto = objeto.parent;
        }

        if (componente) {
          exibirDetalhesComponente(componente);
          return;
        }
      }
    });
  }

  // ==========================================================================
  // 10. CONEXÃO WEBAR / MARCADOR HIRO
  // ==========================================================================
  function configurarStatusConexao() {
    if (app.modo === 'inspecao') {
      if (hudConexao) { hudConexao.dataset.estado = 'conectado'; }
      if (hudConexaoTexto) { hudConexaoTexto.textContent = 'Inspeção 3D ativa'; }
      return;
    }

    if (marcador) {
      marcador.addEventListener('markerFound', () => {
        if (hudConexao) { hudConexao.dataset.estado = 'conectado'; }
        if (hudConexaoTexto) { hudConexaoTexto.textContent = 'Marcador Hiro detectado'; }
        if (hudAviso) { hudAviso.hidden = true; }
      });

      marcador.addEventListener('markerLost', () => {
        if (hudConexao) { hudConexao.dataset.estado = 'inicializando'; }
        if (hudConexaoTexto) { hudConexaoTexto.textContent = 'Procurando marcador Hiro…'; }
      });
    }

    cena?.addEventListener('loaded', () => {
      if (app.modo === 'ar' && hudConexao?.dataset.estado === 'inicializando') {
        if (hudConexaoTexto) { hudConexaoTexto.textContent = 'Aponte para o marcador Hiro'; }
      }
    });
  }

  // ==========================================================================
  // 11. INICIALIZAÇÃO
  // ==========================================================================
  btnTag1?.addEventListener('click', simularTag1);
  btnTag2?.addEventListener('click', simularTag2);
  btnLerPlaca?.addEventListener('click', simularLeituraPlaca);
  btnNaoCadastrada?.addEventListener('click', simularTagInvalida);
  btnObstaculo?.addEventListener('click', () => acionarObstaculo(3.2));
  btnLiberar?.addEventListener('click', liberarObstaculo);

  // Controle do áudio real do buzzer (o restante da simulação continua igual).
  // "Buzzer Ativo" / "Buzzer Mudo": muta apenas o som, a lógica não muda.
  if (btnMute) {
    btnMute.addEventListener('click', () => {
      estado.somMudo = !estado.somMudo;
      btnMute.classList.toggle('muted', estado.somMudo);
      btnMute.setAttribute('aria-pressed', String(estado.somMudo));
      btnMute.title = estado.somMudo
        ? 'Buzzer silenciado — clique para ativar'
        : 'Buzzer ativo — clique para silenciar';

      const rotulo = document.getElementById('mute-label');
      if (rotulo) { rotulo.textContent = estado.somMudo ? 'Buzzer Mudo' : 'Buzzer Ativo'; }

      if (estado.somMudo) {
        pararAlarmeContinuo();
        if (hudBuzzerState) { hudBuzzerState.textContent = 'MUDO'; }
      } else {
        if (hudBuzzerState) { hudBuzzerState.textContent = 'STANDBY'; }
        if (estado.obstaculoAtivo) { iniciarAlarmeContinuo(); }
      }
    });
  }

  // Estado inicial coerente com a cena fechada.
  atualizarStatus('fechada', 'CANCELA FECHADA', 'Aproxime o veículo do leitor RFID.');
  atualizarLed('#334155');
  atualizarDistancia(54.0);
  atualizarFeixe(false);
  atualizarTotem3D('APROXIME');
  atualizarPlaca3D(PLACA_VALIDA);

  registrarPayload({ topico: 'ctw/cancela/status', status: 'online' });

  configurarStatusConexao();
  configurarInspecao3D();
});

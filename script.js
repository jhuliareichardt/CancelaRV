/**
 * ============================================================================
 * PROJETO .....: Sistema Inteligente de Controle de Acesso para Estacionamentos
 *                com Sistema Anti-Esmagamento — Gêmeo Digital / WebAR
 * DISCIPLINA ..: Realidade Virtual aplicada à Simulação Industrial — MA77 / SENAI
 * RESPONSÁVEL .: Victor — Lógica de Simulação IoT, LPR/OCR, Anti-Esmagamento
 *                e Integração HUD / Cena 3D / Payloads JSON (Node-RED)
 * ARQUIVO .....: script.js
 * ============================================================================
 */

document.addEventListener('DOMContentLoaded', () => {
    'use strict';
  
    // ==========================================================================
    // 1. REFERÊNCIAS DA API PÚBLICA (window.CANCELA_AR) E ELEMENTOS DO DOM
    // ==========================================================================
    const app = window.CANCELA_AR || {};
    const refs = app.refs || {};
  
    // Cena 3D (A-Frame)
    const cena = app.cena || document.getElementById('cena-ar');
    const marcador = app.marcador || document.getElementById('marcador-hiro');
    const bracoCancela = refs.bracoCancela || document.getElementById('braco-cancela');
    const ledStatus = refs.ledStatus || document.getElementById('led-status');
    const feixeUltrassonico = refs.feixeUltrassonico || document.getElementById('feixe-ultrassonico');
    const veiculo = refs.veiculo || document.getElementById('veiculo-3d');
    const textoPlaca3d = refs.textoPlaca || document.getElementById('texto-placa-3d');
    const textoTotem3d = refs.textoTotem || document.getElementById('texto-totem-3d');
  
    // HUD — Conexão e Avisos
    const hudConexao = document.getElementById('hud-conexao');
    const hudConexaoTexto = document.getElementById('hud-conexao-texto');
    const hudAviso = document.getElementById('hud-aviso');
    const hudAvisoTexto = document.getElementById('hud-aviso-texto');
  
    // HUD — Painel Operacional e Métricas
    const hudPainel = document.getElementById('hud-painel');
    const hudStatus = document.getElementById('hud-status');
    const hudStatusDetalhe = document.getElementById('hud-status-detalhe');
    const hudPlaca = document.getElementById('hud-placa');
    const hudDistancia = document.getElementById('hud-distancia');
    const hudRfid = document.getElementById('hud-rfid');
    const hudEvento = document.getElementById('hud-evento');
  
    // HUD — Alerta Anti-Esmagamento e Histórico
    const hudAlerta = document.getElementById('hud-alerta');
    const hudAlertaTexto = document.getElementById('hud-alerta-texto');
    const hudListaEventos = document.getElementById('hud-lista-eventos');
  
    // Controles de Simulação
    const btnAutorizado = document.getElementById('btn-acesso-autorizado');
    const btnNegado = document.getElementById('btn-acesso-negado');
    const btnObstaculo = document.getElementById('btn-obstaculo');
    const btnReset = document.getElementById('btn-reset');
    const btnMute = document.getElementById('btn-mute');

    // HUD complementar (painéis técnicos unificados — ex-Projeto_VR)
    const distanciaValor = document.getElementById('distancia-valor');
    const distanciaBarra = document.getElementById('distancia-barra');
    const hudLedDot = document.getElementById('hud-led-dot');
    const hudLedState = document.getElementById('hud-led-state');
    const hudBuzzerDot = document.getElementById('hud-buzzer-dot');
    const hudBuzzerState = document.getElementById('hud-buzzer-state');
    const terminalLogs = document.getElementById('terminal-logs');
  
    // ==========================================================================
    // 2. BANCO DE CREDENCIAIS CADASTRADAS (PAR RFID MFRC522 + PLACA LPR)
    // ==========================================================================
    const VEICULOS_AUTORIZADOS = [
      { uid: 'B3:28:BD:40', placa: 'QWE-4A21', motorista: 'Colaborador SENAI #01' },
      { uid: '86:7F:D0:19', placa: 'SCX-9B88', motorista: 'Frota Técnica #02' },
      { uid: '4A:91:C2:0E', placa: 'ABC-1D23', motorista: 'Visitante Credenciado #03' }
    ];
  
    const VEICULO_NAO_CADASTRADO = {
      uid: '9F:12:A0:77',
      placa: 'XXX-0000'
    };
  
    // ==========================================================================
    // 3. ESTADO OPERACIONAL DO CONTROLADOR (GÊMEO DIGITAL ESP32)
    // ==========================================================================
    const estado = {
      cancelaAberta: false,
      obstaculoAtivo: false,
      aguardandoFechamento: false,
      indiceVeiculo: 0,
      timerFechamento: null,
      timerReavaliacao: null,
      intervaloAlarme: null,
      audioCtx: null,
      somMudo: false,
      timerBuzzerHud: null
    };
  
    // ==========================================================================
    // 4. SISTEMA DE ÁUDIO (WEB AUDIO API + FALLBACK PARA ASSETS #sfx-*)
    // ==========================================================================
    function garantirAudioContext() {
      if (!estado.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          estado.audioCtx = new AudioContextClass();
        }
      }
      if (estado.audioCtx?.state === 'suspended') {
        estado.audioCtx.resume().catch(() => {});
      }
    }
  
    function tocarBuzzer(tipo) {
      // Respeita o botão "Buzzer ativo/mudo" do HUD (integração da interface).
      if (estado.somMudo) return;

      // Sinaliza o atuador no painel (independe de áudio externo existir).
      sinalizarBuzzerHud(tipo);

      // Tenta tocar áudio externo se Julia tiver registrado em <a-assets>
      const mapaSfx = {
        ok: '#sfx-ok',
        erro: '#sfx-erro',
        alarme: '#sfx-alarme'
      };
      const elAudio = document.querySelector(mapaSfx[tipo]);
      if (elAudio?.play) {
        elAudio.currentTime = 0;
        elAudio.play().catch(() => {});
        return;
      }
  
      // Síntese sonora do buzzer passivo (GPIO 12 do ESP32) via Web Audio API
      garantirAudioContext();
      if (!estado.audioCtx) return;
  
      const agora = estado.audioCtx.currentTime;
      const osc = estado.audioCtx.createOscillator();
      const ganho = estado.audioCtx.createGain();
  
      if (tipo === 'ok') {
        // Dois bipes agudos curtos de confirmação
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046.5, agora); // Dó6
        osc.frequency.setValueAtTime(1318.5, agora + 0.09); // Mi6
        ganho.gain.setValueAtTime(0.12, agora);
        ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.22);
        osc.connect(ganho);
        ganho.connect(estado.audioCtx.destination);
        osc.start(agora);
        osc.stop(agora + 0.23);
      } else if (tipo === 'erro') {
        // Tom grave contínuo de acesso negado
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(185, agora);
        ganho.gain.setValueAtTime(0.14, agora);
        ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.45);
        osc.connect(ganho);
        ganho.connect(estado.audioCtx.destination);
        osc.start(agora);
        osc.stop(agora + 0.46);
      } else if (tipo === 'alarme') {
        // Bipe intermitente de alerta anti-esmagamento
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, agora);
        ganho.gain.setValueAtTime(0.09, agora);
        ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.16);
        osc.connect(ganho);
        ganho.connect(estado.audioCtx.destination);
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
    // 5. FUNÇÕES DE ATUALIZAÇÃO DO HUD E PAYLOADS JSON (NODE-RED / MQTT)
    // ==========================================================================
    function atualizarMetrica(elemento, valor, vazio = false) {
      if (!elemento) return;
      elemento.textContent = valor;
      if (vazio) {
        elemento.setAttribute('data-vazio', 'true');
      } else {
        elemento.removeAttribute('data-vazio');
      }

      // Ponte com o painel de telemetria do HC-SR04 (barra de 0 a 60 cm).
      if (elemento === hudDistancia) {
        atualizarBarraDistancia(valor, vazio);
      }
    }

    /**
     * Atualiza a barra do sensor ultrassônico e destaca a zona de perigo.
     * @param {string} valorTexto Texto exibido no HUD (ex.: "3.2 cm").
     * @param {boolean} vazio     true quando não há leitura válida.
     */
    function atualizarBarraDistancia(valorTexto, vazio = false) {
      if (!distanciaValor || !distanciaBarra) return;

      const cm = vazio ? NaN : parseFloat(String(valorTexto).replace(',', '.'));
      const valido = Number.isFinite(cm);

      distanciaValor.textContent = vazio ? '— cm' : valorTexto;

      const pct = valido ? Math.min(100, Math.max(3, (cm / 60) * 100)) : 0;
      distanciaBarra.style.width = `${pct}%`;

      const bloqueado = valido && cm < 5;
      distanciaValor.classList.toggle('danger', bloqueado);
      distanciaBarra.classList.toggle('danger', bloqueado);
    }

    /**
     * Espelha o payload JSON no console do dock inferior (Node-RED / MQTT).
     * Mantém no máximo 6 linhas para não crescer indefinidamente.
     */
    function registrarTerminal(payloadObj) {
      if (!terminalLogs) return;

      const placeholder = terminalLogs.querySelector('.log-vazio');
      if (placeholder) placeholder.remove();

      const hora = new Date().toLocaleTimeString('pt-BR', { hour12: false });
      const linha = document.createElement('div');
      linha.className = 'log-line latest';

      const carimbo = document.createElement('span');
      carimbo.className = 'log-time';
      carimbo.textContent = `[${hora}]`;

      linha.appendChild(carimbo);
      linha.appendChild(document.createTextNode(JSON.stringify(payloadObj)));

      Array.from(terminalLogs.children).forEach((el) => el.classList.remove('latest'));
      terminalLogs.appendChild(linha);

      while (terminalLogs.children.length > 6) {
        terminalLogs.removeChild(terminalLogs.firstElementChild);
      }
      terminalLogs.scrollTop = terminalLogs.scrollHeight;
    }

    /**
     * Reflete no painel de atuadores a cor aplicada ao LED 3D (GPIO 2).
     * Verde = liberado · âmbar = bloqueio · vermelho = acesso negado.
     */
    function atualizarLedHud(corHex) {
      if (!hudLedDot || !hudLedState) return;

      hudLedDot.classList.remove('led-on', 'led-warn', 'led-erro');
      const cor = String(corHex).toLowerCase();

      if (cor === '#00e676') {
        hudLedDot.classList.add('led-on');
        hudLedState.textContent = 'HIGH (3.3V)';
      } else if (cor === '#ffc107') {
        hudLedDot.classList.add('led-warn');
        hudLedState.textContent = 'ALERTA';
      } else {
        hudLedDot.classList.add('led-erro');
        hudLedState.textContent = 'HIGH — NEGADO';
      }
    }

    /** Pisca o indicador do buzzer (GPIO 12) por ~380 ms a cada bipe. */
    function sinalizarBuzzerHud(tipo) {
      if (!hudBuzzerDot || !hudBuzzerState) return;

      hudBuzzerDot.classList.add('buzzer-active');
      hudBuzzerState.textContent =
        tipo === 'ok' ? 'BEEP OK' : tipo === 'erro' ? 'BEEP ERRO' : 'ALARME';

      if (estado.timerBuzzerHud) clearTimeout(estado.timerBuzzerHud);
      estado.timerBuzzerHud = setTimeout(() => {
        hudBuzzerDot.classList.remove('buzzer-active');
        hudBuzzerState.textContent = estado.somMudo ? 'MUDO' : 'STANDBY';
      }, 380);
    }
  
    function registrarEventoNodeRed(descricao, payloadObj) {
      const payloadComTimestamp = {
        ...payloadObj,
        timestamp: new Date().toISOString()
      };
  
      const jsonFormatado = JSON.stringify(payloadComTimestamp);
      console.info('[Node-RED MQTT]', jsonFormatado);

      // Espelha o mesmo payload no console JSON do dock inferior.
      registrarTerminal(payloadComTimestamp);

      if (!hudListaEventos) return;
  
      // Remove o placeholder inicial no primeiro evento
      const itemVazio = hudListaEventos.querySelector('.hud__log-item--vazio');
      if (itemVazio) {
        itemVazio.remove();
      }
  
      const hora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
  
      const li = document.createElement('li');
      li.className = 'hud__log-item';
      li.textContent = `[${hora}] ${descricao} — ${jsonFormatado}`;
  
      hudListaEventos.prepend(li);
  
      // Mantém os 8 eventos mais recentes para não poluir o HUD em telas menores
      while (hudListaEventos.children.length > 8) {
        hudListaEventos.removeChild(hudListaEventos.lastElementChild);
      }
    }
  
    function atualizarEstadoPainel(statusCss, titulo, detalhe) {
      if (hudPainel) {
        hudPainel.dataset.status = statusCss; // neutro | autorizado | negado | bloqueio
      }
      if (hudStatus) {
        hudStatus.textContent = titulo;
      }
      if (hudStatusDetalhe) {
        hudStatusDetalhe.textContent = detalhe;
      }
    }
  
    // ==========================================================================
    // 6. CONTROLE DOS ATUADORES E ELEMENTOS 3D (A-FRAME)
    // ==========================================================================
    function atualizarLed3D(corHex) {
      ledStatus?.setAttribute('material', {
        color: corHex,
        emissive: corHex,
        emissiveIntensity: 1.4,
        roughness: 0.4,
        metalness: 0.0
      });

      // Espelha a cor no indicador do painel de atuadores.
      atualizarLedHud(corHex);
    }
  
    function atualizarTotem3D(texto) {
      textoTotem3d?.setAttribute('value', texto);
    }
  
    function atualizarPlaca3D(placa) {
      textoPlaca3d?.setAttribute('value', placa);
    }
  
    function atualizarFeixeUltrassonico(bloqueado) {
      if (!feixeUltrassonico) return;
  
      if (bloqueado) {
        feixeUltrassonico.removeAttribute('animation__pulsar');
        feixeUltrassonico.setAttribute('material', {
          color: '#ff5252',
          opacity: 0.45,
          transparent: true,
          depthWrite: false,
          side: 'front'
        });
      } else {
        feixeUltrassonico.setAttribute('material', {
          color: '#00e5ff',
          opacity: 0.12,
          transparent: true,
          depthWrite: false,
          side: 'front'
        });
        feixeUltrassonico.setAttribute(
          'animation__pulsar',
          'property: material.opacity; from: 0.06; to: 0.20; dur: 1400; dir: alternate; loop: true; easing: easeInOutSine'
        );
      }
    }
  
    function animarVeiculo(destinoZ, duracaoMs = 2200) {
      if (!veiculo) return;
      veiculo.removeAttribute('animation__deslocar');
      veiculo.setAttribute('animation__deslocar', {
        property: 'position',
        to: `-0.70 0 ${destinoZ}`,
        dur: duracaoMs,
        easing: 'easeInOutQuad'
      });
    }
  
    function reposicionarVeiculoImediato() {
      if (!veiculo) return;
      veiculo.removeAttribute('animation__deslocar');
      veiculo.setAttribute('position', '-0.70 0 -3.10');
    }
  
    function abrirCancela3D() {
      if (!estado.cancelaAberta) {
        bracoCancela?.emit('cancela-abrir');
        estado.cancelaAberta = true;
      }
    }
  
    function fecharCancela3D() {
      if (estado.cancelaAberta) {
        bracoCancela?.emit('cancela-fechar');
        estado.cancelaAberta = false;
      }
    }
  
    // ==========================================================================
    // 7. ROTINA ANTI-ESMAGAMENTO (SENSOR HC-SR04 < 5 CM)
    // ==========================================================================
    function limparTimersCancela() {
      if (estado.timerFechamento) {
        clearTimeout(estado.timerFechamento);
        estado.timerFechamento = null;
      }
      if (estado.timerReavaliacao) {
        clearInterval(estado.timerReavaliacao);
        estado.timerReavaliacao = null;
      }
    }
  
    function tentarFecharCancelaComSeguranca() {
      // Verifica leitura do sensor ultrassônico HC-SR04 antes de acionar o servo SG90
      if (estado.obstaculoAtivo) {
        estado.aguardandoFechamento = true;
        acionarBloqueioAntiEsmagamento(3.2);
        return;
      }
  
      estado.aguardandoFechamento = false;
      fecharCancela3D();
      atualizarLed3D('#00e676');
      atualizarTotem3D('APROXIME');
      atualizarEstadoPainel(
        'neutro',
        'AGUARDANDO',
        'Via livre confirmada pelo HC-SR04. Cancela fechada.'
      );
      atualizarMetrica(hudDistancia, '132 cm');
      atualizarMetrica(hudEvento, 'cancela_fechada');
  
      registrarEventoNodeRed('Cancela fechada automaticamente', {
        topico: 'ctw/cancela/eventos',
        evento: 'cancela_fechada',
        distancia_cm: 132
      });
    }
  
    function acionarBloqueioAntiEsmagamento(distanciaCm = 3.2) {
      estado.obstaculoAtivo = true;
  
      // Interrompe fechamento automático se estiver agendado
      if (estado.timerFechamento) {
        clearTimeout(estado.timerFechamento);
        estado.timerFechamento = null;
        estado.aguardandoFechamento = true;
      }
  
      // Atualiza HUD e Alerta Crítico
      if (hudAlerta) {
        hudAlerta.hidden = false;
      }
      if (hudAlertaTexto) {
        hudAlertaTexto.textContent = `Objeto detectado a ${distanciaCm.toFixed(1)} cm (< 5 cm) — fechamento da cancela bloqueado.`;
      }
  
      atualizarEstadoPainel(
        'bloqueio',
        'BLOQUEADO',
        'Proteção anti-esmagamento ativa! Remova o obstáculo sob a cancela.'
      );
      atualizarMetrica(hudDistancia, `${distanciaCm.toFixed(1)} cm`);
      atualizarMetrica(hudEvento, 'objeto_bloqueando');
  
      // Atualiza Cena 3D e Buzzer
      atualizarLed3D('#ffc107');
      atualizarTotem3D('BLOQUEIO');
      atualizarFeixeUltrassonico(true);
      iniciarAlarmeContinuo();
  
      registrarEventoNodeRed('Bloqueio anti-esmagamento acionado', {
        topico: 'ctw/cancela/alertas',
        alerta: 'objeto_bloqueando',
        distancia_cm: distanciaCm,
        cancela_aberta: estado.cancelaAberta
      });
  
      // Loop de supervisão contínua (reavalia a cada 2s enquanto houver bloqueio)
      if (!estado.timerReavaliacao) {
        estado.timerReavaliacao = setInterval(() => {
          if (!estado.obstaculoAtivo) {
            clearInterval(estado.timerReavaliacao);
            estado.timerReavaliacao = null;
            if (estado.aguardandoFechamento) {
              tentarFecharCancelaComSeguranca();
            }
          }
        }, 2000);
      }
    }
  
    function liberarObstaculo() {
      estado.obstaculoAtivo = false;
      pararAlarmeContinuo();
  
      if (hudAlerta) {
        hudAlerta.hidden = true;
      }
  
      atualizarFeixeUltrassonico(false);
      atualizarMetrica(hudDistancia, '48 cm');
  
      if (estado.aguardandoFechamento) {
        tentarFecharCancelaComSeguranca();
      } else if (estado.cancelaAberta) {
        atualizarLed3D('#00e676');
        atualizarTotem3D('LIBERADO');
        atualizarEstadoPainel(
          'autorizado',
          'LIBERADO',
          'Obstáculo removido. Fechamento automático retomado.'
        );
        estado.timerFechamento = setTimeout(tentarFecharCancelaComSeguranca, 2000);
      } else {
        atualizarLed3D('#00e676');
        atualizarTotem3D('APROXIME');
        atualizarEstadoPainel(
          'neutro',
          'AGUARDANDO',
          'Zona do sensor HC-SR04 desobstruída.'
        );
        atualizarMetrica(hudEvento, 'via_liberada');
      }
    }
  
    // ==========================================================================
    // 8. AÇÕES DOS BOTÕES DE SIMULAÇÃO DO HUD
    // ==========================================================================
    function simularAcessoAutorizado() {
      if (estado.obstaculoAtivo) {
        acionarBloqueioAntiEsmagamento(3.2);
        return;
      }
  
      limparTimersCancela();
  
      // Seleciona o próximo veículo cadastrado e reinicia posição na entrada
      const veiculoAtual = VEICULOS_AUTORIZADOS[estado.indiceVeiculo];
      estado.indiceVeiculo = (estado.indiceVeiculo + 1) % VEICULOS_AUTORIZADOS.length;
  
      reposicionarVeiculoImediato();
  
      // Atualiza HUD com dupla autenticação (RFID + LPR)
      atualizarEstadoPainel(
        'autorizado',
        'LIBERADO',
        `Credencial validada (${veiculoAtual.motorista}). Cancela aberta.`
      );
      atualizarMetrica(hudPlaca, veiculoAtual.placa);
      atualizarMetrica(hudDistancia, '48 cm');
      atualizarMetrica(hudRfid, veiculoAtual.uid);
      atualizarMetrica(hudEvento, 'acesso_permitido');
  
      // Atualiza Cena 3D e Áudio
      atualizarPlaca3D(veiculoAtual.placa);
      atualizarTotem3D('LIBERADO');
      atualizarLed3D('#00e676');
      abrirCancela3D();
      tocarBuzzer('ok');
  
      // Move o veículo através da cancela até a área interna
      setTimeout(() => {
        animarVeiculo(2.30, 2400);
      }, 350);
  
      registrarEventoNodeRed(`Acesso autorizado (${veiculoAtual.placa})`, {
        topico: 'ctw/cancela/eventos',
        evento: 'acesso_permitido',
        uid: veiculoAtual.uid,
        placa_lpr: veiculoAtual.placa,
        distancia_cm: 48
      });
  
      // Agenda fechamento automático após passagem do veículo
      estado.aguardandoFechamento = true;
      estado.timerFechamento = setTimeout(() => {
        tentarFecharCancelaComSeguranca();
      }, 3200);
    }
  
    function simularAcessoNegado() {
      limparTimersCancela();
  
      if (!estado.obstaculoAtivo) {
        fecharCancela3D();
        reposicionarVeiculoImediato();
      }
  
      atualizarEstadoPainel(
        'negado',
        'NEGADO',
        'Tag RFID ou placa LPR não autorizada no banco de dados.'
      );
      atualizarMetrica(hudPlaca, VEICULO_NAO_CADASTRADO.placa);
      atualizarMetrica(hudDistancia, estado.obstaculoAtivo ? '3.2 cm' : '42 cm');
      atualizarMetrica(hudRfid, VEICULO_NAO_CADASTRADO.uid);
      atualizarMetrica(hudEvento, 'acesso_negado');
  
      atualizarPlaca3D(VEICULO_NAO_CADASTRADO.placa);
      atualizarTotem3D('NEGADO');
      atualizarLed3D('#d32f2f');
      tocarBuzzer('erro');
  
      registrarEventoNodeRed(`Acesso negado (${VEICULO_NAO_CADASTRADO.placa})`, {
        topico: 'ctw/cancela/eventos',
        evento: 'acesso_negado',
        uid: VEICULO_NAO_CADASTRADO.uid,
        placa_lpr: VEICULO_NAO_CADASTRADO.placa
      });
    }
  
    function alternarObstaculo() {
      if (estado.obstaculoAtivo) {
        liberarObstaculo();
      } else {
        acionarBloqueioAntiEsmagamento(3.2);
      }
    }
  
    function resetarSistema() {
      limparTimersCancela();
      pararAlarmeContinuo();
  
      estado.obstaculoAtivo = false;
      estado.aguardandoFechamento = false;
  
      // Restaura Cena 3D
      fecharCancela3D();
      reposicionarVeiculoImediato();
      atualizarLed3D('#00e676');
      atualizarTotem3D('APROXIME');
      atualizarPlaca3D('ABC-1D23');
      atualizarFeixeUltrassonico(false);
  
      // Restaura HUD
      if (hudAlerta) {
        hudAlerta.hidden = true;
      }
  
      atualizarEstadoPainel(
        'neutro',
        'AGUARDANDO',
        'Aproxime o veículo do leitor RFID.'
      );
  
      atualizarMetrica(hudPlaca, '—', true);
      atualizarMetrica(hudDistancia, '— cm', true);
      atualizarMetrica(hudRfid, '—', true);
      atualizarMetrica(hudEvento, '—', true);
  
      if (hudListaEventos) {
        hudListaEventos.innerHTML =
          '<li class="hud__log-item hud__log-item--vazio">Nenhum evento registrado nesta sessão.</li>';
      }
    }
  
    // ==========================================================================
    // 9. MONITORAMENTO DE CONEXÃO WEBAR / MARCADOR HIRO
    // ==========================================================================
    function configurarStatusConexao() {
      if (app.modo === 'inspecao') {
        if (hudConexao) hudConexao.dataset.estado = 'conectado';
        if (hudConexaoTexto) hudConexaoTexto.textContent = 'Inspeção 3D ativa';
        return;
      }
  
      if (marcador) {
        marcador.addEventListener('markerFound', () => {
          if (hudConexao) hudConexao.dataset.estado = 'conectado';
          if (hudConexaoTexto) hudConexaoTexto.textContent = 'Marcador Hiro detectado';
          if (hudAviso) hudAviso.hidden = true;
        });
  
        marcador.addEventListener('markerLost', () => {
          if (hudConexao) hudConexao.dataset.estado = 'inicializando';
          if (hudConexaoTexto) hudConexaoTexto.textContent = 'Procurando marcador Hiro…';
        });
      }
  
      // Fallback informativo caso a cena A-Frame finalize o carregamento
      cena?.addEventListener('loaded', () => {
        if (app.modo === 'ar' && hudConexao?.dataset.estado === 'inicializando') {
          if (hudConexaoTexto) hudConexaoTexto.textContent = 'Aponte para o marcador Hiro';
        }
      });
    }
  
    // ==========================================================================
    // 10. REGISTRO DE LISTENERS E INICIALIZAÇÃO
    // ==========================================================================
    btnAutorizado?.addEventListener('click', simularAcessoAutorizado);
    btnNegado?.addEventListener('click', simularAcessoNegado);
    btnObstaculo?.addEventListener('click', alternarObstaculo);
    btnReset?.addEventListener('click', resetarSistema);

    // Controle de áudio do buzzer (o estado visual continua funcionando).
    if (btnMute) {
      btnMute.addEventListener('click', () => {
        estado.somMudo = !estado.somMudo;
        btnMute.classList.toggle('muted', estado.somMudo);
        btnMute.setAttribute('aria-pressed', String(estado.somMudo));

        const rotulo = document.getElementById('mute-label');
        if (rotulo) {
          rotulo.textContent = estado.somMudo ? 'Buzzer mudo' : 'Buzzer ativo';
        }

        if (estado.somMudo) {
          pararAlarmeContinuo();
          if (hudBuzzerState) hudBuzzerState.textContent = 'MUDO';
        } else {
          if (hudBuzzerState) hudBuzzerState.textContent = 'STANDBY';
          if (estado.obstaculoAtivo) iniciarAlarmeContinuo();
        }
      });
    }

    // Estado inicial coerente com a cena (LED verde, sem leitura de distância).
    atualizarLedHud('#00e676');
    atualizarBarraDistancia('— cm', true);
    registrarTerminal({ topico: 'ctw/cancela/status', status: 'online' });

    configurarStatusConexao();
  });
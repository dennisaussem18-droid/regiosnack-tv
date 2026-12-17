(() => {
  if (new URLSearchParams(location.search).has('monitor')) return;
  const button = document.getElementById('rs-open-voice');
  const status = document.getElementById('rs-remote-voice-status');
  const workerURL = new URL('tts/mespeak-core.js?v=2.0.7', document.currentScript.src);
  button.hidden = false;
  let context, worker, ready, busy = false, pending = null, lastId = 0, sequence = 0;
  let receipt;
  function show(message) { status.textContent = message; }
  function report(id, state) {
    receipt = { speechAt: id, speechState: state };
    window.dispatchEvent(new Event('rs-speech-status'));
  }
  function limit(promise, ms, message) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error(message)), ms);
    })]).finally(() => clearTimeout(timer));
  }
  function initVoice() {
    if (ready) return ready;
    const candidate = new Worker(workerURL);
    worker = candidate;
    ready = limit(new Promise((resolve, reject) => {
      candidate.onerror = () => reject(Error('Sprachmodul nicht verfügbar'));
      candidate.onmessage = ({ data }) => {
        if (data.rsp === 'ready') {
          candidate.postMessage({ job: 'loadVoice', jobId: 'de', args: ['voices/de.json'] });
        } else if (data.rsp === 'voiceLoaded') {
          if (!data.success) return reject(Error('Deutsche Stimme konnte nicht geladen werden'));
          candidate.postMessage({ job: 'useTransferables', args: true });
          resolve(candidate);
        }
      };
    }), 15000, 'Sprachmodul lädt zu lange').catch(error => {
      candidate.terminate();
      if (worker === candidate) worker = ready = null;
      throw error;
    });
    return ready;
  }
  async function synthesize(text) {
    const active = await initVoice();
    const id = String(++sequence);
    let listener, fail;
    try {
      return await limit(new Promise((resolve, reject) => {
        listener = ({ data }) => {
          if (data.rsp !== 'wav' || data.jobId !== id) return;
          if (data.audiodata instanceof ArrayBuffer && data.audiodata.byteLength > 44) {
            resolve(data.audiodata);
          } else reject(Error('Keine Sprachdatei erzeugt'));
        };
        fail = () => reject(Error('Sprachmodul abgebrochen'));
        active.addEventListener('message', listener);
        active.addEventListener('error', fail);
        // Keep the text a single literal argument, not SSML or command options.
        active.postMessage({ job: 'speak', jobId: id, args: [
          '-w', 'wav.wav', '-a', '105', '-s', '158', '-p', '43', '-b', '1',
          '-v', 'de', '--path=/espeak', '--', text
        ] });
      }), 12000, 'Sprachdatei konnte nicht erzeugt werden');
    } catch (error) {
      active.terminate();
      if (worker === active) worker = ready = null;
      throw error;
    } finally {
      active.removeEventListener('message', listener);
      active.removeEventListener('error', fail);
    }
  }
  const availableAudio = () => context?.state === 'running' ? context : window.rsRunningTrainAudio?.();
  async function run() {
    if (busy || !pending) return;
    if (Date.now() - pending.at > 60000) {
      report(pending.id, 'expired'); pending = null; show('Durchsage abgelaufen'); return;
    }
    const audio = availableAudio();
    if (!audio) {
      show('Durchsage wartet: Ton am TV aktivieren');
      report(pending.id, 'locked');
      return;
    }
    const job = pending;
    pending = null;
    busy = true;
    const lock = Symbol('remote-speech');
    let source, ducked = false;
    try {
      report(job.id, 'preparing'); show('Durchsage wird vorbereitet …');
      const wav = await synthesize(job.text);
      const buffer = await limit(audio.decodeAudioData(wav), 3500, 'Sprachdatei nicht lesbar');
      if (audio.state !== 'running') {
        pending ??= job; report(job.id, 'locked'); show('Durchsage-Ton am TV aktivieren'); return;
      }
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      ducked = true;
      window.rsRadioControl?.duck(lock, true);
      window.rsLiveStream?.duck(lock, true, .22);
      await limit(new Promise((resolve, reject) => {
        source.onended = resolve;
        try { source.start(); } catch (error) { reject(error); return; }
        report(job.id, 'playing'); show('Durchsage läuft');
      }), Math.ceil(buffer.duration * 1000) + 4000, 'Wiedergabe unterbrochen');
      report(job.id, 'played'); show('Durchsage abgespielt');
    } catch (error) {
      console.warn('Eigene Durchsage:', error.message);
      report(job.id, 'error'); show('Durchsage konnte nicht abgespielt werden');
    } finally {
      if (source) {
        source.onended = null;
        try { source.stop(); } catch (_) {}
        source.disconnect();
      }
      if (ducked) {
        window.rsRadioControl?.duck(lock, false);
        window.rsLiveStream?.duck(lock, false);
      }
      busy = false;
      if (pending && availableAudio()) void run();
    }
  }
  button.addEventListener('click', async event => {
    if (!event.isTrusted) return;
    try {
      if (!availableAudio()) {
        const AudioEngine = window.AudioContext || window.webkitAudioContext;
        if (!AudioEngine) throw Error('Kein Audiomodus verfügbar');
        if (!context || context.state === 'closed') context = new AudioEngine();
        // Request playback during the physical Fire TV remote click.
        const resumed = context.resume();
        const silent = context.createBufferSource();
        silent.buffer = context.createBuffer(1, 1, context.sampleRate);
        silent.connect(context.destination);
        silent.onended = () => silent.disconnect();
        silent.start();
        await limit(resumed, 3000, 'Ton wurde vom TV blockiert');
      }
      button.textContent = 'Durchsage-Ton an';
      button.setAttribute('aria-pressed', 'true');
      if (pending) void run();
      else {
        show('Durchsage-Ton bereit');
        void initVoice().catch(() => show('Sprachmodul lädt beim nächsten Versuch erneut'));
      }
    } catch (error) { show(error.message + ' · bitte am TV nochmals OK drücken'); }
  });
  window.rsRemoteSpeech = {
    receive(id, text) {
      if (!Number.isSafeInteger(id) || id === lastId || typeof text !== 'string' || !text.trim()) return;
      lastId = id;
      pending = { id, text: text.trim().slice(0, 250), at: Date.now() };
      void run();
    },
    receipt: () => receipt
  };
})();

/* =========================================================
   sound.js — Web Audio ile sentezlenen arayüz sesleri
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    let ctx = null, master = null, noise = null;
    const lastPlay = {};
    const MIN_GAP = { click: 45, paper: 140, pin: 90, crumple: 200, tap: 90 };
    let enabled = true;

    function ensure() {
        if (ctx) return ctx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 6;
        comp.attack.value = 0.002; comp.release.value = 0.12;
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(comp); comp.connect(ctx.destination);

        const len = ctx.sampleRate * 2;
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return ctx;
    }

    function unlock() {
        const c = ensure();
        if (c && c.state === 'suspended') c.resume().catch(function () {});
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
        window.addEventListener(ev, unlock, { capture: true, passive: true });
    });

    function burst(t, dur, o) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const f = ctx.createBiquadFilter();
        f.type = o.type || 'bandpass';
        f.frequency.setValueAtTime(o.freq, t);
        if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
        f.Q.value = o.q || 1;
        const g = ctx.createGain();
        const atk = o.attack || 0.002;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t, Math.random() * (noise.duration - dur - 0.05));
        src.stop(t + dur + 0.02);
    }

    function tone(t, o) {
        const osc = ctx.createOscillator();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(o.freq, t);
        if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.peak, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + o.dur + 0.02);
    }

    const voices = {
        click: function (t, v) {
            burst(t, 0.018, { type: 'bandpass', freq: 3400, q: 0.9, peak: 0.16 * v, attack: 0.001 });
            tone(t, { freq: 520, freqEnd: 300, dur: 0.045, peak: 0.09 * v, type: 'triangle' });
        },
        paper: function (t, v) {
            burst(t, 0.26, { type: 'bandpass', freq: 1400, freqEnd: 3800, q: 0.6, peak: 0.16 * v, attack: 0.07 });
            for (let i = 0; i < 12; i++) {
                burst(t + Math.random() * 0.28, 0.004 + Math.random() * 0.007, {
                    type: 'highpass', freq: 2200 + Math.random() * 2500, q: 0.7,
                    peak: (0.04 + Math.random() * 0.10) * v, attack: 0.0008
                });
            }
            tone(t + 0.27, { freq: 140, freqEnd: 90, dur: 0.07, peak: 0.06 * v });
        },
        crumple: function (t, v) {
            burst(t, 0.45, { type: 'bandpass', freq: 2200, freqEnd: 900, q: 0.5, peak: 0.10 * v, attack: 0.05 });
            for (let i = 0; i < 26; i++) {
                burst(t + Math.pow(Math.random(), 1.4) * 0.5, 0.006 + Math.random() * 0.012, {
                    type: 'bandpass', freq: 1500 + Math.random() * 4500, q: 1.2,
                    peak: (0.06 + Math.random() * 0.14) * v, attack: 0.001
                });
            }
        },
        pin: function (t, v) {
            burst(t, 0.010, { type: 'highpass', freq: 3500, q: 0.7, peak: 0.30 * v, attack: 0.0008 });
            tone(t + 0.004, { freq: 240, freqEnd: 95, dur: 0.09, peak: 0.28 * v });
            tone(t + 0.006, { freq: 3300, dur: 0.07, peak: 0.03 * v });
        },
        tap: function (t, v) {
            burst(t, 0.05, { type: 'lowpass', freq: 600, q: 0.7, peak: 0.10 * v, attack: 0.003 });
            tone(t, { freq: 130, freqEnd: 80, dur: 0.06, peak: 0.07 * v });
        }
    };

    function play(name, vol) {
        if (!enabled) return;
        if (!voices[name]) return;
        const c = ensure();
        if (!c) return;
        const v = typeof vol === 'number' ? vol : 1;
        const now = performance.now();
        if (now - (lastPlay[name] || 0) < (MIN_GAP[name] || 50)) return;
        lastPlay[name] = now;
        if (c.state === 'suspended') c.resume().catch(function () {});
        try { voices[name](c.currentTime + 0.005, v); } catch (e) { /* ses hatası uygulamayı bozmasın */ }
    }

    DT.Sound = {
        play: play,
        setEnabled: function (v) { enabled = !!v; },
        isEnabled: function () { return enabled; }
    };
})();

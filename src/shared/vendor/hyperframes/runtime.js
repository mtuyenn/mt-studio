/* Hyperframes by HeyGen, Apache-2.0. See LICENSE. Upstream 230e5cd5a64ef9ec250105edf1c3df27ac98b0c8 */
var Hyperframes = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // <stdin>
  var stdin_exports = {};
  __export(stdin_exports, {
    TransportClock: () => TransportClock,
    createWaapiAdapter: () => createWaapiAdapter
  });

  // packages/core/src/audioFx.ts
  var HF_AUDIO_FX_ATTR = "data-fx-chain";
  var HF_AUDIO_FX_DATA_KEY = HF_AUDIO_FX_ATTR.slice("data-".length);
  var freq = (key = "frequency", label = "Frequency", def = 1e3, min = 20, max = 2e4) => ({
    kind: "number",
    key,
    label,
    unit: "Hz",
    min,
    max,
    step: 1,
    default: def,
    scale: "log",
    automatable: true
  });
  var qParam = (def = 0.707, hint = "Bandwidth: higher is narrower.") => ({
    kind: "number",
    key: "q",
    label: "Q",
    unit: "",
    min: 0.1,
    max: 20,
    step: 0.01,
    default: def,
    scale: "log",
    automatable: true,
    hint
  });
  var gainDb = (min = -40, max = 40, def = 0) => ({
    kind: "number",
    key: "gain",
    label: "Gain",
    unit: "dB",
    min,
    max,
    step: 0.1,
    default: def,
    automatable: true
  });
  var poles = {
    kind: "enum",
    key: "poles",
    label: "Slope",
    options: [
      { value: "1", label: "6 dB/oct" },
      { value: "2", label: "12 dB/oct" }
    ],
    default: "2",
    hint: "Two poles is the usual biquad; one pole is gentler."
  };
  var HF_AUDIO_FX = [
    {
      id: "gain",
      label: "Gain",
      group: "dynamics",
      description: "Raise or lower the whole signal. Automate it to duck under something else.",
      // Cuts go deep, boosts stay modest: this is a level stage for making room,
      // and a chain that can add 40 dB clips long before it is useful.
      params: [gainDb(-60, 12, 0)],
      web: "gain-node"
    },
    {
      id: "peaking",
      label: "Peaking EQ",
      group: "filter",
      description: "Boost or cut a band, leaving everything either side alone.",
      params: [freq("frequency", "Frequency", 1e3), gainDb(-40, 40, 0), qParam(1)],
      web: "biquad-peaking"
    },
    {
      id: "lowshelf",
      label: "Low Shelf",
      group: "filter",
      description: "Lift or drop everything below the corner frequency.",
      // No Q: the Web Audio spec leaves it unused for shelving filters, so the
      // control moved nothing — and being automatable, a lane drawn on it would
      // have been silently inert.
      params: [freq("frequency", "Frequency", 200, 20, 2e3), gainDb(-40, 40, 0)],
      web: "biquad-lowshelf"
    },
    {
      id: "highshelf",
      label: "High Shelf",
      group: "filter",
      description: "Lift or drop everything above the corner frequency.",
      params: [freq("frequency", "Frequency", 4e3, 500, 2e4), gainDb(-40, 40, 0)],
      web: "biquad-highshelf"
    },
    {
      id: "highpass",
      label: "High-pass",
      group: "filter",
      description: "Remove low frequencies: the usual fix for rumble on a voice.",
      params: [freq("frequency", "Cutoff", 300, 20, 2e4), qParam(0.707), poles],
      web: "biquad-highpass"
    },
    {
      id: "lowpass",
      label: "Low-pass",
      group: "filter",
      description: "Remove high frequencies, which darkens or muffles a track.",
      params: [freq("frequency", "Cutoff", 8e3, 100, 2e4), qParam(0.707), poles],
      web: "biquad-lowpass"
    },
    {
      id: "compressor",
      label: "Compressor",
      group: "dynamics",
      description: "Pull loud parts down so the quiet ones can come up.",
      params: [
        {
          kind: "number",
          key: "threshold",
          label: "Threshold",
          unit: "dB",
          min: -60,
          max: 0,
          step: 0.5,
          default: -24,
          hint: "Level above which the compressor starts working."
        },
        {
          kind: "number",
          key: "ratio",
          label: "Ratio",
          unit: ":1",
          min: 1,
          max: 20,
          step: 0.1,
          default: 4
        },
        {
          kind: "number",
          key: "attack",
          label: "Attack",
          unit: "ms",
          min: 0.01,
          max: 2e3,
          step: 0.1,
          default: 20,
          scale: "log"
        },
        {
          kind: "number",
          key: "release",
          label: "Release",
          unit: "ms",
          min: 0.01,
          max: 9e3,
          step: 1,
          default: 250,
          scale: "log"
        },
        {
          kind: "number",
          key: "knee",
          label: "Knee",
          unit: "",
          min: 1,
          max: 8,
          step: 0.01,
          default: 2.83,
          hint: "1 is a hard corner; higher eases into it."
        },
        {
          kind: "number",
          key: "makeup",
          label: "Makeup",
          unit: "dB",
          min: 0,
          max: 36,
          step: 0.1,
          default: 0
        },
        {
          kind: "number",
          key: "mix",
          label: "Mix",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 1,
          hint: "Below 1 blends the dry signal back in."
        }
      ],
      web: "worklet-compressor"
    },
    {
      id: "limiter",
      label: "Limiter",
      group: "dynamics",
      description: "Peak limiter that follows the signal's level. It has no lookahead, so a fast peak or an inter-sample peak can pass the ceiling; use the true-peak limiter for a delivery limit.",
      params: [
        {
          kind: "number",
          key: "limit",
          label: "Ceiling",
          unit: "dB",
          min: -24,
          max: 0,
          step: 0.1,
          default: -1
        },
        {
          kind: "number",
          key: "attack",
          label: "Attack",
          unit: "ms",
          min: 0.1,
          max: 80,
          step: 0.1,
          default: 5
        },
        {
          kind: "number",
          key: "release",
          label: "Release",
          unit: "ms",
          min: 1,
          max: 8e3,
          step: 1,
          default: 50,
          scale: "log"
        },
        {
          kind: "number",
          key: "level_out",
          label: "Output",
          unit: "dB",
          min: -24,
          max: 24,
          step: 0.1,
          default: 0
        }
      ],
      web: "worklet-limiter"
    },
    {
      id: "truepeak",
      label: "True-peak limiter",
      group: "dynamics",
      description: "Lookahead limiter that holds a 4x estimate of the inter-sample peak at a dBTP ceiling; full-band noise can land up to about 1.7 dB above it. Adds lookahead plus about 0.3 ms of latency.",
      params: [
        {
          kind: "number",
          key: "ceiling",
          label: "Ceiling",
          unit: "dBTP",
          min: -24,
          max: 0,
          step: 0.1,
          default: -1,
          hint: "Target true peak, measured on a 4x oversampled signal. Dense full-band sound can end up to about 1.7 dB above it."
        },
        {
          kind: "number",
          key: "lookahead",
          label: "Lookahead",
          unit: "ms",
          min: 0.5,
          max: 10,
          step: 0.1,
          default: 3,
          hint: "How far ahead the gain starts falling. Longer is smoother and adds the same latency."
        },
        {
          kind: "number",
          key: "release",
          label: "Release",
          unit: "ms",
          min: 10,
          max: 2e3,
          step: 1,
          default: 80,
          scale: "log"
        }
      ],
      web: "worklet-truepeak"
    },
    {
      id: "gate",
      label: "Noise Gate",
      group: "dynamics",
      description: "Silence the track when it drops below the threshold.",
      params: [
        {
          kind: "number",
          key: "threshold",
          label: "Threshold",
          unit: "dB",
          min: -80,
          max: 0,
          step: 0.5,
          default: -35
        },
        {
          kind: "number",
          key: "range",
          label: "Range",
          unit: "dB",
          min: -80,
          max: 0,
          step: 0.5,
          default: -24,
          hint: "How far down the gate pulls when closed."
        },
        {
          kind: "number",
          key: "ratio",
          label: "Ratio",
          unit: ":1",
          min: 1,
          max: 20,
          step: 0.1,
          default: 10
        },
        {
          kind: "number",
          key: "attack",
          label: "Attack",
          unit: "ms",
          min: 0.01,
          max: 9e3,
          step: 0.1,
          default: 1,
          scale: "log"
        },
        {
          kind: "number",
          key: "release",
          label: "Release",
          unit: "ms",
          min: 0.01,
          max: 9e3,
          step: 1,
          default: 100,
          scale: "log"
        },
        {
          kind: "number",
          key: "knee",
          label: "Knee",
          unit: "",
          min: 1,
          max: 8,
          step: 0.01,
          default: 2.83
        }
      ],
      web: "worklet-gate"
    },
    {
      id: "saturate",
      label: "Saturation",
      group: "nonlinear",
      description: "Soft-clip the waveform for warmth or outright distortion.",
      params: [
        {
          kind: "enum",
          key: "type",
          label: "Curve",
          options: [
            { value: "tanh", label: "Tanh" },
            { value: "atan", label: "Arctan" },
            { value: "cubic", label: "Cubic" },
            { value: "exp", label: "Exponential" },
            { value: "alg", label: "Algebraic" },
            { value: "quintic", label: "Quintic" },
            { value: "sin", label: "Sine" },
            { value: "erf", label: "Error function" },
            { value: "hard", label: "Hard clip" }
          ],
          default: "tanh"
        },
        {
          kind: "number",
          key: "threshold",
          label: "Threshold",
          unit: "dB",
          min: -40,
          max: 0,
          step: 0.1,
          default: -6
        },
        {
          kind: "number",
          key: "output",
          automatable: true,
          label: "Output",
          unit: "dB",
          min: -24,
          max: 24,
          step: 0.1,
          default: 0
        },
        {
          kind: "number",
          key: "oversample",
          label: "Oversample",
          unit: "x",
          min: 1,
          max: 8,
          step: 1,
          default: 4,
          hint: "Higher costs more but keeps aliasing down."
        }
      ],
      web: "waveshaper"
    },
    {
      id: "bitcrush",
      label: "Bitcrush",
      group: "nonlinear",
      description: "Drop bit depth and sample rate for a lo-fi, digital sound.",
      params: [
        {
          kind: "number",
          key: "bits",
          label: "Bit depth",
          unit: "bit",
          min: 1,
          max: 32,
          step: 0.1,
          default: 8
        },
        {
          kind: "number",
          key: "samples",
          label: "Sample hold",
          unit: "x",
          min: 1,
          max: 250,
          step: 1,
          default: 1,
          hint: "Repeats each sample N times, a crude downsample."
        },
        {
          kind: "number",
          key: "mix",
          label: "Mix",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 1
        }
      ],
      web: "worklet-bitcrush"
    },
    {
      id: "pitchshift",
      label: "Pitch shift",
      group: "time",
      // The granular algorithm reads from a 100 ms grain, so its output runs a
      // constant ~50 ms behind its input and nothing in the graph subtracts that
      // — there is no latency/pre-roll concept here yet. It is inaudible on its
      // own and audible against picture or against an unshifted track, so it is
      // stated rather than hidden. `semitones: 0` bypasses the node entirely.
      description: "Shifts pitch up or down without changing playback speed. Adds ~50 ms of latency.",
      params: [
        {
          kind: "number",
          key: "semitones",
          label: "Semitones",
          unit: "st",
          min: -12,
          max: 12,
          step: 1,
          default: 0
        },
        {
          kind: "number",
          key: "mix",
          label: "Mix",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 1
        }
      ],
      web: "worklet-pitchshift"
    },
    {
      id: "delay",
      label: "Delay",
      group: "time",
      description: "Repeating echoes behind the dry signal.",
      params: [
        {
          kind: "number",
          key: "time",
          automatable: true,
          label: "Time",
          unit: "ms",
          min: 1,
          max: 5e3,
          step: 1,
          default: 250,
          scale: "log"
        },
        // aecho rejects a decay of exactly 0 ("out of allowed range: (0, 1]"),
        // so the floor is a hair above silence rather than at it.
        {
          kind: "number",
          key: "feedback",
          automatable: true,
          label: "Feedback",
          unit: "",
          min: 0.01,
          max: 0.95,
          step: 0.01,
          default: 0.35
        },
        {
          kind: "number",
          key: "mix",
          automatable: true,
          label: "Mix",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.4
        }
      ],
      web: "delay-feedback"
    },
    {
      id: "chorus",
      label: "Chorus",
      group: "time",
      description: "Detuned copies of the signal for width and thickness.",
      params: [
        {
          kind: "number",
          key: "delay",
          automatable: true,
          label: "Delay",
          unit: "ms",
          min: 1,
          max: 100,
          step: 0.1,
          default: 7
        },
        {
          kind: "number",
          key: "depth",
          automatable: true,
          label: "Depth",
          unit: "ms",
          min: 0,
          max: 10,
          step: 0.01,
          default: 2
        },
        {
          kind: "number",
          key: "speed",
          automatable: true,
          label: "Rate",
          unit: "Hz",
          min: 0.01,
          max: 10,
          step: 0.01,
          default: 1
        },
        {
          kind: "number",
          key: "mix",
          automatable: true,
          label: "Mix",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.5
        }
      ],
      web: "chorus-lfo"
    },
    {
      id: "phaser",
      label: "Phaser",
      group: "time",
      description: "Sweeping notches moving through the spectrum.",
      params: [
        {
          kind: "number",
          key: "in_gain",
          automatable: true,
          label: "Input",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.4
        },
        {
          kind: "number",
          key: "out_gain",
          automatable: true,
          label: "Output",
          unit: "",
          min: 0,
          max: 2,
          step: 0.01,
          default: 0.74
        },
        // aphaser advertises a delay range starting at 0 but rejects it at
        // runtime with "delay is too small"; 0.1 ms is the real floor.
        {
          kind: "number",
          key: "delay",
          label: "Delay",
          unit: "ms",
          min: 0.1,
          max: 5,
          step: 0.1,
          default: 3
        },
        {
          kind: "number",
          key: "decay",
          label: "Decay",
          unit: "",
          min: 0,
          max: 0.99,
          step: 0.01,
          default: 0.4
        },
        {
          kind: "number",
          key: "speed",
          automatable: true,
          label: "Rate",
          unit: "Hz",
          min: 0.1,
          max: 2,
          step: 0.01,
          default: 0.5
        },
        {
          kind: "enum",
          key: "type",
          label: "Waveform",
          options: [
            { value: "0", label: "Triangular" },
            { value: "1", label: "Sinusoidal" }
          ],
          default: "0"
        }
      ],
      web: "allpass-phaser"
    },
    {
      id: "reverb",
      label: "Reverb",
      group: "time",
      description: "Room tail. Both ends convolve the same generated impulse, so preview matches render.",
      params: [
        {
          kind: "number",
          key: "size",
          label: "Room size",
          unit: "",
          min: 0.05,
          max: 1,
          step: 0.01,
          default: 0.7
        },
        {
          kind: "number",
          key: "damping",
          label: "Damping",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.5,
          hint: "Higher rolls the top off the tail faster."
        },
        {
          kind: "number",
          key: "wet",
          automatable: true,
          label: "Wet",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.35
        },
        {
          kind: "number",
          key: "dry",
          automatable: true,
          label: "Dry",
          unit: "",
          min: 0,
          max: 1,
          step: 0.01,
          default: 0.7
        }
      ],
      web: "convolver"
    }
  ];
  var BY_ID = new Map(HF_AUDIO_FX.map((d) => [d.id, d]));
  var HF_AUDIO_FX_IDS = HF_AUDIO_FX.map((d) => d.id);

  // packages/core/src/audioGain.ts
  var MAX_AUDIO_GAIN_DB = 12;
  function audioDbToGain(db) {
    return 10 ** (db / 20);
  }
  var MAX_AUDIO_GAIN = audioDbToGain(MAX_AUDIO_GAIN_DB);

  // packages/parsers/src/compositionContract.ts
  var COMPOSITION_ATTRIBUTES = Object.freeze({
    start: "data-start",
    duration: "data-duration",
    trackIndex: "data-track-index",
    derivedEnd: "data-end",
    legacyTrack: "data-layer"
  });
  var CANONICAL_AUTHORED_TIMING_ATTRIBUTES = Object.freeze([
    COMPOSITION_ATTRIBUTES.start,
    COMPOSITION_ATTRIBUTES.duration,
    COMPOSITION_ATTRIBUTES.trackIndex
  ]);
  var DERIVED_TIMING_ATTRIBUTES = Object.freeze([
    COMPOSITION_ATTRIBUTES.derivedEnd
  ]);
  var LEGACY_TIMING_ATTRIBUTES = Object.freeze([
    COMPOSITION_ATTRIBUTES.derivedEnd,
    COMPOSITION_ATTRIBUTES.legacyTrack
  ]);

  // packages/core/src/audioAutomation.ts
  var HF_AUDIO_AUTOMATION_ATTR = "data-automation";
  var HF_AUDIO_AUTOMATION_DATA_KEY = HF_AUDIO_AUTOMATION_ATTR.slice("data-".length);
  function numberOrNull(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
    if (typeof raw === "string" && raw.trim() !== "") {
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }
  function clampVia(rawX, rawY) {
    const x = numberOrNull(rawX);
    const y = numberOrNull(rawY);
    if (x === null || y === null) return null;
    const inside = (n) => Math.min(0.999, Math.max(1e-3, n));
    const cx = inside(x);
    const cy = inside(y);
    if (Math.abs(cx - cy) < 1e-6) return null;
    return { x: cx, y: cy };
  }
  function applyCurve(x, curve) {
    if (!curve) return x;
    return Math.pow(x, Math.pow(2, 2 * curve));
  }
  function viaConic(viaX, viaY) {
    const dx = viaX - 0.5;
    const dy = viaY - 0.5;
    const edge = 0.999;
    const MAX_WEIGHT = 1e6;
    const needX = dx > 0 ? dx / (edge - viaX) : dx < 0 ? -dx / (viaX - (1 - edge)) : 0;
    const needY = dy > 0 ? dy / (edge - viaY) : dy < 0 ? -dy / (viaY - (1 - edge)) : 0;
    const w = Math.min(MAX_WEIGHT, Math.max(1, needX, needY));
    return { cx: viaX + dx / w, cy: viaY + dy / w, w };
  }
  function shapeVia(x, viaX, viaY) {
    const { cx, cy, w } = viaConic(viaX, viaY);
    const spread = 2 - 2 * w;
    const a = x * spread - 1 + 2 * w * cx;
    const b = -x * spread - 2 * w * cx;
    const t = conicParam(a, b, x);
    const rest = 1 - t;
    const denominator = rest * rest + 2 * w * t * rest + t * t;
    if (!(denominator > 0)) return x;
    return (2 * w * cy * t * rest + t * t) / denominator;
  }
  function conicParam(a, b, c) {
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? c : -c / b;
    const root = Math.sqrt(Math.max(0, b * b - 4 * a * c));
    const first = (-b + root) / (2 * a);
    const second = (-b - root) / (2 * a);
    const onArc = (t) => t >= -1e-9 && t <= 1 + 1e-9;
    if (onArc(first)) return Math.min(1, Math.max(0, first));
    if (onArc(second)) return Math.min(1, Math.max(0, second));
    return c;
  }
  function shapeProgress(x, point) {
    const via = clampVia(point.viaX, point.viaY);
    if (via) return shapeVia(Math.min(1, Math.max(0, x)), via.x, via.y);
    return applyCurve(x, point.curve);
  }
  function lerpValue(a, b, x, scale) {
    if (scale === "log" && a > 0 && b > 0) {
      return Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * x);
    }
    return a + (b - a) * x;
  }
  function sampleAutomationLane(lane, t, scale = "linear") {
    const pts = lane.points;
    if (pts.length === 0) return 0;
    const first = pts[0];
    if (t <= first.t) return first.v;
    const last = pts[pts.length - 1];
    if (t >= last.t) return last.v;
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
      const mid = lo + hi >> 1;
      if (pts[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[hi];
    const span = b.t - a.t;
    if (span <= 0) return b.v;
    return lerpValue(a.v, b.v, shapeProgress((t - a.t) / span, a), scale);
  }

  // packages/core/src/speedRamp.ts
  var CELLS_PER_SEGMENT = 48;
  var tables = /* @__PURE__ */ new WeakMap();
  function buildTable(lane) {
    const pts = lane.points;
    const firstRate = pts[0].v;
    const lastRate = pts[pts.length - 1].v;
    const ts = [0];
    const ss = [0];
    const push = (t) => {
      const prevT = ts[ts.length - 1];
      if (t <= prevT) return;
      const prevRate = sampleAutomationLane(lane, prevT, "log");
      ts.push(t);
      ss.push(
        ss[ss.length - 1] + (prevRate + sampleAutomationLane(lane, t, "log")) / 2 * (t - prevT)
      );
    };
    const first = Math.max(0, pts[0].t);
    push(first);
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1].t;
      const b = pts[i].t;
      if (b <= 0) continue;
      for (let k = 1; k <= CELLS_PER_SEGMENT; k += 1)
        push(Math.max(a, 0) + (b - a) * k / CELLS_PER_SEGMENT);
    }
    return { ts: Float64Array.from(ts), ss: Float64Array.from(ss), firstRate, lastRate };
  }
  function tableFor(lane) {
    let table = tables.get(lane);
    if (!table) {
      table = buildTable(lane);
      tables.set(lane, table);
    }
    return table;
  }
  function usable(spec) {
    return typeof spec !== "number" && spec.points.length > 0;
  }
  function interpolate(xs, ys, x) {
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = lo + hi >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }
    return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
  }
  function timeAtSourceTime(spec, source) {
    if (typeof spec === "number") return source / spec;
    if (!usable(spec)) return source;
    const { ts, ss, firstRate, lastRate } = tableFor(spec);
    const last = ts.length - 1;
    if (source <= 0) return source / firstRate;
    if (source >= ss[last]) return ts[last] + (source - ss[last]) / lastRate;
    return interpolate(ss, ts, source);
  }
  var SPEED_PRESETS = [
    {
      id: "montage",
      label: "Montage",
      points: [
        [0, 0.9],
        [0.15, 0.3],
        [0.5, 2.5],
        [0.85, 0.3],
        [1, 0.9]
      ]
    },
    {
      id: "hero",
      label: "Hero",
      points: [
        [0, 1],
        [0.25, 1.6],
        [0.5, 0.25],
        [0.75, 1.6],
        [1, 1]
      ]
    },
    {
      id: "bullet",
      label: "Bullet",
      points: [
        [0, 3],
        [0.4, 3],
        [0.5, 0.15],
        [0.6, 3],
        [1, 3]
      ]
    },
    {
      id: "jump-cut",
      label: "Jump cut",
      points: [
        [0, 0.5],
        [0.24, 0.5],
        [0.26, 3],
        [0.5, 3],
        [0.52, 0.5],
        [0.74, 0.5],
        [0.76, 3],
        [1, 3]
      ]
    },
    {
      id: "flash-in",
      label: "Flash in",
      points: [
        [0, 0.3],
        [0.6, 0.6],
        [1, 5]
      ]
    },
    {
      id: "flash-out",
      label: "Flash out",
      points: [
        [0, 5],
        [0.4, 0.6],
        [1, 0.3]
      ]
    },
    {
      id: "ramp-in",
      label: "Ramp in",
      points: [
        [0, 0.5],
        [1, 1]
      ]
    },
    {
      id: "ramp-out",
      label: "Ramp out",
      points: [
        [0, 1],
        [1, 0.5]
      ]
    },
    {
      id: "slowmo-middle",
      label: "Slow-mo middle",
      points: [
        [0, 1],
        [1 / 3, 0.35],
        [2 / 3, 0.35],
        [1, 1]
      ]
    }
  ];

  // packages/core/src/runtime/protocol.ts
  function playRangeHoldTime(start, end, fps) {
    return Math.max(start, (Math.ceil(end * fps - 1e-6) - 1) / fps);
  }

  // packages/core/src/runtime/clock.ts
  var STALL_THRESHOLD_MS = 500;
  var STALL_ADJUSTED_LAG_MS = 33;
  var HAVE_FUTURE_DATA = 3;
  var AUDIO_START_WAIT_MS = 1500;
  var MEDIA_SYNC_STEER_TOLERANCE_SECONDS = 0.04;
  var MAX_MEDIA_STEP_SECONDS = 0.25;
  var MEDIA_STEPS_KEPT = 8;
  var furthestAhead = (reading) => reading ? Math.max(0, ...reading.steps) : 0;
  function noteStep(reading, time) {
    const step = time - reading.time;
    if (step > 0 && step <= MAX_MEDIA_STEP_SECONDS)
      reading.steps = [...reading.steps.slice(1 - MEDIA_STEPS_KEPT), step];
    reading.time = time;
  }
  var TransportClock = class {
    _baseTime = 0;
    _playStartMs = null;
    _rate = 1;
    _duration = Infinity;
    _playStart = 0;
    _playEnd = Infinity;
    _playHold = Infinity;
    _nowMs;
    _audioSource = null;
    /** Wall-clock time of the last `now()` read while playing; null while paused. */
    _lastReadMs = null;
    _lastNow = 0;
    _audioStart = null;
    _reading = null;
    _ahead = null;
    constructor(opts) {
      this._baseTime = opts?.initialTime ?? 0;
      this._rate = opts?.rate ?? 1;
      this._duration = opts?.duration ?? Infinity;
      this._nowMs = opts?.nowMs ?? (() => performance.now());
    }
    now() {
      this._ahead = null;
      if (this._playStartMs === null) return this._baseTime;
      if (this._audioSource) {
        let audioTime = null;
        if ("currentTimeSeconds" in this._audioSource) {
          audioTime = this._audioSource.currentTimeSeconds;
        } else {
          audioTime = this._elementTimeNeverBehind(this._audioSource);
        }
        if (audioTime !== null) {
          const t2 = Math.min(audioTime, this.getEnd());
          this._baseTime = Math.max(0, t2);
          this._playStartMs = this._nowMs();
          this._lastReadMs = null;
          this._lastNow = this._baseTime;
          return this._baseTime;
        }
      }
      this._applyStallCorrection();
      const elapsed = (this._nowMs() - this._playStartMs) / 1e3;
      const t = this._baseTime + elapsed * this._rate;
      this._lastNow = Math.max(0, Math.min(t, this.getEnd()));
      return this._lastNow;
    }
    _elementTimeNeverBehind(source) {
      const { el, compositionStart, mediaStart, rate } = source;
      if (el.paused || !Number.isFinite(el.currentTime)) return null;
      const spec = rate ?? 1;
      const time = timeAtSourceTime(spec, el.currentTime - mediaStart) + compositionStart;
      const held = this._heldUntilAudioOutputStarts(el.seeking, time);
      if (held !== void 0) {
        this._reading = null;
        return held;
      }
      const between = this._betweenUpdates(el, time);
      if (between !== null) return between;
      const wrapped = el.loop && this._lastNow - time > timeAtSourceTime(spec, el.duration) / 2;
      return !wrapped && el.readyState < HAVE_FUTURE_DATA ? this._lastNow : null;
    }
    // Chromium moves currentTime in 10-50 ms steps, so reading it as is holds a frame, then jumps. Run on at the play
    // rate, kept within [element time, element time + its largest recent step], never back; null when time is behind
    // the playhead by more than that step (a late clip, not a step).
    _betweenUpdates(el, time) {
      const nowMs = this._nowMs();
      const last = this._reading?.el === el ? this._reading : null;
      if (time < this._lastNow - furthestAhead(last)) return null;
      if (!last) {
        this._reading = { el, time, steps: [], from: time, fromMs: nowMs };
        return this._runAhead(el, time, Math.max(time, this._lastNow));
      }
      noteStep(last, time);
      const run = last.from + (nowMs - last.fromMs) / 1e3 * this._rate;
      const held = Math.min(Math.max(run, time), time + furthestAhead(last));
      if (held !== run) Object.assign(last, { from: held, fromMs: nowMs });
      return this._runAhead(el, time, Math.max(held, this._lastNow));
    }
    _runAhead(el, time, now) {
      this._ahead = { el, seconds: now - time };
      return now;
    }
    aheadOf(el) {
      return this._ahead?.el === el ? this._ahead.seconds : 0;
    }
    _heldUntilAudioOutputStarts(seeking, time) {
      const pending = this._pendingAudioStart();
      if (seeking) return pending ? this._lastNow : null;
      if (!pending) return void 0;
      pending.from ??= time;
      const startsHere = Math.abs(pending.from - pending.at) <= MEDIA_SYNC_STEER_TOLERANCE_SECONDS;
      if (startsHere && time === pending.from) return time;
      this._audioStart = null;
      return void 0;
    }
    _pendingAudioStart() {
      const pending = this._audioStart;
      if (pending && this._nowMs() - pending.sinceMs > AUDIO_START_WAIT_MS) this._audioStart = null;
      return this._audioStart;
    }
    /** Folds a >500ms gap since the last read into `_playStartMs` so it's never reported as played time. */
    _applyStallCorrection() {
      if (this._playStartMs === null) return;
      const nowMs = this._nowMs();
      if (this._lastReadMs !== null) {
        const gapMs = nowMs - this._lastReadMs;
        if (gapMs > STALL_THRESHOLD_MS) {
          this._playStartMs += gapMs - STALL_ADJUSTED_LAG_MS;
        }
      }
      this._lastReadMs = nowMs;
    }
    play() {
      if (this._playStartMs !== null) return false;
      if (this._baseTime >= this.getEnd()) return false;
      this._playStartMs = this._nowMs();
      this._audioStart = { sinceMs: this._playStartMs, at: this._baseTime, from: null };
      this._lastNow = this._baseTime;
      this._reading = null;
      this._lastReadMs = null;
      return true;
    }
    pause() {
      if (this._playStartMs === null) return false;
      this._baseTime = this.now();
      this._playStartMs = null;
      this._reading = null;
      return true;
    }
    seek(timeSeconds) {
      const clamped = Number.isFinite(this._duration) ? Math.max(0, Math.min(timeSeconds, this._duration)) : Math.max(0, timeSeconds);
      this._baseTime = clamped;
      this._lastNow = clamped;
      this._reading = null;
      if (this._playStartMs !== null) {
        this._playStartMs = this._nowMs();
        this._audioStart = { sinceMs: this._playStartMs, at: clamped, from: null };
        this._lastReadMs = null;
      }
    }
    isPlaying() {
      return this._playStartMs !== null;
    }
    setRate(rate) {
      const safe = Number.isFinite(rate) && rate > 0 ? Math.max(0.1, Math.min(5, rate)) : 1;
      this._reading = null;
      if (this._playStartMs !== null) {
        this._baseTime = this.now();
        this._playStartMs = this._nowMs();
        this._lastReadMs = null;
      }
      this._rate = safe;
    }
    getRate() {
      return this._rate;
    }
    setDuration(duration) {
      this._duration = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
      if (this._baseTime > this._duration) {
        this._baseTime = this._duration;
      }
    }
    getDuration() {
      return this._duration;
    }
    setPlayRange(start, end, fps) {
      this._playStart = Number.isFinite(start) && start > 0 ? start : 0;
      this._playEnd = end !== null && Number.isFinite(end) && end > this._playStart ? end : Infinity;
      this._playHold = playRangeHoldTime(this._playStart, this._playEnd, fps);
    }
    getPlayStart() {
      return this._playStart;
    }
    getEnd() {
      return Math.min(this._duration, this._playEnd);
    }
    /** Where a stop parks: the film's end, or a range's last frame, since the moment is [start, end). */
    getStopTime() {
      return this._playEnd < this._duration ? this._playHold : this.getEnd();
    }
    attachAudioSource(source) {
      this._audioSource = source;
    }
    detachAudioSource() {
      if (this._audioSource && this._playStartMs !== null) {
        this._baseTime = this.now();
        this._playStartMs = this._nowMs();
        this._lastReadMs = null;
      }
      this._audioSource = null;
      this._reading = null;
    }
    /** The element the playhead currently follows, if the source is one. */
    // fallow-ignore-next-line unused-class-member
    audioElement() {
      return this._audioSource && "el" in this._audioSource ? this._audioSource.el : null;
    }
    hasAudioSource() {
      return this._audioSource !== null;
    }
    getSource() {
      if (this._audioSource && this._playStartMs !== null) {
        if ("currentTimeSeconds" in this._audioSource) return "audio";
        const { el } = this._audioSource;
        if (!el.paused && Number.isFinite(el.currentTime)) return "audio";
      }
      return "monotonic";
    }
    followedClock() {
      if (this.getSource() === "monotonic") return "monotonic";
      return this._audioSource && "webAudio" in this._audioSource && this._audioSource.webAudio ? "webaudio" : "audio";
    }
    snapshot() {
      return {
        time: this.now(),
        playing: this.isPlaying(),
        rate: this._rate,
        duration: this._duration,
        source: this.getSource()
      };
    }
    reachedEnd() {
      const time = this.now();
      return time >= this.getEnd() || this._playStartMs === null && time >= this.getStopTime();
    }
  };

  // packages/core/src/runtime/globals.ts
  function getDebugSurface() {
    return globalThis;
  }

  // packages/core/src/runtime/diagnostics.ts
  function swallow(label, error) {
    if (typeof window === "undefined") return;
    const w = getDebugSurface();
    const handler = w.__hf?.onSwallowed;
    if (handler) {
      try {
        handler({ label, error });
      } catch (handlerError) {
        void handlerError;
      }
    }
    if (w.__hfDebug || w.__HYPERFRAMES_DEBUG) {
      console.debug(`[hyperframes] ${label} swallowed:`, error);
    }
  }

  // packages/core/src/runtime/adapters/_holdAnimationAt.ts
  function holdAnimationAt(animation, timeMs, currentTimeSite, pauseSite) {
    let pauseFailed = false;
    try {
      animation.pause();
    } catch (err) {
      pauseFailed = true;
      swallow(pauseSite, err);
    }
    try {
      animation.currentTime = timeMs;
    } catch (err) {
      swallow(currentTimeSite, err);
    }
    if (pauseFailed) {
      try {
        animation.pause();
      } catch (err) {
        swallow(pauseSite, err);
      }
    }
  }

  // packages/core/src/runtime/adapters/waapi.ts
  var isBrowserCreatedCss = (animation) => typeof CSSAnimation !== "undefined" && animation instanceof CSSAnimation || typeof CSSTransition !== "undefined" && animation instanceof CSSTransition;
  function createWaapiAdapter() {
    let didDiscover = false;
    let lastSeekTimeMs = 0;
    let animateHookInstalled = false;
    let hookedPrototype;
    let originalAnimate;
    let installedAnimate;
    const animations = /* @__PURE__ */ new Set();
    let baselines = /* @__PURE__ */ new WeakMap();
    const snapshotAnimations = (read = () => document.getAnimations()) => {
      if (!document.getAnimations) return [];
      try {
        return read();
      } catch {
        return [];
      }
    };
    const readAnimationTimeMs = (animation) => {
      const raw = Number(animation.currentTime);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    };
    const normalizeInitialAnimationTimeMs = (animationTimeMs, compositionTimeMs) => {
      if (compositionTimeMs <= 0) {
        return animationTimeMs;
      }
      if (animationTimeMs >= compositionTimeMs) {
        return Math.max(0, animationTimeMs - compositionTimeMs);
      }
      return animationTimeMs;
    };
    const shouldAnchorAtCompositionOrigin = (animation, compositionTimeMs) => !didDiscover && compositionTimeMs === 0 && (animation.playState === "running" || animation.playState === "finished") && animation.playbackRate === 1 && !!document.timeline && animation.timeline === document.timeline && !isBrowserCreatedCss(animation);
    const ensureBaseline = (animation, compositionTimeMs) => {
      const existing = baselines.get(animation);
      if (existing) {
        return existing;
      }
      const baseline = {
        compositionTimeMs,
        animationTimeMs: shouldAnchorAtCompositionOrigin(animation, compositionTimeMs) ? 0 : didDiscover ? normalizeInitialAnimationTimeMs(readAnimationTimeMs(animation), compositionTimeMs) : readAnimationTimeMs(animation)
      };
      baselines.set(animation, baseline);
      return baseline;
    };
    const trackAnimation = (animation, compositionTimeMs) => {
      if (!animations.has(animation)) {
        animations.add(animation);
        const stopTracking = () => {
          animations.delete(animation);
        };
        try {
          animation.addEventListener("finish", stopTracking, { once: true });
          animation.addEventListener("cancel", stopTracking, { once: true });
        } catch (err) {
          swallow("runtime.adapters.waapi.site4", err);
        }
      }
      ensureBaseline(animation, compositionTimeMs);
    };
    const trackAnimations = (items, compositionTimeMs) => {
      for (const animation of items) {
        trackAnimation(animation, compositionTimeMs);
      }
    };
    const installAnimateHook = () => {
      if (animateHookInstalled) return;
      if (typeof Element === "undefined") return;
      const proto = Element.prototype;
      if (typeof proto.animate !== "function" || proto.__hfOriginalAnimate) return;
      const original = proto.animate;
      try {
        Object.defineProperty(proto, "__hfOriginalAnimate", {
          value: original,
          configurable: true
        });
        const wrappedAnimate = function(...args) {
          const animation = original.apply(this, args);
          trackAnimation(animation, lastSeekTimeMs);
          return animation;
        };
        proto.animate = wrappedAnimate;
        hookedPrototype = proto;
        originalAnimate = original;
        installedAnimate = wrappedAnimate;
        animateHookInstalled = true;
      } catch {
      }
    };
    const inferAnimationEndSeconds = (animation) => {
      let timing = null;
      try {
        timing = animation.effect?.getComputedTiming?.() ?? null;
      } catch (err) {
        swallow("runtime.adapters.waapi.site4", err);
      }
      if (!timing) return {};
      const endTimeMs = Number(timing.endTime);
      if (!Number.isFinite(endTimeMs)) return { unbounded: true };
      const compositionStartSeconds = (baselines.get(animation)?.compositionTimeMs ?? 0) / 1e3;
      return { endSeconds: compositionStartSeconds + endTimeMs / 1e3 };
    };
    return {
      name: "waapi",
      discover: () => {
        installAnimateHook();
        trackAnimations(snapshotAnimations(), lastSeekTimeMs);
        didDiscover = true;
      },
      seek: (ctx) => {
        const timeMs = Math.max(0, (Number(ctx.time) || 0) * 1e3);
        lastSeekTimeMs = timeMs;
        if (!didDiscover || animations.size > 0) {
          trackAnimations(snapshotAnimations(ctx.pageAnimations), didDiscover ? timeMs : 0);
        }
        for (const animation of animations) {
          if (animation.playState === "idle" && isBrowserCreatedCss(animation)) {
            animations.delete(animation);
            continue;
          }
          const baseline = didDiscover ? ensureBaseline(animation, timeMs) : ensureBaseline(animation, 0);
          const localTimeMs = baseline.animationTimeMs + Math.max(0, timeMs - baseline.compositionTimeMs);
          holdAnimationAt(
            animation,
            localTimeMs,
            "runtime.adapters.waapi.site1",
            "runtime.adapters.waapi.site2"
          );
        }
      },
      pause: (ctx) => {
        if (!didDiscover) {
          trackAnimations(snapshotAnimations(ctx?.pageAnimations), lastSeekTimeMs);
        }
        for (const animation of animations) {
          try {
            animation.pause();
          } catch (err) {
            swallow("runtime.adapters.waapi.site3", err);
          }
        }
      },
      revert: () => {
        animations.clear();
        baselines = /* @__PURE__ */ new WeakMap();
        didDiscover = false;
        lastSeekTimeMs = 0;
        if (hookedPrototype && originalAnimate && installedAnimate && hookedPrototype.animate === installedAnimate) {
          try {
            hookedPrototype.animate = originalAnimate;
            if (hookedPrototype.__hfOriginalAnimate === originalAnimate) {
              delete hookedPrototype.__hfOriginalAnimate;
            }
          } catch (err) {
            swallow("runtime.adapters.waapi.site5", err);
          }
        }
        hookedPrototype = void 0;
        originalAnimate = void 0;
        installedAnimate = void 0;
        animateHookInstalled = false;
      },
      getInferredDurationSeconds: () => {
        let maxEndSeconds = 0;
        for (const animation of snapshotAnimations()) {
          const result = inferAnimationEndSeconds(animation);
          if (result.endSeconds != null) maxEndSeconds = Math.max(maxEndSeconds, result.endSeconds);
        }
        return maxEndSeconds > 0 ? maxEndSeconds : null;
      }
    };
  }
  return __toCommonJS(stdin_exports);
})();

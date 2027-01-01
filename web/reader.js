// Reads a private note into a rule line, on this device only.
// Expects:  ./vendor/transformers.min.js  (plus its .wasm/.mjs files beside it)
//           ./model/config.json, tokenizer files, and ./model/onnx/*_quantized.onnx
// Nothing here ever invents a reading. If the model is missing, load() throws and says so.

const PREFIX = "Read the scheduling note into a rule: ";
const base = new URL("./", import.meta.url);
const ABSENT = "The reading model is not installed here, so nothing was read. Set the rule by hand below.";

// A field counts as read only if the model gave its least certain token at least this probability.
// Chosen on practice notes (data/dev2.jsonl), never on the blind ones. See docs/DECISIONS.md.
export const SURE = 0.999;
let pipe = null, lib = null, loading = null;
let now = { state: "idle", message: "The reading model is not loaded yet." };
const set = (state, message) => { now = { state, message }; };

// {state: "idle" | "loading" | "ready" | "absent" | "error", message}
export const status = () => ({ ...now });

async function installed() {
  try {
    const res = await fetch(new URL("model/config.json", base));
    return res.ok && typeof (await res.json()) === "object"; // a host may answer 200 with an HTML page
  } catch { return false; }
}

async function start(onProgress) {
  set("loading", "Loading the reading model on this device.");
  if (!await installed()) { set("absent", ABSENT); throw new Error(ABSENT); }
  try {
    lib = await import(new URL("vendor/transformers.min.js", base).href);
    const { pipeline, env } = lib;
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = base.pathname; // the model id below is the folder name, so files load from ./model/
    if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.wasmPaths = new URL("vendor/", base).href;
    pipe = await pipeline("text2text-generation", "model", { dtype: "q8", progress_callback: p => onProgress?.(p) });
    set("ready", "The reading model is ready on this device.");
  } catch (err) {
    console.error(err);
    const message = "The reading model could not start, so nothing was read. Set the rule by hand below.";
    set("error", message);
    throw new Error(message);
  }
}

export async function load(onProgress) {
  if (pipe) return;
  loading ??= start(onProgress).finally(() => { loading = null; });
  return loading;
}

const LINE = /^from (\d|\?) to (\d|\?) \| min (\d|\?) \| full (\d|\?) \| split (yes|no|\?)$/d;

// Returns the rule line and how sure the model was of each field, from 0 to 1.
export async function read(note) {
  await load();
  const seen = []; // probability of the token chosen at each step
  class Watch extends lib.LogitsProcessor {
    _call(ids, logits) {
      const x = logits.data; let top = -Infinity; for (const v of x) if (v > top) top = v;
      let sum = 0; for (const v of x) sum += Math.exp(v - top);
      seen.push(1 / sum); return logits;
    }
  }
  const watch = new lib.LogitsProcessorList(); watch.push(new Watch());
  const input = pipe.tokenizer(PREFIX + note.trim());
  const out = await pipe.model.generate({ ...input, max_new_tokens: 48, logits_processor: watch });
  const ids = Array.from(out[0].tolist(), Number).slice(1); // the first id only starts the decoder
  const text = n => pipe.tokenizer.decode(ids.slice(0, n), { skip_special_tokens: true });
  const line = text(ids.length).trim(), m = LINE.exec(line), sure = {};
  if (m) {
    const ends = ids.map((_, i) => text(i + 1).length);
    ["from", "to", "min", "full", "split"].forEach((f, k) => {
      const [a, b] = m.indices[k + 1];
      sure[f] = Math.min(...seen.filter((_, i) => i < ids.length && ends[i] > a && (i ? ends[i - 1] : 0) < b));
    });
  }
  return { line, sure };
}

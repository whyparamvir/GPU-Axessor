// Reads a private note into a rule line, on this device only.
// Expects:  ./vendor/transformers.min.js  (plus its .wasm/.mjs files beside it)
//           ./model/config.json, tokenizer files, and ./model/onnx/*_quantized.onnx
// Nothing here ever invents a reading. If the model is missing, load() throws and says so.

const PREFIX = "Read the scheduling note into a rule: ";
const base = new URL("./", import.meta.url);
const ABSENT = "The reading model is not installed here, so nothing was read. Set the rule by hand below.";

let pipe = null, loading = null;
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
    const { pipeline, env } = await import(new URL("vendor/transformers.min.js", base).href);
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

export async function read(note) {
  await load();
  const out = await pipe(PREFIX + note.trim(), { max_new_tokens: 48 });
  return out[0].generated_text.trim();
}

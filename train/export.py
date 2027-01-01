"""Export a fine-tuned checkpoint to ONNX files laid out for transformers.js.

Weights ship as 8-bit integers plus one scale per column. Cast and Mul nodes rebuild 32-bit floats,
and the runtime folds those once at load, so the download is small and the arithmetic stays exact.
Ordinary dynamic int8 also rounds activations: it lost 12 of 80 dev notes here, and on processors
without VNNI signed weights overflow and the model writes nonsense.
usage: export.py checkpoint outdir"""
import sys, shutil, pathlib, subprocess, numpy as np, onnx
from onnx import numpy_helper as nh, helper, TensorProto
src, out = sys.argv[1], pathlib.Path(sys.argv[2]); tmp = out.with_name(out.name + "-fp32")
if not (tmp / "encoder_model.onnx").exists():
    subprocess.run([sys.executable, "-m", "optimum.exporters.onnx", "--model", src, "--task", "text2text-generation-with-past", str(tmp)], check=True)
(out / "onnx").mkdir(parents=True, exist_ok=True)
def graphs(g):
    yield g
    for n in g.node:
        for a in n.attribute:
            if a.type == onnx.AttributeProto.GRAPH: yield from graphs(a.g)
for f in ("encoder_model", "decoder_model_merged"):
    m = onnx.load(tmp / f"{f}.onnx"); saved = 0
    for g in graphs(m.graph):
        new = []
        for t in list(g.initializer):
            if t.data_type != TensorProto.FLOAT or len(t.dims) != 2 or np.prod(t.dims) < 20000: continue
            w = nh.to_array(t); axis = 1 if w.shape[0] > 20000 else 0  # one scale per word, else per output
            s = np.abs(w).max(axis=axis, keepdims=True) / 127; s[s == 0] = 1
            q = np.clip(np.round(w / s), -127, 127).astype(np.int8); n = t.name; g.initializer.remove(t)
            g.initializer.extend([nh.from_array(q, n + "_i8"), nh.from_array(s.astype(np.float32), n + "_scale")])
            new += [helper.make_node("Cast", [n + "_i8"], [n + "_f"], to=TensorProto.FLOAT), helper.make_node("Mul", [n + "_f", n + "_scale"], [n])]; saved += 1
        old = list(g.node); del g.node[:]; g.node.extend(new + old)
    onnx.save(m, out / "onnx" / f"{f}_quantized.onnx"); print(f, saved, "tensors stored in 8 bits")
for f in ("config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json"):
    if (tmp / f).exists(): shutil.copy(tmp / f, out / f)
for f in out.rglob("*.*"): print(f, round(f.stat().st_size / 1e6, 1), "MB")

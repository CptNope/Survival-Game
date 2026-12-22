"""Run the sprite-tools SFX graph directly in ComfyUI's Python environment."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

root = Path.home() / "Documents/ComfyUI"
runtime = Path(sys.executable).resolve().parents[2]
if not (runtime / "nodes.py").is_file():
    runtime = Path.home() / "AppData/Local/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI"
sys.path.insert(0, str(runtime))
spec = importlib.util.spec_from_file_location("sprite_audio", root / "sprite-tools/audio.py")
audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audio)
folder = Path(__file__).resolve().parent
cfg = audio.load(str(folder / "audio.yaml"))

import folder_paths
for key in ("checkpoints", "text_encoders"):
    folder_paths.add_model_folder_path(key, str(root / "models" / key), is_default=True)
import torch
import nodes
from comfy_extras.nodes_audio import EmptyLatentAudio, VAEDecodeAudio

with torch.inference_mode():
    model, _, vae = nodes.CheckpointLoaderSimple().load_checkpoint(audio.MODELS["sfx"]["file"])
    clip, = nodes.CLIPLoader().load_clip(audio.MODELS["sfx_text"]["file"], "stable_audio")
    encoder = nodes.CLIPTextEncode()
    negative, = encoder.encode(clip, cfg["sfx_negative"])
    for item in cfg["sfx"]:
        sid = item["id"]
        dest = folder / sid
        dest.mkdir(exist_ok=True)
        positive, = encoder.encode(clip, item["prompt"])
        for n in range(1, cfg["takes"]["sfx"] + 1):
            out = dest / f"take-{n:02d}.mp3"
            if out.exists():
                continue
            seed = int(hashlib.sha1(f"{cfg['project']}|{sid}|{n}|{item.get('seed', 0)}".encode()).hexdigest()[:8], 16)
            graph = audio.sfx_prompt(cfg, item, seed, sid)
            (dest / f"workflow-{n}.json").write_text(json.dumps(graph, indent=2))
            print("Rendering", sid, n, seed, flush=True)
            latent = EmptyLatentAudio.execute(**graph["latent"]["inputs"])[0]
            args = dict(graph["sample"]["inputs"], model=model, positive=positive, negative=negative, latent_image=latent)
            samples, = nodes.KSampler().sample(**args)
            data = VAEDecodeAudio.execute(vae, samples)[0]
            pcm = data["waveform"][0].float().cpu().numpy().T
            if pcm.shape[1] == 1:
                pcm = pcm.repeat(2, axis=1)
            audio.write_mp3(str(out), pcm, data["sample_rate"])
audio.build(cfg)

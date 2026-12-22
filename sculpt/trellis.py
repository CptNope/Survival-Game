"""Run the shape stages from the local TRELLIS.2 API graph on the transparent reference."""
from pathlib import Path
import json, sys
folder = Path(__file__).resolve().parent
home = Path.home()
base = home / 'Documents/ComfyUI'
sys.path.insert(0, str(home / 'AppData/Local/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI'))
import folder_paths
for key in ('diffusion_models','clip_vision','vae'):
    folder_paths.add_model_folder_path(key,str(base/'models'/key),is_default=True)
folder_paths.set_input_directory(str(folder))
import nodes, torch
from comfy_extras.nodes_images import ImageCropToMask
from comfy_extras.nodes_custom_sampler import CFGOverride
from comfy_extras.nodes_model_advanced import ModelSamplingSD3, RescaleCFG
from comfy_extras import nodes_trellis2 as t
source = json.loads((base/'sprite-tools/rotline-3d/trellis2_api.json').read_text())
graph = {key: source[key] for key in '122 302 15 299 117 40 87 199 125 108 3 119 91 279 126 18 94 23 92'.split()}
graph['122']['inputs']['image']='wolf.png'
graph['302']=source['312']  # Skip the editor's PreviewImage pass-through.
graph['303']={'class_type':'InvertMask','inputs':{'mask':['122',1]}}
graph['350']={'class_type':'SaveGLB','inputs':{'mesh':['92',0],'filename_prefix':'wilds/guardian'}}
(folder/'trellis-api.json').write_text(json.dumps(graph,indent=2))
methods = {
    'LoadImage':nodes.LoadImage().load_image,
    'InvertMask':lambda mask:(1-mask,),
    'ImageCropToMask':ImageCropToMask.execute,
    'CLIPVisionLoader':nodes.CLIPVisionLoader().load_clip,
    'VAELoader':nodes.VAELoader().load_vae,
    'UNETLoader':nodes.UNETLoader().load_unet,
    'KSampler':nodes.KSampler().sample,
    'CFGOverride':CFGOverride.execute,
    'ModelSamplingSD3':ModelSamplingSD3().patch,
    'RescaleCFG':RescaleCFG().patch,
}
results={}
def run(key):
    if key in results:
        return results[key]
    node=graph[key]
    name=node['class_type']
    args={k:run(v[0])[v[1]] if isinstance(v,list) else v for k,v in node['inputs'].items()}
    print(key,name,flush=True)
    fn=methods.get(name) or getattr(t,name).execute
    results[key]=fn(**args)
    return results[key]

with torch.inference_mode():
    run('299')
    run('18')
    mesh=run('92')[0]
    verts=mesh.vertices[0].cpu().numpy()
    faces=mesh.faces[0].cpu().numpy()
    print('Shape',verts.shape,faces.shape,verts.min(axis=0),verts.max(axis=0))
    import numpy as np
    with (folder/'trellis.obj').open('w') as f:
        np.savetxt(f,verts,fmt='v %.7f %.7f %.7f')
        np.savetxt(f,faces+1,fmt='f %d %d %d')

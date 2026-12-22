"""Run the shape stages from the local TRELLIS.2 API graph on the transparent reference."""
from pathlib import Path
import json, sys
folder = Path(__file__).resolve().parent
home = Path.home()
base = home / 'Documents/ComfyUI'
sys.path.insert(0, str(home / 'AppData/Local/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI'))
from comfy.cli_args import args
args.reserve_vram=1.15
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
graph = {key: source[key] for key in '122 302 15 299 117 40 87 199 125 108 3 119 91 279 126 18 92 98 12 118 93'.split()}
graph['92']['inputs']['samples']=['18',0]
graph['98']['inputs']={'positive':['91',0],'negative':['91',1],'shape_latent':['18',0]}
graph['302']=source['312']  # Skip the editor's PreviewImage pass-through.
graph['303']={'class_type':'InvertMask','inputs':{'mask':['122',1]}}
graph['349']={'class_type':'PaintMesh','inputs':{'mesh':['92',0],'voxel_colors':['93',0]}}
graph['350']={'class_type':'SaveGLB','inputs':{'mesh':['349',0],'filename_prefix':'wilds/stockade'}}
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

import numpy as np
import gc
@torch.inference_mode()
def build(kind):
    graph['122']['inputs']['image']=kind+'.png'
    graph['350']['inputs']['filename_prefix']='wilds/'+kind
    (folder/(kind+'-api.json')).write_text(json.dumps(graph,indent=2))
    print('Generating',kind)
    run('299')
    run('18')
    mesh=run('92')[0]
    verts=mesh.vertices[0].cpu().numpy()
    faces=mesh.faces[0].cpu().numpy()
    print('Shape',verts.shape,faces.shape,verts.min(axis=0),verts.max(axis=0))
    np.save(folder/(kind+'-cloud.npy'),verts)
    voxel=run('93')[0]
    coords=voxel.data[:,-3:].cpu().numpy()
    colors=voxel.voxel_colors[:,:3].float().cpu().numpy()
    print('Colours',coords.shape,voxel.resolution)
    np.savez(folder/(kind+'-paint.npz'),coords=coords.astype('int16'),rgb=(np.clip(colors,0,1)*255).astype('uint8'),res=voxel.resolution)
for kind in sys.argv[1:] or ['chest','garden','spikes','palisade']:
    if (folder/(kind+'.png')).exists():
        build(kind)
        for k in list(results):
            if k not in ('15','117','118','40','108','126','279','199','125','87'):
                del results[k]
        gc.collect()
        torch.cuda.empty_cache()

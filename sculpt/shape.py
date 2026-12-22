"""Run the local ComfyUI Hunyuan3D v2 nodes. Write a Y-up OBJ for Blender."""
from pathlib import Path
import sys
folder = Path(__file__).resolve().parent
home = Path.home()
sys.path.insert(0, str(home / 'AppData/Local/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI'))
import folder_paths
folder_paths.add_model_folder_path('checkpoints', str(home / 'Documents/ComfyUI/models/checkpoints'), is_default=True)
folder_paths.set_input_directory(str(folder))
import nodes, torch
from comfy_extras.nodes_video_model import ImageOnlyCheckpointLoader
from comfy_extras.nodes_hunyuan3d import EmptyLatentHunyuan3Dv2, Hunyuan3Dv2Conditioning, VAEDecodeHunyuan3D, VoxelToMesh

with torch.inference_mode():
    image, mask = nodes.LoadImage().load_image('wolf.png')
    print('Conditioning', image.shape)
    image = image * (1 - mask.unsqueeze(-1)) + .5 * mask.unsqueeze(-1)
    image = torch.nn.functional.pad(image.movedim(-1,1), (96,96,96,96), value=.5).movedim(1,-1)
    model, vision, vae = ImageOnlyCheckpointLoader().load_checkpoint('hunyuan3d-dit-v2.safetensors')
    encoded, = nodes.CLIPVisionEncode().encode(vision, image, 'center')
    cond = Hunyuan3Dv2Conditioning.execute(encoded)
    latent = EmptyLatentHunyuan3Dv2.execute(3072, 1)[0]
    shape, = nodes.KSampler().sample(model, 87261, 24, 5.5, 'euler', 'simple', cond[0], cond[1], latent)
    print('Decoding volume')
    volume = VAEDecodeHunyuan3D.execute(vae, shape, 6000, 192)[0]
    mesh = VoxelToMesh.execute(volume, 'surface net', .6)[0]
    verts = mesh.vertices[0].cpu().numpy()
    faces = mesh.faces[0].cpu().numpy()
    print('Shape',verts.shape,faces.shape,verts.min(axis=0),verts.max(axis=0))
    with (folder / 'wolf.obj').open('w') as f:
        for x,y,z in verts:
            print('v',x,y,z,file=f)
        for a,b,c in faces + 1:
            print('f',a,b,c,file=f)

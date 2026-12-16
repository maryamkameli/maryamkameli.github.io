"""Optional native CAD comparison for hosts exposing the Datasmith CAD translator."""
from pathlib import Path
import unreal as u
base=Path(__file__).resolve().parents[1]
if not hasattr(u,'DatasmithSceneElement') or not hasattr(u,'DatasmithCommonTessellationOptions'):
    raise RuntimeError('This installation lacks the Datasmith CAD translator.')
dest='/Game/RotorCAD'
A=u.EditorAssetLibrary
editor=u.get_editor_subsystem(u.StaticMeshEditorSubsystem)
levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
if A.does_directory_exist(dest):raise RuntimeError('Existing CAD content preserved.')
for name,chord,angle in [('Detail',.005,7.5),('Distance',.025,15.)]:
    if not levels.new_level(dest+'/'+name+'View'):raise RuntimeError(name)
    scene=u.DatasmithSceneElement.construct_datasmith_scene_from_file(str(base/'cad'/'Rotor.step'))
    if not scene:raise RuntimeError('No STEP translator')
    opts=scene.get_options(u.DatasmithCommonTessellationOptions)
    if not opts:raise RuntimeError('No CAD options')
    t=opts.get_editor_property('options')
    for k,v in [('chord_tolerance',chord),('normal_tolerance',angle),('max_edge_length',0.)]:t.set_editor_property(k,v)
    opts.set_editor_property('options',t)
    scene.import_scene(dest+'/'+name)
    found=0
    for path in A.list_assets(dest+'/'+name,recursive=True):
        obj=A.load_asset(path)
        if isinstance(obj,u.StaticMesh):
            settings=editor.get_nanite_settings(obj)
            settings.set_editor_property('enabled',True)
            editor.set_nanite_settings(obj,settings,True)
            if not editor.get_nanite_settings(obj).get_editor_property('enabled'):raise RuntimeError(path)
            A.save_loaded_asset(obj,False)
            u.log(f'{name} {path}: {editor.get_number_verts(obj,0)} vertices at LOD 0')
            found+=1
    if not found:raise RuntimeError('No meshes imported')
    levels.save_current_level()

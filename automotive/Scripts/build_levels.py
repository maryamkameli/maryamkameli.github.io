"""Run once via Unreal Editor File > Execute Python Script in a clean Studies project."""
from pathlib import Path
import json
import math
import unreal as u

SRC = Path(__file__).resolve().parents[1] / 'SourceArt'
ROOT = '/Game/Studies'
assets = u.EditorAssetLibrary
tools = u.AssetToolsHelpers.get_asset_tools()
levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
actors = u.get_editor_subsystem(u.EditorActorSubsystem)
mel = u.MaterialEditingLibrary


def ingest(name, ext):
    task = u.AssetImportTask()
    task.filename = str(SRC / (name + ext))
    task.destination_path = ROOT + '/Models'
    task.automated = True
    task.save = True
    if ext == '.fbx':
        opts = u.FbxImportUI()
        opts.import_mesh = True
        opts.import_as_skeletal = False
        opts.import_materials = False
        opts.import_textures = False
        opts.static_mesh_import_data.combine_meshes = True
        opts.static_mesh_import_data.auto_generate_collision = False
        opts.static_mesh_import_data.set_editor_property('convert_scene_unit', True)
        opts.static_mesh_import_data.generate_lightmap_u_vs = False
        task.options = opts
    tools.import_asset_tasks([task])
    result = task.get_objects()
    if len(result) != 1:
        raise RuntimeError('Expected one asset from ' + name)
    return result[0]


def shader(name, row):
    mat = tools.create_asset('M_' + name, ROOT + '/Surfaces', u.Material, u.MaterialFactoryNew())
    if row.get('transmission'):
        mat.set_editor_property('blend_mode', u.BlendMode.BLEND_TRANSLUCENT)
        mat.set_editor_property('translucency_lighting_mode', u.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    elif row.get('coat'):
        mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_CLEAR_COAT)
    def wire(channel, value, y):
        rgb = isinstance(value, list)
        cls = u.MaterialExpressionConstant3Vector if rgb else u.MaterialExpressionConstant
        node = mel.create_material_expression(mat, cls, -420, y)
        node.set_editor_property('constant' if rgb else 'r', u.LinearColor(*value, 1) if rgb else value)
        if not mel.connect_material_property(node, '', getattr(u.MaterialProperty, 'MP_' + channel)):
            raise RuntimeError(name + ' ' + channel)
    wire('BASE_COLOR', row['color'], -220)
    wire('METALLIC', row['metallic'], 0)
    wire('ROUGHNESS', row['roughness'], 160)
    if row.get('transmission'):
        wire('OPACITY', .06, 320)
        wire('REFRACTION', 1.76 if row['label']=='Sapphire' else 1.5, 460)
    elif row.get('coat'):
        # Some editor versions hide the coat channels in the scripting enum.
        if hasattr(u.MaterialProperty, 'MP_CUSTOM_DATA_0'):
            wire('CUSTOM_DATA_0', row['coat'], 320)
            wire('CUSTOM_DATA_1', row['coat_rough'], 460)
        else:
            u.log_warning('Set clear coat and coat roughness manually for '+name)
    mel.recompile_material(mat)
    assets.save_loaded_asset(mat)
    return mat


def spawn(cls, loc, rot, label):
    actor = actors.spawn_actor_from_class(cls, u.Vector(*loc), rot)
    actor.set_actor_label(label)
    return actor


def orientation(item):
    def normal(v):
        return u.Vector(*(x/math.hypot(*v) for x in v))
    return u.MathLibrary.make_rot_from_xz(normal(item['forward']),normal(item['up']))


def illuminate(look, spec, clouds):
    for item in spec['lights'] if look != 'Night' else []:
        sun = item['type']=='SUN'
        light = spawn(u.DirectionalLight if sun else u.RectLight, item['location'], orientation(item), item['label'])
        comp = light.get_component_by_class(u.LightComponent)
        comp.set_mobility(u.ComponentMobility.MOVABLE)
        comp.set_light_color(u.LinearColor(*item['color'], 1), False)
        if not sun:
            comp.set_editor_property('intensity_units', u.LightUnits.LUMENS)
            comp.set_editor_property('source_width', item['width'])
            comp.set_editor_property('source_height', item['height'])
        comp.set_intensity(item['power'] * (100 if sun else 50))
    if look in ('Overcast','Dusk','Interior','RoomClay'):
        sky = spawn(u.SkyLight, (0,0,300), u.Rotator(), 'Sky').get_component_by_class(u.SkyLightComponent)
        sky.set_mobility(u.ComponentMobility.MOVABLE)
        sky.set_editor_property('source_type',u.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
        sky.set_cubemap(clouds)
        sky.set_intensity(1.5 if look=='Overcast' else .4)
    if look=='Night':
        for i, loc in enumerate([(165,-264,105),(151,-158,186),(191,-158,164),(231,-158,186)]):
            light=spawn(u.PointLight,loc,u.Rotator(),'Warm %d'%i).get_component_by_class(u.PointLightComponent)
            light.set_mobility(u.ComponentMobility.MOVABLE)
            light.set_editor_property('intensity_units',u.LightUnits.LUMENS)
            light.set_editor_property('use_temperature',True)
            light.set_temperature(2800)
            light.set_intensity(450)


def cine(label, loc, target, lens, aperture):
    rot=u.MathLibrary.find_look_at_rotation(u.Vector(*loc),u.Vector(*target))
    actor=spawn(u.CineCameraActor,loc,rot,label)
    camera=actor.get_cine_camera_component()
    film=camera.get_editor_property('filmback')
    film.sensor_width,film.sensor_height=36,20.25
    camera.set_editor_property('filmback',film)
    limits=camera.get_editor_property('lens_settings')
    limits.set_editor_property('minimum_focus_distance',10.)
    camera.set_editor_property('lens_settings',limits)
    camera.current_focal_length=lens
    camera.current_aperture=aperture
    focus=camera.get_editor_property('focus_settings')
    focus.focus_method=u.CameraFocusMethod.MANUAL
    focus.manual_focus_distance=math.dist(loc,target)
    camera.set_editor_property('focus_settings',focus)
    return actor


def sequence(actor, look, title, frames, end=None):
    seq=tools.create_asset('LS_'+look+'_'+title.replace('-','_'),ROOT+'/Sequences',
                           u.LevelSequence,u.LevelSequenceFactoryNew())
    seq.set_display_rate(u.FrameRate(24,1))
    seq.set_playback_start(0)
    seq.set_playback_end(frames)
    binding=seq.add_possessable(actor)
    cut=seq.add_track(u.MovieSceneCameraCutTrack).add_section()
    cut.set_range(0,frames)
    cut.set_camera_binding_id(seq.get_binding_id(binding))
    if end is not None:
        section=binding.add_track(u.MovieScene3DTransformTrack).add_section()
        section.set_range(0,frames)
        channels=section.get_channels_by_type(u.MovieSceneScriptingDoubleChannel)
        start=actor.get_actor_location()
        rot=actor.get_actor_rotation()
        for idx,(a,b) in enumerate(zip((start.x,start.y,start.z),end)):
            channels[idx].add_key(u.FrameNumber(0),a)
            channels[idx].add_key(u.FrameNumber(frames-1),b)
        for channel,value in zip(channels[3:],(rot.roll,rot.pitch,rot.yaw,1.,1.,1.)):
            channel.set_default(value)
    assets.save_loaded_asset(seq)


def shoots(look):
    for actor in actors.get_all_level_actors():
        if not isinstance(actor,u.CineCameraActor):
            continue
        title=actor.get_actor_label()
        if title=='camera-move':
            sequence(actor,look,title,288,(75,166,66))
        elif title=='walkthrough':
            sequence(actor,look,title,480,(-32,48,160))
        else:
            sequence(actor,look,title,1)



def exposure(look):
    volume=spawn(u.PostProcessVolume,(0,0,0),u.Rotator(),'Exposure')
    volume.set_editor_property('unbound',True)
    settings=volume.get_editor_property('settings')
    bias={'Dusk':-3.5,'Night':-5.,'Overcast':0.,'Watch':-6.}.get(look,-4.)
    for field,value in [('auto_exposure_method',u.AutoExposureMethod.AEM_MANUAL),
                        ('auto_exposure_apply_physical_camera_exposure',False),
                        ('auto_exposure_bias',bias),('motion_blur_amount',0.)]:
        settings.set_editor_property('override_'+field,True)
        settings.set_editor_property(field,value)
    volume.set_editor_property('settings',settings)


def cameras(look, spec):
    if look=='Watch':
        cine('hero',(10,14,22),(0,0,0),100,11)
        cine('still-crystal',(8,11,5),(0,0,.5),110,16)
        cine('still-dial',(0,.01,13),(0,0,.5),105,16)
        cine('still-case',(11,9,2),(1.5,0,0),110,16)
    elif look in ('Interior','Night','RoomClay'):
        cine('hero' if look=='Interior' else 'still-night' if look=='Night' else 'still-clay',
             spec['camera']['location'],(-34,-221,126),29,8)
        if look=='Interior':
            cine('still-angle',(-210,245,140),(20,-235,115),30,8)
            cine('still-window',(230,200,155),(-290,-55,140),32,8)
            cine('still-detail-1',(60,65,90),(-30,-65,50),65,4)
            cine('still-detail-2',(60,-70,110),(165,-264,75),75,4)
            cine('walkthrough',(123,300,160),(-60,-190,135),24,8)
    else:
        cine({'Studio':'hero','Dusk':'still-dusk','Overcast':'light-overcast','WheelClay':'still-clay'}[look],
             spec['camera']['location'],(0,0,34),85,11)
        if look=='Studio':
            dolly=cine('camera-move',spec['camera']['location'],(0,0,34),85,11)
            lens=dolly.get_cine_camera_component()
            focus=lens.get_editor_property('focus_settings')
            focus.focus_method=u.CameraFocusMethod.DISABLE
            lens.set_editor_property('focus_settings',focus)
            cine('still-inboard',(-128,-214,115),(0,0,34),60,11)
            cine('still-caliper',(34,100,38),(16,8,34),105,5.6)
            cine('still-rotor',(-30,90,55),(-9,4,42),115,5.6)
            cine('still-tire',(65,65,88),(15,3,63),105,5.6)


def build():
    if assets.does_directory_exist(ROOT):
        raise RuntimeError('Existing Studies assets found. Use a clean copy to avoid overwriting work.')
    data={s.stem:json.loads(s.read_text()) for s in SRC.glob('*.json')}
    clouds=ingest('Clouds','.hdr')
    models={}
    labels={}
    clay=shader('Clay',dict(color=[.55]*3, metallic=0., roughness=.65))
    for key in ('Studio','Watch','Interior'):
        mesh=ingest(key,'.fbx')
        models[key]=mesh
        for i,slot in enumerate(mesh.get_editor_property('static_materials')):
            ident=str(slot.get_editor_property('imported_material_slot_name'))
            if ident not in data[key]['materials']:
                ident=str(slot.material_slot_name)
            row=data[key]['materials'][ident]
            labels[key,i]=row['label']
            mesh.set_material(i,shader(key+'_'+ident,row))
        assets.save_loaded_asset(mesh)
    for look,key in [('Studio','Studio'),('WheelClay','Studio'),('Dusk','Studio'),('Overcast','Studio'),
                     ('Watch','Watch'),('Interior','Interior'),('Night','Interior'),('RoomClay','Interior')]:
        if not levels.new_level(ROOT+'/Maps/'+look):
            raise RuntimeError('Could not create '+look)
        spec=data.get(look,data[key])
        obj=spawn(u.StaticMeshActor,(0,0,0),u.Rotator(),key)
        comp=obj.static_mesh_component
        comp.set_static_mesh(models[key])
        if look.endswith('Clay'):
            for i in range(comp.get_num_materials()):
                if labels[key,i]=='Glazing':
                    continue
                comp.set_material(i,clay)
        illuminate(look,spec,clouds)
        cameras(look,spec)
        exposure(look)
        if not levels.save_current_level():
            raise RuntimeError('Could not save '+look)
        shoots(look)
    levels.load_level(ROOT+'/Maps/Studio')

build()

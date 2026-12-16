"""Run with File > Execute Python Script in a fresh copy of the 5.5 studio project."""
import unreal as u
import json, math, re, sys
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'Scripts'))
from stage_plan import CAMERAS, LOOKS, COLORS, RIG
A=u.EditorAssetLibrary
M=u.MaterialEditingLibrary
L=u.get_editor_subsystem(u.LevelEditorSubsystem)
E=u.get_editor_subsystem(u.EditorActorSubsystem)
T=u.AssetToolsHelpers.get_asset_tools()
V=u.VariantManagerLibrary
root='/Game/MotorStudio'
car_path='/Game/Vehicles/SportsCar'
def asset(path):
    obj=A.load_asset(path)
    if not obj: raise RuntimeError('Missing '+path)
    return obj
def require(ok,label):
    if not ok: raise RuntimeError(label)
def spawn(cls,name,pos=(0,0,0),aim=None):
    p=u.Vector(*pos)
    r=u.MathLibrary.find_look_at_rotation(p,u.Vector(*aim)) if aim else u.Rotator()
    a=E.spawn_actor_from_class(cls,p,r)
    a.set_actor_label(name)
    return a
def props(obj,**kw):
    for k,v in kw.items():obj.set_editor_property(k,v)
    return obj
def rect(label,pos,aim,size,power,tint):
    c=spawn(u.RectLight,label,pos,aim).get_component_by_class(u.RectLightComponent)
    c.set_mobility(u.ComponentMobility.MOVABLE)
    props(c,intensity_units=u.LightUnits.LUMENS,source_width=size[0],source_height=size[1],attenuation_radius=2400.)
    c.set_intensity(power)
    c.set_light_color(u.LinearColor(*tint,1),False)
    c.set_cast_shadows(True)
    c.set_editor_property('contact_shadow_length',.09)
def material(name):
    return T.create_asset(name,root+'/Materials',u.Material,u.MaterialFactoryNew())
def graph(mat):
    def node(kind,x,y,**kw):
        return props(M.create_material_expression(mat,getattr(u,'MaterialExpression'+kind),x,y),**kw)
    def link(src,dst,socket='',out=''):
        names=list(M.get_material_expression_input_names(dst))
        norm=lambda x: re.sub('[^a-z0-9]','',str(x).lower())
        if isinstance(socket,int):socket=names[socket]
        elif socket:
            socket=next((n for n in names if norm(n)==norm(socket)),socket)
        require(M.connect_material_expressions(src,out,dst,socket),str((socket,names,out)))
    def end(src,name):
        require(M.connect_material_property(src,'',getattr(u.MaterialProperty,'MP_'+name)),name)
    return node,link,end
def paint():
    mat=material('M_CoatedFlake')
    props(mat,two_sided=True)
    n,link,end=graph(mat)
    def texture(suffix,sampler,x,y):
        return n('TextureSample',x,y,texture=asset(car_path+'/Materials/Textures/T_SportsCar_Body_'+suffix),sampler_type=getattr(u.MaterialSamplerType,'SAMPLERTYPE_'+sampler))
    body=texture('BC','COLOR',-1600,-650)
    coat=texture('CCRCCPlastic_M','MASKS',-1600,-280)
    normal=texture('N','NORMAL',-900,800)
    pigment=n('VectorParameter',-1650,-1050,parameter_name='Pigment',default_value=u.LinearColor(*COLORS[0][1],1))
    tint=n('Multiply',-1200,-890)
    link(body,tint,'A','RGB')
    link(pigment,tint,'B')
    basecoat=n('LinearInterpolate',-850,-600)
    link(body,basecoat,'A','RGB')
    link(tint,basecoat,'B')
    link(coat,basecoat,'Alpha','G')
    uv=n('TextureCoordinate',-1850,410,u_tiling=5.,v_tiling=5.)
    flecks=n('TextureSample',-1550,370,texture=asset(root+'/Materials/Flake'),sampler_type=u.MaterialSamplerType.SAMPLERTYPE_MASKS)
    link(uv,flecks,'UVs')
    mask=n('Multiply',-1200,300)
    link(flecks,mask,'A','R')
    link(coat,mask,'B','G')
    reflect=n('LinearInterpolate',-890,240,const_a=.045,const_b=.57)
    link(mask,reflect,'Alpha')
    rough=n('LinearInterpolate',-880,480,const_a=.34,const_b=.15)
    link(mask,rough,'Alpha')
    b=n('SubstrateSimpleClearCoatBSDF',-400,0)
    for src,key,output in [(basecoat,'Diffuse Albedo',''),(reflect,'F0',''),(rough,'Roughness',''),(coat,'Clear Coat Coverage','G'),(n('Constant',-840,670,r=.085),'Clear Coat Roughness',''),(normal,'Normal','RGB')]:
        link(src,b,key,output)
    end(b,'FRONT_MATERIAL')
    M.set_material_usage(mat,u.MaterialUsage.MATUSAGE_SKELETAL_MESH)
    M.recompile_material(mat)
    A.save_loaded_asset(mat)
    return mat
def floor():
    mat=material('M_Charcoal')
    n,_,end=graph(mat)
    end(n('Constant3Vector',-350,-120,constant=u.LinearColor(.075,.082,.098,1)),'BASE_COLOR')
    end(n('Constant',-350,170,r=.33),'ROUGHNESS')
    M.recompile_material(mat)
    A.save_loaded_asset(mat)
    a=spawn(u.StaticMeshActor,'Graphite stage',(0,0,-5))
    c=a.static_mesh_component
    c.set_mobility(u.ComponentMobility.MOVABLE)
    c.set_static_mesh(asset('/Engine/BasicShapes/Cube'))
    a.set_actor_scale3d(u.Vector(160,160,.1))
    c.set_material(0,mat)
def camera(name,location,target,focal):
    a=spawn(u.CineCameraActor,name,location,target)
    c=a.get_cine_camera_component()
    film=props(c.get_editor_property('filmback'),sensor_width=36.,sensor_height=20.25)
    focus=props(c.get_editor_property('focus_settings'),focus_method=u.CameraFocusMethod.DISABLE)
    props(c,filmback=film,focus_settings=focus,current_focal_length=float(focal),current_aperture=8.)
    return a
def shot(name,cam,car=None):
    frames=576 if car else 1
    seq=T.create_asset('LS_'+name,root+'/Sequences',u.LevelSequence,u.LevelSequenceFactoryNew())
    seq.set_display_rate(u.FrameRate(24,1))
    seq.set_playback_start(0)
    seq.set_playback_end(frames)
    bind=seq.add_possessable(cam)
    cut=seq.add_track(u.MovieSceneCameraCutTrack).add_section()
    cut.set_range(0,frames)
    cut.set_camera_binding_id(seq.get_binding_id(bind))
    if car:
        binding=seq.add_possessable(car)
        section=binding.add_track(u.MovieScene3DTransformTrack).add_section()
        section.set_range(0,frames)
        channels=section.get_channels_by_type(u.MovieSceneScriptingDoubleChannel)
        p=car.get_actor_location()
        for channel,value in zip(channels,(p.x,p.y,p.z,0.,0.,0.,1.,1.,1.)):channel.set_default(value)
        # One continuous revolution. The duplicate terminal pose is outside the cut.
        for frame in range(0,577,48):
            channels[5].add_key(u.FrameNumber(frame),360.*frame/576,interpolation=u.MovieSceneKeyInterpolation.LINEAR)
    require(A.save_loaded_asset(seq),'Save '+name)
def configure(car,mesh,slot,parent):
    levels=V.create_level_variant_sets_asset('Paint',root)
    V.create_level_variant_sets_actor(levels)
    group=u.VariantSet()
    group.set_display_text('Paint')
    V.add_variant_set(levels,group)
    instances=[]
    for name,color in COLORS:
        instance=T.create_asset('MI_'+name,root+'/Materials',u.MaterialInstanceConstant,u.MaterialInstanceConstantFactoryNew())
        M.set_material_instance_parent(instance,parent)
        require(M.set_material_instance_vector_parameter_value(instance,'Pigment',u.LinearColor(*color,1)),name)
        M.update_material_instance(instance)
        A.save_loaded_asset(instance)
        instances.append(instance)
        mesh.set_material(slot,instance)
        var=u.Variant()
        var.set_display_text(name)
        V.add_variant(group,var)
        V.add_actor_binding(var,car)
        targets=[p for p in V.get_capturable_properties(car) if 'material' in p.lower() and re.search(r'\[\s*%d\s*\]'%slot,p)]
        require(targets,'No material slot in Variant Manager: '+str(V.get_capturable_properties(car)))
        val=V.capture_property(var,car,targets[0])
        require(val,'Capture '+name)
        V.record(val)
    mesh.set_material(slot,instances[0])
    A.save_loaded_asset(levels,False)
def grade(bias):
    vol=props(spawn(u.PostProcessVolume,'Studio grade'),unbound=True)
    settings=vol.get_editor_property('settings')
    for k,v in dict(auto_exposure_method=u.AutoExposureMethod.AEM_MANUAL,auto_exposure_apply_physical_camera_exposure=False,auto_exposure_bias=bias,motion_blur_amount=.26,color_contrast=u.Vector4(1.,1.,1.,1.055),color_saturation=u.Vector4(1.,1.,1.,.965),vignette_intensity=.23).items():
        props(settings,**{'override_'+k:True,k:v})
    props(vol,settings=settings)
def build():
    require(not A.does_directory_exist(root),'Use a clean project copy. Existing work is preserved.')
    model=asset(car_path+'/SKM_SportsCar')
    require(L.new_level(root+'/Showroom'),'Showroom')
    imp=props(u.AssetImportTask(),filename=str(base/'Flake.png'),destination_path=root+'/Materials',automated=True,save=True)
    T.import_asset_tasks([imp])
    tex=props(asset(root+'/Materials/Flake'),srgb=False,compression_settings=u.TextureCompressionSettings.TC_MASKS)
    A.save_loaded_asset(tex,False)
    car=spawn(u.SkeletalMeshActor,'Coupe')
    mesh=car.get_component_by_class(u.SkeletalMeshComponent)
    mesh.set_mobility(u.ComponentMobility.MOVABLE)
    mesh.set_skeletal_mesh(model)
    origin,ext=car.get_actor_bounds(False)
    require(100<ext.x<400,'Check body bounds')
    car.set_actor_location(u.Vector(-origin.x,-origin.y,ext.z-origin.z),False,False)
    slot=next(i for i in range(mesh.get_num_materials()) if mesh.get_material(i) and mesh.get_material(i).get_name()=='MI_SportsCar_Body')
    floor()
    for light in RIG:rect(*light)
    grade(-3.4)
    cams={key:camera(key,*args) for key,args in CAMERAS.items()}
    require(L.save_current_level(),'Save Showroom')
    for key,cam in cams.items():shot(key,cam)
    shot('Turntable',cams['Front'],car)
    configure(car,mesh,slot,paint())
    require(L.save_current_level(),'Save Showroom variants')
    for name,(bias,lights) in LOOKS.items():
        require(L.new_level_from_template(root+'/'+name,'/Game/Studies/Maps/Studio'),'Copy Studio')
        for a in E.get_all_level_actors():
            if isinstance(a,(u.RectLight,u.PostProcessVolume)): E.destroy_actor(a)
        for light in lights:rect(*light)
        grade(bias)
        cam=next(a for a in E.get_all_level_actors() if a.get_actor_label()=='hero')
        require(L.save_current_level(),'Save '+name)
        shot(name,cam)
    L.load_level(root+'/Showroom')
    u.log('Review the cameras and paint variants before queueing renders.')
if __name__=='__main__':build()

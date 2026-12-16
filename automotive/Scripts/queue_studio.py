"""Prepare MRQ without starting an unattended GPU job."""
from pathlib import Path
import unreal as u
root=Path(__file__).resolve().parents[1]/'Renders'
q=u.get_editor_subsystem(u.MoviePipelineQueueSubsystem).get_queue()
if q.get_jobs():raise RuntimeError('Use an empty Movie Render Queue.')
jobs=[]
for name in ['Front','Side','Rear','Turntable','Original','Caliper','Evening','Daylight']:
    level='/Game/MotorStudio/'+(name if name in ['Caliper','Evening','Daylight'] else 'Showroom')
    seq='/Game/MotorStudio/Sequences/LS_'+name
    if name=='Original': level,seq='/Game/Studies/Maps/Studio','/Game/Studies/Sequences/LS_Studio_hero'
    for path in [level,seq]:
        if not u.EditorAssetLibrary.does_asset_exist(path):raise RuntimeError(path)
    jobs.append((name,level,seq))
for name,level,seq in jobs:
    job=q.allocate_new_job(u.MoviePipelineExecutorJob)
    job.job_name=name
    job.map=u.SoftObjectPath(level+'.'+level.split('/')[-1])
    job.sequence=u.SoftObjectPath(seq+'.'+seq.split('/')[-1])
    cfg=job.get_configuration()
    find=cfg.find_or_add_setting_by_class
    out=find(u.MoviePipelineOutputSetting)
    out.output_directory=u.DirectoryPath((root/name).as_posix())
    out.file_name_format=name+'_{frame_number_rel}'
    out.zero_pad_frame_numbers=4
    out.output_resolution=u.IntPoint(1920,1080) if name=='Turntable' else u.IntPoint(3840,2160)
    out.use_custom_frame_rate=True
    out.output_frame_rate=u.FrameRate(24,1)
    out.override_existing_output=False
    for x in cfg.get_user_settings():
        if isinstance(x,u.MoviePipelineImageSequenceOutput_JPG): cfg.remove_setting(x)
    find(u.MoviePipelineImageSequenceOutput_PNG)
    find(u.MoviePipelineDeferredPassBase)
    aa=find(u.MoviePipelineAntiAliasingSetting)
    aa.engine_warm_up_count=32
    aa.render_warm_up_count=16
    aa.spatial_sample_count=1
    aa.temporal_sample_count=8
u.log('Eight jobs prepared. Inspect Front and Original before the full run.')

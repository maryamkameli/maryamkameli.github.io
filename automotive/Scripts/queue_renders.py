"""Prepare the editor queue for review, leaving rendering to the operator."""
from pathlib import Path
import unreal as u

queue=u.get_editor_subsystem(u.MoviePipelineQueueSubsystem).get_queue()
if queue.get_jobs():
    raise RuntimeError('Save your current render queue and open an empty queue first.')
out=Path(__file__).resolve().parents[1]/'Renders'
shots={
    'Studio':'hero still-inboard still-caliper still-rotor still-tire camera-move',
    'Dusk':'still-dusk', 'Overcast':'light-overcast', 'WheelClay':'still-clay',
    'Watch':'hero still-crystal still-dial still-case',
    'Interior':'hero still-angle still-window still-detail-1 still-detail-2 walkthrough',
    'Night':'still-night', 'RoomClay':'still-clay'
}
for look,titles in shots.items():
    for title in titles.split():
        seq='LS_'+look+'_'+title.replace('-','_')
        path='/Game/Studies/Sequences/'+seq
        if not u.EditorAssetLibrary.does_asset_exist(path):
            raise RuntimeError('Missing sequence '+seq)
        job=queue.allocate_new_job(u.MoviePipelineExecutorJob)
        job.job_name=seq
        job.map=u.SoftObjectPath('/Game/Studies/Maps/'+look+'.'+look)
        job.sequence=u.SoftObjectPath(path+'.'+seq)
        cfg=job.get_configuration()
        find=cfg.find_or_add_setting_by_class
        output=find(u.MoviePipelineOutputSetting)
        video=title in ('walkthrough','camera-move')
        folder=out/look
        if video:
            folder=folder/title
        output.output_directory=u.DirectoryPath(str(folder.as_posix()))
        output.file_name_format='{frame_number}' if video else title
        output.zero_pad_frame_numbers=4
        output.output_resolution=u.IntPoint(1920,1080) if video else u.IntPoint(3840,2160)
        output.use_custom_frame_rate=True
        output.output_frame_rate=u.FrameRate(24,1)
        output.override_existing_output=False
        for setting in cfg.get_user_settings():
            if isinstance(setting,(u.MoviePipelineDeferredPassBase,u.MoviePipelineImageSequenceOutput_JPG)):
                cfg.remove_setting(setting)
        find(u.MoviePipelineImageSequenceOutput_PNG)
        find(u.MoviePipelineDeferredPass_PathTracer if look=='Watch' else u.MoviePipelineDeferredPassBase)
        aa=find(u.MoviePipelineAntiAliasingSetting)
        aa.override_anti_aliasing=True
        aa.anti_aliasing_method=u.AntiAliasingMethod.AAM_NONE
        aa.engine_warm_up_count=32
        aa.render_warm_up_count=32
        aa.spatial_sample_count=1024 if look=='Watch' else 1
        aa.temporal_sample_count=1 if look=='Watch' else 16
u.log('Review the 21 jobs, especially focus, exposure and glass, before rendering.')

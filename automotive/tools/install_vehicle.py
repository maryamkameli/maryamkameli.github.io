"""Use only the local Epic vehicle template. Never include these assets in a public archive."""
from pathlib import Path
import shutil,sys
source=Path(sys.argv[1])/'Templates'/'TemplateResources'/'Standard'/'Vehicles'/'Content'
target=Path(__file__).resolve().parents[1]/'Content'/'Vehicles'
if not (source/'SportsCar'/'SKM_SportsCar.uasset').is_file(): raise FileNotFoundError(source)
if target.exists():raise FileExistsError(target)
shutil.copytree(source,target,ignore=shutil.ignore_patterns('OffroadCar','.DS_Store'))
print('Installed the local template into',target)

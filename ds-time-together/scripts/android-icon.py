from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
art = Image.open(root / "launcher-art.png").convert("RGBA")
res = root / "android/app/src/main/res"
for xml in (res / "mipmap-anydpi-v26").glob("ic_launcher*.xml"):
    xml.unlink()
for density, size in {"mdpi":48,"hdpi":72,"xhdpi":96,"xxhdpi":144,"xxxhdpi":192}.items():
    folder = res / ("mipmap-" + density)
    folder.mkdir(parents=True, exist_ok=True)
    canvas = Image.new("RGBA", (size,size), (12,4,12,255))
    inset = max(1, round(size * .04))
    image = ImageOps.contain(art, (size-2*inset,size-2*inset), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, ((size-image.width)//2,(size-image.height)//2))
    for name in ("ic_launcher.png","ic_launcher_round.png"):
        canvas.save(folder / name)

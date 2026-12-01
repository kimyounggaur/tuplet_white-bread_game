"""Prepare the supplied GLB models and lightweight render images for the game."""

from pathlib import Path
import json
import shutil
import sys

from PIL import Image, ImageOps


PROJECT = Path(__file__).resolve().parent.parent
SOURCE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else PROJECT.parent / "3d_pack"
DESTINATION = PROJECT / "assets" / "remaster"
GROUPS = ("backgrounds", "facilities", "objects", "ui", "character")
IMAGE_BOUNDS = {
    "backgrounds": (1408, 1408),
    "facilities": (720, 720),
    "objects": (448, 448),
    "ui": (192, 192),
    "character": (320, 320),
}


def prepare_image(path, destination, group):
    with Image.open(path) as source:
        image = source.convert("RGBA")
        if group != "backgrounds":
            bounds = image.getchannel("A").point(lambda alpha: 255 if alpha > 5 else 0).getbbox()
            if bounds:
                image = image.crop(bounds)
        image.thumbnail(IMAGE_BOUNDS[group], Image.Resampling.LANCZOS)
        image.save(destination, "WEBP", quality=86, method=6)
        return list(image.size)


def prepare_bread_surface():
    """Sample crumb from the supplied slice render without altering game lengths."""
    source = SOURCE / "objects" / "02_bread_slice.png"
    with Image.open(source) as original:
        image = original.convert("RGBA")
        sample = image.crop((270, 300, 620, 650))
        crumb = Image.new("RGBA", sample.size, (228, 216, 186, 255))
        crumb.alpha_composite(sample)
        tile = crumb.convert("RGB").resize((256, 128), Image.Resampling.LANCZOS)
        # Mirrored edges produce a seamless tile from the existing render.
        surface = Image.new("RGB", (512, 256))
        surface.paste(tile, (0, 0))
        surface.paste(ImageOps.mirror(tile), (256, 0))
        surface.paste(ImageOps.flip(tile), (0, 128))
        surface.paste(ImageOps.flip(ImageOps.mirror(tile)), (256, 128))
        path = DESTINATION / "images" / "objects" / "bread-surface.webp"
        surface.save(path, "WEBP", quality=90, method=6)
        return path


def main():
    entries = []
    for group in GROUPS:
        image_directory = DESTINATION / "images" / group
        model_directory = DESTINATION / "models" / group
        image_directory.mkdir(parents=True, exist_ok=True)
        model_directory.mkdir(parents=True, exist_ok=True)
        for model in sorted((SOURCE / group).glob("*.glb")):
            render = model.with_suffix(".png")
            if not render.is_file():
                raise FileNotFoundError(render)
            image = image_directory / (model.stem + ".webp")
            size = prepare_image(render, image, group)
            target_model = model_directory / model.name
            shutil.copyfile(model, target_model)
            entries.append({
                "name": model.stem,
                "group": group,
                "image": image.relative_to(PROJECT).as_posix(),
                "model": target_model.relative_to(PROJECT).as_posix(),
                "imageSize": size,
                "imageBytes": image.stat().st_size,
                "modelBytes": target_model.stat().st_size,
            })
    if len(entries) != 27:
        raise ValueError(f"Expected 27 supplied assets, found {len(entries)}")
    surface = prepare_bread_surface()
    manifest = {
        "version": 1,
        "source": "Tuplet_Bread_Workshop_3D.zip",
        "assets": entries,
        "breadSurface": surface.relative_to(PROJECT).as_posix(),
    }
    (DESTINATION / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({
        "assetCount": len(entries),
        "imagesBytes": sum(entry["imageBytes"] for entry in entries),
        "modelsBytes": sum(entry["modelBytes"] for entry in entries),
        "surfaceBytes": surface.stat().st_size,
    }))


if __name__ == "__main__":
    main()

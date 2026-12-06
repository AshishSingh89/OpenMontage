"""pixelfx tool: catalog, find, palette resolution, and staging a transparent sprite sheet (needs Node)."""
import json
import shutil
from pathlib import Path

import pytest

from tools.graphics import pixelfx as px
from tools.graphics.pixelfx import PixelFx

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs node")


def test_vendored_library_and_license_present():
    assert (px.VENDOR_DIR / "LICENSE").is_file()
    assert (px.VENDOR_DIR / "VENDORED.md").is_file()
    assert not (px.VENDOR_DIR / "gallery").exists(), "gallery fonts are not MIT and must not be vendored"


def test_catalog_has_the_library():
    cat = px.load_catalog()
    assert len(cat["effects"]) >= 240
    assert "ember" in cat["palettes"]
    ids = {e["id"] for e in cat["effects"]}
    assert {"weather/fireflies", "impacts/hit-spark"} <= ids


def test_find_ranks_by_phrase():
    assert px.find_effects("fireflies at dusk", limit=3)[0]["id"] == "weather/fireflies"
    assert px.find_effects("zzzz-nothing") == []


def test_palette_resolution():
    assert px.resolve_palette(None) is None
    assert px.resolve_palette("ember")[0].startswith("#")
    assert px.resolve_palette(["#102", "#fff"]) == ["#102", "#fff"]
    with pytest.raises(ValueError):
        px.resolve_palette("not-a-ramp")
    with pytest.raises(ValueError):
        px.resolve_palette(["red"])


def test_stage_writes_transparent_sheet(tmp_path: Path):
    out = PixelFx().execute({"operation": "stage", "effect": "impacts/hit-spark", "public_dir": str(tmp_path), "palette": "ice", "as_name": "spark-ice"})
    assert out.success, out.error
    png, js = tmp_path / "pixelfx" / "spark-ice.png", tmp_path / "pixelfx" / "spark-ice.json"
    assert png.is_file() and js.is_file()
    meta = json.loads(js.read_text())["meta"]["pixelfx"]
    assert meta["frames"] > 1 and meta["frameSize"][0] > 0 and meta["columns"] >= 1
    from PIL import Image
    im = Image.open(png)
    assert im.mode == "RGBA" and im.getpixel((0, 0))[3] == 0, "sheet background must be transparent"


def test_stage_rejects_bad_input(tmp_path: Path):
    t = PixelFx()
    assert not t.execute({"operation": "stage", "effect": "nope/x", "public_dir": str(tmp_path)}).success
    assert not t.execute({"operation": "stage", "effect": "weather/fireflies"}).success
    assert not t.execute({"operation": "stage", "effect": "weather/fireflies", "public_dir": str(tmp_path), "as_name": "../evil"}).success
    assert not t.execute({"operation": "find", "query": " "}).success

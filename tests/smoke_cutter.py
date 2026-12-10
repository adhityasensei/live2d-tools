"""
Smoke test for Goal 1: Layer cutting and avatar.json generation.
"""
import os
import json
import tempfile
import shutil
from PIL import Image
from app.cutter import remove_background, cut_layers


def test_layer_cutting():
    """Generate a test image, cut layers, verify output structure."""
    temp_dir = tempfile.mkdtemp()
    
    try:
        # Create a 400x400 test image with colored regions
        img = Image.new("RGBA", (400, 400), (255, 255, 255, 255))
        pixels = img.load()
        
        # Draw colored regions for testing
        for x in range(100, 200):
            for y in range(100, 200):
                pixels[x, y] = (255, 0, 0, 255)  # Red square
        
        for x in range(220, 320):
            for y in range(100, 200):
                pixels[x, y] = (0, 0, 255, 255)  # Blue square
        
        # Test background removal
        img_with_bg = img.copy()
        result = remove_background(img_with_bg, tolerance=30)
        assert result.mode == "RGBA", "Result must be RGBA"
        
        # Verify transparency was applied to white background
        result_pixels = result.load()
        assert result_pixels[0, 0][3] == 0, "Corner should be transparent"
        
        # Test layer cutting
        regions = {
            "head": {"x": 100, "y": 100, "width": 100, "height": 100},
            "body": {"x": 220, "y": 100, "width": 100, "height": 100},
        }
        
        layers_data = cut_layers(result, regions)
        
        # Verify layers structure
        assert "layers" in layers_data
        assert "bounds" in layers_data
        assert "head" in layers_data["layers"]
        assert "body" in layers_data["layers"]
        
        # Verify layer images
        head_layer = layers_data["layers"]["head"]
        body_layer = layers_data["layers"]["body"]
        
        # After auto-trim, head layer size equals the tight opaque content.
        # remove_background applies 1px MinFilter erosion, so the 100×100 red square
        # shrinks by 1px on each side → 98×98 at (101,101).
        assert head_layer.size[0] >= 90, f"Head layer width too small: {head_layer.size}"
        assert head_layer.size[1] >= 90, f"Head layer height too small: {head_layer.size}"
        assert head_layer.mode == "RGBA", "Layer must be RGBA"
        assert body_layer.mode == "RGBA", "Layer must be RGBA"
        
        # Save and verify PNG format
        head_path = os.path.join(temp_dir, "head.png")
        head_layer.save(head_path, format="PNG")
        assert os.path.exists(head_path), "Head layer PNG not saved"
        
        # Verify saved image can be loaded
        loaded_head = Image.open(head_path)
        assert loaded_head.mode == "RGBA"
        assert loaded_head.size[0] >= 90  # auto-trim shrinks slightly due to erosion

        # Verify bounds reflect the tightened position (auto-trim moves x/y inward)
        hb = layers_data["bounds"]["head"]
        assert hb["x"] >= 100 and hb["y"] >= 100, f"Head bounds origin unexpected: {hb}"
        assert hb["width"] >= 90 and hb["height"] >= 90, f"Head bounds size unexpected: {hb}"
        
        # --- Auto-trim transparent padding test ---
        # Create a 200x200 transparent canvas with a 20x20 opaque red square at (90, 80)
        loose_img = Image.new("RGBA", (400, 400), (0, 0, 0, 0))
        loose_pixels = loose_img.load()
        for px in range(90, 110):
            for py in range(80, 100):
                loose_pixels[px, py] = (255, 0, 0, 255)

        # Draw a loose box (50,50,200,200) around the tight opaque content at (90-110, 80-100)
        loose_regions = {"test_part": {"x": 50, "y": 50, "width": 200, "height": 200}}
        loose_data = cut_layers(loose_img, loose_regions)

        tight_layer = loose_data["layers"]["test_part"]
        tight_bounds = loose_data["bounds"]["test_part"]

        # Layer image should be tightened to exactly 20x20 (the red square)
        assert tight_layer.size == (20, 20), (
            f"Expected auto-trimmed size (20, 20), got {tight_layer.size}"
        )
        # Bounds should reflect the absolute position of the tight content
        assert tight_bounds == {"x": 90, "y": 80, "width": 20, "height": 20}, (
            f"Expected tight bounds {{x:90, y:80, w:20, h:20}}, got {tight_bounds}"
        )
        print("✓ Auto-trim transparent padding verified")
        
        # Create avatar.json structure
        avatar_json = {
            "layers": [
                {
                    "name": name,
                    "file": f"layers/{name}.png",
                    "z_order": idx,
                    "pivot": {"x": 0.5, "y": 0.5},
                    "bounds": layers_data["bounds"][name],
                }
                for idx, name in enumerate(layers_data["layers"].keys())
            ]
        }
        
        # Verify JSON is valid
        json_str = json.dumps(avatar_json, indent=2)
        parsed = json.loads(json_str)
        assert len(parsed["layers"]) == 2, "Should have 2 layers"
        assert parsed["layers"][0]["name"] in ["head", "body"]
        assert "pivot" in parsed["layers"][0]
        assert "bounds" in parsed["layers"][0]
        
        print("✓ Smoke test passed: layer cutting, RGBA PNGs, and avatar.json structure verified")
        
    finally:
        # Clean up temp files
        shutil.rmtree(temp_dir)


if __name__ == "__main__":
    test_layer_cutting()

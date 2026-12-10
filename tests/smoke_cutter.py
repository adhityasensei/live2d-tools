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
        
        assert head_layer.size == (100, 100), f"Head layer size mismatch: {head_layer.size}"
        assert body_layer.size == (100, 100), f"Body layer size mismatch: {body_layer.size}"
        assert head_layer.mode == "RGBA", "Layer must be RGBA"
        assert body_layer.mode == "RGBA", "Layer must be RGBA"
        
        # Save and verify PNG format
        head_path = os.path.join(temp_dir, "head.png")
        head_layer.save(head_path, format="PNG")
        assert os.path.exists(head_path), "Head layer PNG not saved"
        
        # Verify saved image can be loaded
        loaded_head = Image.open(head_path)
        assert loaded_head.mode == "RGBA"
        assert loaded_head.size == (100, 100)
        
        # Verify bounds
        assert layers_data["bounds"]["head"] == {"x": 100, "y": 100, "width": 100, "height": 100}
        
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

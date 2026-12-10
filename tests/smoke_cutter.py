"""
Smoke test for Goal 1: Layer cutting and avatar.json generation.
"""
import os
import json
import tempfile
import shutil
from PIL import Image
from app.cutter import remove_background, cut_layers, detect_regions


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


def test_detect_regions():
    """Test auto-detect: multi-row sprite sheet with close eye pair merge."""
    # Create a 600x900 transparent sheet with 3 rows of parts
    img = Image.new("RGBA", (600, 900), (0, 0, 0, 0))
    pixels = img.load()
    
    # Row 1 (y=50-150): 3 parts at x=50, 250, 450
    # head, body, hips
    for x in range(50, 150):
        for y in range(50, 150):
            pixels[x, y] = (255, 0, 0, 255)
    for x in range(250, 350):
        for y in range(50, 150):
            pixels[x, y] = (0, 255, 0, 255)
    for x in range(450, 550):
        for y in range(50, 150):
            pixels[x, y] = (0, 0, 255, 255)
    
    # Row 2 (y=300-400): 2 parts at x=100, 400
    # arm_l, arm_r
    for x in range(100, 200):
        for y in range(300, 400):
            pixels[x, y] = (255, 255, 0, 255)
    for x in range(400, 500):
        for y in range(300, 400):
            pixels[x, y] = (255, 0, 255, 255)
    
    # Row 3 (y=600-700): close eye pair at x=150,200 (should merge into 1)
    # Left eye
    for x in range(150, 180):
        for y in range(600, 650):
            pixels[x, y] = (128, 128, 128, 255)
    # Right eye (10px gap, should merge into ~70px wide box = 11.7% of 600px)
    for x in range(190, 220):
        for y in range(600, 650):
            pixels[x, y] = (128, 128, 128, 255)
    
    regions = detect_regions(img)
    
    # Should detect 6 regions (3 + 2 + 1_merged)
    assert len(regions) == 6, f"Expected 6 regions, got {len(regions)}"
    
    # Check row 1 order: head, body, hips (left-to-right)
    assert regions[0]['name'] == 'head'
    assert regions[1]['name'] == 'body'
    assert regions[2]['name'] == 'hips'
    
    # Row 1 should be top-to-bottom before row 2
    assert regions[0]['y'] < 200, "Row 1 should be in upper third"
    assert regions[3]['y'] > 250, "Row 2 should be in middle third"
    
    # Check that row 2 is sorted left-to-right
    assert regions[3]['x'] < regions[4]['x'], "Row 2 should be left-to-right"
    
    # Check that eyes merged (row 3 should have 1 region, not 2)
    row3_regions = [r for r in regions if r['y'] > 550]
    assert len(row3_regions) == 1, f"Eyes should merge into 1 box, got {len(row3_regions)}"
    
    # Verify merged eye box spans both eyes (allow 1-2px error from downscale+upscale)
    eye_box = row3_regions[0]
    assert eye_box['x'] <= 152, f"Merged eye box should start at or before 152, got {eye_box['x']}"
    assert eye_box['x'] + eye_box['width'] >= 218, (
        f"Merged eye box should end at or after 218, got {eye_box['x'] + eye_box['width']}"
    )
    
    # Verify all regions have required fields
    for r in regions:
        assert 'name' in r
        assert 'x' in r
        assert 'y' in r
        assert 'width' in r
        assert 'height' in r
        assert r['width'] > 0
        assert r['height'] > 0
    
    print("✓ detect_regions test passed: 3-row order, left-to-right, eye merge verified")


def test_detect_thin_strokes():
    """Test that thin strokes (eyes_closed, mouth_closed) are not filtered out."""
    # Create a 800x600 transparent sheet with thin strokes + normal parts
    img = Image.new("RGBA", (800, 600), (0, 0, 0, 0))
    pixels = img.load()
    
    # Normal part: head at (100, 50) with 80x80 size
    for x in range(100, 180):
        for y in range(50, 130):
            pixels[x, y] = (255, 100, 100, 255)
    
    # Thin stroke 1: eyes_closed (horizontal line, 2px tall, 60px wide at y=250)
    # Left eye
    for x in range(100, 130):
        for y in range(250, 252):
            pixels[x, y] = (50, 50, 50, 255)
    # Right eye (15px gap, should merge with 0.06*width threshold)
    for x in range(145, 175):
        for y in range(250, 252):
            pixels[x, y] = (50, 50, 50, 255)
    
    # Thin stroke 2: mouth_closed (curved thin smile, 3px tall, 40px wide at y=300)
    for x in range(120, 160):
        for y in range(300, 303):
            pixels[x, y] = (200, 50, 50, 255)
    
    # Another normal part: body at (400, 150)
    for x in range(400, 480):
        for y in range(150, 230):
            pixels[x, y] = (100, 200, 100, 255)
    
    regions = detect_regions(img)
    
    # Should detect 4 regions: head, eyes_closed (merged), mouth_closed, body
    assert len(regions) >= 3, f"Expected at least 3 regions (including thin strokes), got {len(regions)}"
    
    # Find the thin stroke regions
    thin_regions = [r for r in regions if r['height'] <= 10]
    assert len(thin_regions) >= 2, (
        f"Expected at least 2 thin stroke regions (eyes_closed, mouth_closed), got {len(thin_regions)}"
    )
    
    # Verify merged eyes_closed spans both left and right eyes
    eyes_region = [r for r in regions if 240 <= r['y'] <= 260]
    assert len(eyes_region) == 1, f"Eyes should merge into 1 box, got {len(eyes_region)}"
    
    eyes_box = eyes_region[0]
    assert eyes_box['width'] >= 70, (
        f"Merged eyes should span ~75px (100-175), got width={eyes_box['width']}"
    )
    
    # Verify mouth_closed is detected
    mouth_region = [r for r in regions if 295 <= r['y'] <= 310]
    assert len(mouth_region) == 1, f"Mouth should be detected as 1 box, got {len(mouth_region)}"
    
    mouth_box = mouth_region[0]
    assert mouth_box['height'] <= 10, (
        f"Mouth should be thin (<=10px tall), got height={mouth_box['height']}"
    )
    assert mouth_box['width'] >= 35, (
        f"Mouth should span ~40px wide, got width={mouth_box['width']}"
    )
    
    print("✓ detect_thin_strokes test passed: eyes_closed & mouth_closed preserved, eyes merged")


if __name__ == "__main__":
    test_layer_cutting()
    test_detect_regions()
    test_detect_thin_strokes()

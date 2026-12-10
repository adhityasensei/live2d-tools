"""
Smoke test for Goal 2: Avatar schema validation and hierarchy checking.
"""
import json
from app.rig import create_avatar_json, validate_avatar_schema, DEFAULT_HIERARCHY


def test_avatar_schema():
    """Test avatar.json schema generation and validation."""
    
    # Create avatar from bounds
    bounds = {
        "body": {"x": 100, "y": 200, "width": 200, "height": 300},
        "head": {"x": 150, "y": 50, "width": 100, "height": 100},
        "eyes_open": {"x": 160, "y": 70, "width": 80, "height": 30},
        "eyes_closed": {"x": 160, "y": 70, "width": 80, "height": 30},
        "hair_front": {"x": 140, "y": 40, "width": 120, "height": 80},
    }
    
    avatar_json = create_avatar_json(bounds)
    
    # Verify structure
    assert "layers" in avatar_json, "Missing 'layers' key"
    assert "motion" in avatar_json, "Missing 'motion' key"
    
    # Verify layers
    layers = avatar_json["layers"]
    assert len(layers) == 5, f"Expected 5 layers, got {len(layers)}"
    
    layer_ids = {layer["id"] for layer in layers}
    assert "body" in layer_ids
    assert "head" in layer_ids
    assert "eyes_open" in layer_ids
    
    # Verify required fields
    for layer in layers:
        assert "id" in layer
        assert "file" in layer
        assert "zIndex" in layer
        assert "x" in layer
        assert "y" in layer
        assert "width" in layer
        assert "height" in layer
        assert "pivotX" in layer
        assert "pivotY" in layer
        assert "parent" in layer
        assert "visible" in layer
        
        # Verify pivot is normalized
        assert 0 <= layer["pivotX"] <= 1
        assert 0 <= layer["pivotY"] <= 1
    
    # Verify hierarchy
    head_layer = next(l for l in layers if l["id"] == "head")
    assert head_layer["parent"] == "body", "Head should be parented to body"
    
    eyes_layer = next(l for l in layers if l["id"] == "eyes_open")
    assert eyes_layer["parent"] == "head", "Eyes should be parented to head"
    
    # Verify motion parameters
    motion = avatar_json["motion"]
    assert "breathAmp" in motion
    assert "breathSpeed" in motion
    assert "headSwayDeg" in motion
    assert "blinkIntervalSec" in motion
    assert "hairLag" in motion
    
    # Validate schema
    valid, error = validate_avatar_schema(avatar_json)
    assert valid, f"Schema validation failed: {error}"
    
    print("✓ Avatar schema structure verified")


def test_no_parent_cycles():
    """Test that parent cycles are detected."""
    
    # Create valid avatar
    bounds = {
        "body": {"x": 0, "y": 0, "width": 100, "height": 100},
        "head": {"x": 0, "y": 0, "width": 50, "height": 50},
    }
    avatar = create_avatar_json(bounds)
    
    valid, error = validate_avatar_schema(avatar)
    assert valid, f"Valid avatar rejected: {error}"
    
    # Create cycle: head -> body -> head
    avatar["layers"][0]["parent"] = "head"  # body -> head
    avatar["layers"][1]["parent"] = "body"  # head -> body
    
    valid, error = validate_avatar_schema(avatar)
    assert not valid, "Cycle should be detected"
    assert "cycle" in error.lower(), f"Expected cycle error, got: {error}"
    
    print("✓ Parent cycle detection verified")


def test_default_hierarchy():
    """Test default hierarchy matches humanoid structure."""
    
    # Verify body is root
    assert DEFAULT_HIERARCHY["body"] is None, "Body should be root (no parent)"
    
    # Verify head is child of body
    assert DEFAULT_HIERARCHY["head"] == "body", "Head should be child of body"
    
    # Verify facial features are children of head
    assert DEFAULT_HIERARCHY["eyes_open"] == "head"
    assert DEFAULT_HIERARCHY["eyes_closed"] == "head"
    assert DEFAULT_HIERARCHY["mouth_open"] == "head"
    assert DEFAULT_HIERARCHY["mouth_closed"] == "head"
    assert DEFAULT_HIERARCHY["hair_front"] == "head"
    assert DEFAULT_HIERARCHY["hair_back"] == "head"
    
    # Verify arms are children of body
    assert DEFAULT_HIERARCHY["arm_l"] == "body"
    assert DEFAULT_HIERARCHY["arm_r"] == "body"
    
    print("✓ Default hierarchy verified")


def test_json_serialization():
    """Test that avatar.json can be serialized and deserialized."""
    
    bounds = {
        "body": {"x": 0, "y": 0, "width": 100, "height": 100},
        "head": {"x": 0, "y": 0, "width": 50, "height": 50},
    }
    
    avatar = create_avatar_json(bounds)
    
    # Serialize
    json_str = json.dumps(avatar, indent=2)
    
    # Deserialize
    parsed = json.loads(json_str)
    
    # Verify
    assert parsed["layers"] == avatar["layers"]
    assert parsed["motion"] == avatar["motion"]
    
    print("✓ JSON serialization verified")


def test_auto_assemble_snap_positions():
    """Test that auto_assemble_humanoid snaps child layers to updated parent positions."""
    from app.rig import auto_assemble_humanoid
    
    # Create layers with arbitrary positions
    layers = [
        {"id": "body", "x": 0, "y": 0, "width": 100, "height": 150, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "head", "x": 999, "y": 999, "width": 60, "height": 70, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "hair_front", "x": 999, "y": 999, "width": 65, "height": 50, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "eyes_open", "x": 999, "y": 999, "width": 50, "height": 15, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "hips", "x": 999, "y": 999, "width": 90, "height": 40, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "thigh_l", "x": 999, "y": 999, "width": 35, "height": 60, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "thigh_r", "x": 999, "y": 999, "width": 35, "height": 60, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "leg_l", "x": 999, "y": 999, "width": 30, "height": 70, "pivotX": 0.5, "pivotY": 0.5},
        {"id": "leg_r", "x": 999, "y": 999, "width": 30, "height": 70, "pivotX": 0.5, "pivotY": 0.5},
    ]
    
    assembled = auto_assemble_humanoid(layers)
    by_id = {l["id"]: l for l in assembled}
    
    # Verify body is positioned
    body = by_id["body"]
    assert body["x"] != 0 or body["y"] != 0, "Body should be repositioned"
    
    # Verify head snaps to body (not stale 999)
    head = by_id["head"]
    assert head["x"] != 999, "Head should snap to body, not remain at 999"
    assert head["y"] != 999, "Head should snap to body, not remain at 999"
    
    # Verify hair_front snaps to updated head position
    hair_front = by_id["hair_front"]
    head_center_x = head["x"] + head["width"] / 2
    expected_hair_x = head_center_x - hair_front["width"] / 2
    assert abs(hair_front["x"] - expected_hair_x) < 1, "hair_front should snap to head center"
    assert hair_front["y"] < head["y"], "hair_front should be above head"
    
    # Verify eyes_open snaps to updated head position
    eyes = by_id["eyes_open"]
    expected_eyes_x = head_center_x - eyes["width"] / 2
    assert abs(eyes["x"] - expected_eyes_x) < 1, "eyes should snap to head center"
    assert eyes["y"] > head["y"], "eyes should be below head top"
    
    # Verify hips snaps to body
    hips = by_id["hips"]
    assert hips["x"] != 999, "Hips should snap to body, not remain at 999"
    
    # Verify thighs snap to updated hips position
    thigh_l = by_id["thigh_l"]
    thigh_r = by_id["thigh_r"]
    assert thigh_l["x"] != 999, "thigh_l should snap to hips, not remain at 999"
    assert thigh_r["x"] != 999, "thigh_r should snap to hips, not remain at 999"
    hips_bottom = hips["y"] + hips["height"]
    assert thigh_l["y"] > hips["y"], "thigh_l should be below hips top"
    assert thigh_r["y"] > hips["y"], "thigh_r should be below hips top"
    
    # Verify legs snap to updated thigh positions (pass 4)
    leg_l = by_id["leg_l"]
    leg_r = by_id["leg_r"]
    assert leg_l["x"] != 999, "leg_l should snap to thigh_l, not remain at 999"
    assert leg_r["x"] != 999, "leg_r should snap to thigh_r, not remain at 999"
    # Legs should align with their thighs
    thigh_l_center_x = thigh_l["x"] + thigh_l["width"] / 2
    expected_leg_l_x = thigh_l_center_x - leg_l["width"] / 2
    assert abs(leg_l["x"] - expected_leg_l_x) < 1, "leg_l should center on thigh_l"
    assert leg_l["y"] > thigh_l["y"], "leg_l should be below thigh_l"
    
    print("✓ Auto-assemble snap positions verified (4-pass hierarchy)")


def test_auto_assemble_zindex_order():
    """Test that auto_assemble_humanoid enforces correct zIndex values and returns sorted layers."""
    from app.rig import auto_assemble_humanoid

    layers = [
        {"id": "body",       "x": 0, "y": 0, "width": 100, "height": 150, "pivotX": 0.5, "pivotY": 0.5, "zIndex": 99},
        {"id": "head",       "x": 0, "y": 0, "width": 60,  "height": 70,  "pivotX": 0.5, "pivotY": 0.5, "zIndex": 99},
        {"id": "eyes_open",  "x": 0, "y": 0, "width": 40,  "height": 15,  "pivotX": 0.5, "pivotY": 0.5, "zIndex": 99},
        {"id": "arm_l",      "x": 0, "y": 0, "width": 30,  "height": 80,  "pivotX": 0.5, "pivotY": 0.5, "zIndex": 99},
        {"id": "hair_front", "x": 0, "y": 0, "width": 65,  "height": 50,  "pivotX": 0.5, "pivotY": 0.5, "zIndex": 99},
    ]

    assembled = auto_assemble_humanoid(layers)
    by_id = {l["id"]: l for l in assembled}

    assert by_id["arm_l"]["zIndex"] == 6,        f"arm_l zIndex should be 6, got {by_id['arm_l']['zIndex']}"
    assert by_id["body"]["zIndex"] == 8,         f"body zIndex should be 8, got {by_id['body']['zIndex']}"
    assert by_id["head"]["zIndex"] == 9,         f"head zIndex should be 9, got {by_id['head']['zIndex']}"
    assert by_id["eyes_open"]["zIndex"] == 10,   f"eyes_open zIndex should be 10, got {by_id['eyes_open']['zIndex']}"
    assert by_id["hair_front"]["zIndex"] == 12,  f"hair_front zIndex should be 12, got {by_id['hair_front']['zIndex']}"

    # Verify the returned list is sorted ascending by zIndex
    z_values = [l["zIndex"] for l in assembled]
    assert z_values == sorted(z_values), f"Returned layers not sorted by zIndex: {z_values}"

    # Spot-check the critical ordering: arm_l < body < head < eyes_open < hair_front
    assert by_id["arm_l"]["zIndex"] < by_id["body"]["zIndex"]
    assert by_id["body"]["zIndex"] < by_id["head"]["zIndex"]
    assert by_id["head"]["zIndex"] < by_id["eyes_open"]["zIndex"]
    assert by_id["eyes_open"]["zIndex"] < by_id["hair_front"]["zIndex"]

    print("✓ auto_assemble_humanoid zIndex order verified (arm_l < body < head < eyes_open < hair_front)")


if __name__ == "__main__":
    test_avatar_schema()
    test_no_parent_cycles()
    test_default_hierarchy()
    test_json_serialization()
    test_auto_assemble_snap_positions()
    test_auto_assemble_zindex_order()
    print("\n✅ All Goal 2 smoke tests passed")

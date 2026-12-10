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


if __name__ == "__main__":
    test_avatar_schema()
    test_no_parent_cycles()
    test_default_hierarchy()
    test_json_serialization()
    print("\n✅ All Goal 2 smoke tests passed")

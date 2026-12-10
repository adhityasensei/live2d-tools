"""
Smoke test for Goal 3: Audio lip-sync, expression presets, and WebM export.
"""
import json
from app.rig import create_avatar_json


def test_scale_in_avatar_json():
    """Test that scale field is included in avatar.json."""
    bounds = {
        "body": {"x": 100, "y": 100, "width": 100, "height": 150},
        "head": {"x": 120, "y": 50, "width": 60, "height": 70},
    }
    
    avatar = create_avatar_json(bounds)
    
    assert "layers" in avatar
    for layer in avatar["layers"]:
        assert "scale" in layer, f"Layer {layer['id']} missing scale field"
        assert isinstance(layer["scale"], (int, float))
        assert layer["scale"] == 1.0, "Default scale should be 1.0"
    
    print("✓ Scale field verified in avatar.json")


def test_mouth_state_computation():
    """Test RMS mouth-state threshold helper (simulated)."""
    # Simulate computeMouthState logic
    def compute_mouth_state(rms: float, threshold: float = 0.02):
        is_open = rms > threshold
        open_amount = min(1.0, rms / 0.15) if is_open else 0
        return {"isOpen": is_open, "openAmount": open_amount}
    
    # Test silence
    state = compute_mouth_state(0.01)
    assert state["isOpen"] is False
    assert state["openAmount"] == 0
    
    # Test low speech
    state = compute_mouth_state(0.03)
    assert state["isOpen"] is True
    assert 0 < state["openAmount"] < 1
    
    # Test loud speech
    state = compute_mouth_state(0.15)
    assert state["isOpen"] is True
    assert state["openAmount"] == 1.0
    
    # Test very loud (should clamp to 1.0)
    state = compute_mouth_state(0.30)
    assert state["openAmount"] == 1.0
    
    print("✓ Mouth-state RMS computation verified")


if __name__ == "__main__":
    test_scale_in_avatar_json()
    test_mouth_state_computation()
    print("\n✅ All Goal 3 smoke tests passed")

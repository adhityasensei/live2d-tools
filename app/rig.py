"""
Avatar rig schema and hierarchy utilities for Goal 2.
"""
from typing import Dict, List, Any, Optional


# Default parent-child hierarchy for humanoid avatars
DEFAULT_HIERARCHY = {
    "body": None,
    "hips": "body",
    "leg_l": "hips",
    "leg_r": "hips",
    "head": "body",
    "hair_back": "head",
    "hair_front": "head",
    "eyes_open": "head",
    "eyes_closed": "head",
    "mouth_closed": "head",
    "mouth_open": "head",
    "arm_l": "body",
    "arm_r": "body",
}

# Default motion parameters
DEFAULT_MOTION = {
    "breathAmp": 0.015,
    "breathSpeed": 2.0,
    "headSwayDeg": 2.5,
    "blinkIntervalSec": 3.5,
    "hairLag": 0.15,
}


def create_avatar_json(bounds: Dict[str, Dict[str, int]]) -> Dict[str, Any]:
    """
    Create avatar.json with Goal 2 schema from layer bounds.
    Normalizes layer positions to fit in viewport.
    
    Args:
        bounds: Dict mapping layer names to {x, y, width, height}
    
    Returns:
        Complete avatar.json dict with layers and motion config
    """
    if not bounds:
        return {"layers": [], "motion": DEFAULT_MOTION.copy()}
    
    layers = []
    
    # Find bounding box of all layers to normalize positions
    min_x = min(region["x"] for region in bounds.values())
    min_y = min(region["y"] for region in bounds.values())
    max_x = max(region["x"] + region["width"] for region in bounds.values())
    max_y = max(region["y"] + region["height"] for region in bounds.values())
    
    total_width = max_x - min_x
    total_height = max_y - min_y
    
    # Target canvas dimensions
    canvas_width = 800
    canvas_height = 800
    
    # Calculate scale to fit in viewport with padding
    scale = min(canvas_width / total_width, canvas_height / total_height) * 0.8
    
    # Calculate offset to center in canvas
    offset_x = (canvas_width - total_width * scale) / 2
    offset_y = (canvas_height - total_height * scale) / 2
    
    # Sort layers by z-order based on typical rendering order
    z_order_map = {
        "hair_back": 0,
        "hips": 1,
        "leg_l": 2,
        "leg_r": 3,
        "body": 4,
        "arm_l": 5,
        "arm_r": 6,
        "head": 7,
        "eyes_closed": 8,
        "eyes_open": 8,
        "mouth_closed": 9,
        "mouth_open": 9,
        "hair_front": 10,
    }
    
    for name, region in bounds.items():
        z_index = z_order_map.get(name, 10)
        parent = DEFAULT_HIERARCHY.get(name, None)
        
        # Default visibility: eyes_closed and mouth_open start hidden
        visible = name not in ["eyes_closed", "mouth_open"]
        
        # Normalize position
        normalized_x = (region["x"] - min_x) * scale + offset_x
        normalized_y = (region["y"] - min_y) * scale + offset_y
        normalized_width = region["width"] * scale
        normalized_height = region["height"] * scale
        
        layer = {
            "id": name,
            "file": f"layers/{name}.png",
            "zIndex": z_index,
            "x": int(normalized_x),
            "y": int(normalized_y),
            "width": int(normalized_width),
            "height": int(normalized_height),
            "pivotX": 0.5,
            "pivotY": 0.5,
            "parent": parent,
            "visible": visible,
        }
        layers.append(layer)
    
    # Sort by zIndex
    layers.sort(key=lambda l: l["zIndex"])
    
    return {
        "layers": layers,
        "motion": DEFAULT_MOTION.copy(),
    }


def validate_avatar_schema(avatar: Dict[str, Any]) -> tuple[bool, Optional[str]]:
    """
    Validate avatar.json schema and check for parent cycles.
    
    Returns:
        (valid, error_message) tuple
    """
    if "layers" not in avatar:
        return False, "Missing 'layers' key"
    
    if "motion" not in avatar:
        return False, "Missing 'motion' key"
    
    layers = avatar["layers"]
    if not isinstance(layers, list):
        return False, "'layers' must be a list"
    
    # Check required layer fields
    required_fields = ["id", "file", "zIndex", "x", "y", "width", "height", "pivotX", "pivotY", "parent", "visible"]
    layer_ids = set()
    
    for layer in layers:
        for field in required_fields:
            if field not in layer:
                return False, f"Layer missing required field: {field}"
        
        layer_ids.add(layer["id"])
    
    # Check for parent cycles
    for layer in layers:
        visited = set()
        current = layer["id"]
        
        while current is not None:
            if current in visited:
                return False, f"Parent cycle detected involving layer: {current}"
            visited.add(current)
            
            # Find parent
            parent_id = None
            for l in layers:
                if l["id"] == current:
                    parent_id = l["parent"]
                    break
            
            if parent_id and parent_id not in layer_ids:
                return False, f"Layer {current} has invalid parent: {parent_id}"
            
            current = parent_id
    
    # Check motion parameters
    motion = avatar["motion"]
    required_motion = ["breathAmp", "breathSpeed", "headSwayDeg", "blinkIntervalSec", "hairLag"]
    for param in required_motion:
        if param not in motion:
            return False, f"Motion missing required parameter: {param}"
    
    return True, None


def auto_assemble_humanoid(layers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Auto-assemble standard humanoid layers relative to body with sensible defaults.
    
    Args:
        layers: List of layer dicts with id, x, y, width, height, pivotX, pivotY
    
    Returns:
        Updated layers list with assembled positions and pivots
    """
    # Find body layer as anchor
    body = next((l for l in layers if l["id"] == "body"), None)
    if not body:
        return layers  # Can't assemble without body
    
    # Center body in canvas
    canvas_center_x = 400
    canvas_center_y = 400
    body["x"] = canvas_center_x - body["width"] / 2
    body["y"] = canvas_center_y - body["height"] / 2
    body["pivotX"] = 0.5
    body["pivotY"] = 0.5
    
    body_top = body["y"]
    body_bottom = body["y"] + body["height"]
    body_left = body["x"]
    body_right = body["x"] + body["width"]
    body_center_x = body["x"] + body["width"] / 2
    
    for layer in layers:
        lid = layer["id"]
        
        if lid == "body":
            continue
        
        # Head: centered above body
        if lid == "head":
            layer["x"] = body_center_x - layer["width"] / 2
            layer["y"] = body_top - layer["height"] * 0.9  # slight overlap
            layer["pivotX"] = 0.5
            layer["pivotY"] = 1.0  # pivot at neck (bottom)
        
        # Hair: aligned to head
        elif lid in ["hair_front", "hair_back"]:
            head = next((l for l in layers if l["id"] == "head"), None)
            if head:
                layer["x"] = head["x"] + head["width"] / 2 - layer["width"] / 2
                layer["y"] = head["y"] - layer["height"] * 0.3  # top of head
                layer["pivotX"] = 0.5
                layer["pivotY"] = 0.0  # pivot at top
        
        # Hips: below body
        elif lid == "hips":
            layer["x"] = body_center_x - layer["width"] / 2
            layer["y"] = body_bottom - layer["height"] * 0.2  # slight overlap
            layer["pivotX"] = 0.5
            layer["pivotY"] = 0.0  # pivot at top
        
        # Legs: under hips
        elif lid in ["leg_l", "leg_r"]:
            hips = next((l for l in layers if l["id"] == "hips"), None)
            if hips:
                offset = layer["width"] * 0.3
                if lid == "leg_l":
                    layer["x"] = hips["x"] + hips["width"] / 2 - offset - layer["width"]
                else:
                    layer["x"] = hips["x"] + hips["width"] / 2 + offset
                layer["y"] = hips["y"] + hips["height"]
                layer["pivotX"] = 0.5
                layer["pivotY"] = 0.0  # pivot at top
        
        # Arms: at body shoulders
        elif lid in ["arm_l", "arm_r"]:
            shoulder_y = body_top + body["height"] * 0.15
            if lid == "arm_l":
                layer["x"] = body_left - layer["width"] * 0.7
            else:
                layer["x"] = body_right - layer["width"] * 0.3
            layer["y"] = shoulder_y
            layer["pivotX"] = 0.5
            layer["pivotY"] = 0.0  # pivot at top (shoulder)
        
        # Eyes/mouth: centered on head
        elif lid in ["eyes_open", "eyes_closed", "mouth_open", "mouth_closed"]:
            head = next((l for l in layers if l["id"] == "head"), None)
            if head:
                layer["x"] = head["x"] + head["width"] / 2 - layer["width"] / 2
                if "eyes" in lid:
                    layer["y"] = head["y"] + head["height"] * 0.35
                else:  # mouth
                    layer["y"] = head["y"] + head["height"] * 0.65
                layer["pivotX"] = 0.5
                layer["pivotY"] = 0.5
    
    return layers

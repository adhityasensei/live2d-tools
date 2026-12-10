"""
Avatar rig schema and hierarchy utilities for Goal 2.
"""
from typing import Dict, List, Any, Optional


# Default parent-child hierarchy for humanoid avatars
DEFAULT_HIERARCHY = {
    "body": None,
    "hips": "body",
    "thigh_l": "hips",
    "thigh_r": "hips",
    "leg_l": "thigh_l",
    "leg_r": "thigh_r",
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
    
    # Sort layers by z-order based on typical rendering order.
    # arms (6/7) must be below body (8) so shoulder caps tuck behind torso;
    # eyes (10) and mouth (11) must be above head (9) so face features render in front.
    z_order_map = ASSEMBLE_Z_ORDER
    
    for name, region in bounds.items():
        z_index = z_order_map.get(name, 12)
        parent = DEFAULT_HIERARCHY.get(name, None)
        # Fall back to hips if leg_l/leg_r has no thigh_l/thigh_r in this avatar
        if parent and parent not in bounds:
            parent = DEFAULT_HIERARCHY.get(parent, None)
            if parent and parent not in bounds:
                parent = None
        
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
            "scale": 1.0,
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



# Canonical z-order enforced by both create_avatar_json and auto_assemble_humanoid.
# arms (6/7) < body (8) so shoulder caps sit behind torso;
# eyes (10) and mouth (11) > head (9) so face features render in front.
# thighs (3/4) < hips (5) so thighs tuck behind hips/shorts;
# legs (1/2) < thighs (3/4) so lower legs tuck behind thighs.
ASSEMBLE_Z_ORDER = {
    "hair_back": 0,
    "leg_l": 1,
    "leg_r": 2,
    "thigh_l": 3,
    "thigh_r": 4,
    "hips": 5,
    "arm_l": 6,
    "arm_r": 7,
    "body": 8,
    "head": 9,
    "eyes_closed": 10,
    "eyes_open": 10,
    "mouth_closed": 11,
    "mouth_open": 11,
    "hair_front": 12,
}


def auto_assemble_humanoid(layers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Auto-assemble standard humanoid layers in strict parent-before-child order
    so children always snap to their parent's updated position.
    Enforces canonical zIndex values and returns layers sorted ascending by zIndex.
    """
    by_id = {l["id"]: l for l in layers}
    body = by_id.get("body")
    if not body:
        return layers  # Can't assemble without body

    # Pass 1: anchor body upper-center so full body + thighs + legs fit inside 800x800
    body["x"] = 400 - body["width"] / 2
    body["y"] = 240 - body["height"] / 2
    body["pivotX"] = 0.5
    body["pivotY"] = 0.5

    body_top = body["y"]
    body_bottom = body["y"] + body["height"]
    body_left = body["x"]
    body_right = body["x"] + body["width"]
    body_center_x = body["x"] + body["width"] / 2

    # Pass 2: direct children of body (head, hips, arms)
    head = by_id.get("head")
    if head:
        head["x"] = body_center_x - head["width"] / 2
        # Tuck neck cleanly: 80 % of head height sits above body top
        head["y"] = body_top - head["height"] * 0.80
        head["pivotX"] = 0.5
        head["pivotY"] = 1.0

    hips = by_id.get("hips")
    if hips:
        hips["x"] = body_center_x - hips["width"] / 2
        hips["y"] = body_bottom - hips["height"] * 0.2
        hips["pivotX"] = 0.5
        hips["pivotY"] = 0.0

    shoulder_y = body_top + body["height"] * 0.14
    for side in ("l", "r"):
        arm = by_id.get(f"arm_{side}")
        if arm:
            # Shoulder caps: 0.62/0.38 gives a flush overlap without crowding the waist
            arm["x"] = (body_left - arm["width"] * 0.62) if side == "l" else (body_right - arm["width"] * 0.38)
            arm["y"] = shoulder_y
            arm["pivotX"] = 0.5
            arm["pivotY"] = 0.0

    # Pass 3: children of updated head & hips (hair, eyes, mouth, thighs)
    if head:
        head_cx = head["x"] + head["width"] / 2
        for lid in ("hair_front", "hair_back"):
            hair = by_id.get(lid)
            if hair:
                hair["x"] = head_cx - hair["width"] / 2
                hair["y"] = head["y"] - hair["height"] * 0.06
                hair["pivotX"] = 0.5
                hair["pivotY"] = 0.0
        for lid in ("eyes_open", "eyes_closed", "mouth_open", "mouth_closed"):
            feat = by_id.get(lid)
            if feat:
                feat["pivotX"] = 0.5
                feat["pivotY"] = 0.5
                if "eyes" in lid:
                    # Cap oversized eye sprites to 68 % of head width and center
                    if feat["width"] > head["width"] * 0.72:
                        feat["scale"] = round((head["width"] * 0.68) / feat["width"], 2)
                    feat["x"] = head_cx - feat["width"] / 2
                    feat["y"] = head["y"] + head["height"] * 0.35
                else:
                    # Cap oversized mouth sprites to 35 % of head width
                    if feat["width"] > head["width"] * 0.35:
                        feat["scale"] = round((head["width"] * 0.35) / feat["width"], 2)
                    feat["x"] = head_cx - feat["width"] / 2
                    feat["y"] = head["y"] + head["height"] * 0.73

    hip_anchor = hips or body
    hip_cx = hip_anchor["x"] + hip_anchor["width"] / 2
    hip_bottom = hip_anchor["y"] + hip_anchor["height"]
    for side in ("l", "r"):
        thigh = by_id.get(f"thigh_{side}")
        if thigh:
            gap = hip_anchor["width"] * 0.02
            thigh["x"] = (hip_cx - gap - thigh["width"]) if side == "l" else (hip_cx + gap)
            thigh["y"] = hip_bottom - thigh["height"] * 0.28
            thigh["pivotX"] = 0.5
            thigh["pivotY"] = 0.0

    # Pass 4: lower legs anchored to updated thighs (or hips if no thighs)
    for side in ("l", "r"):
        leg = by_id.get(f"leg_{side}")
        if leg:
            thigh = by_id.get(f"thigh_{side}")
            if thigh:
                leg["x"] = thigh["x"] + thigh["width"] / 2 - leg["width"] / 2
                leg["y"] = thigh["y"] + thigh["height"] * 0.9
            else:
                gap = hip_anchor["width"] * 0.05
                leg["x"] = (hip_cx - gap - leg["width"]) if side == "l" else (hip_cx + gap)
                leg["y"] = hip_bottom - leg["height"] * 0.1
            leg["pivotX"] = 0.5
            leg["pivotY"] = 0.0

    # Pass 5: enforce canonical zIndex on every layer so the renderer
    # always draws in the correct order regardless of prior state.
    for layer in layers:
        layer["zIndex"] = ASSEMBLE_Z_ORDER.get(layer["id"], 12)

    return sorted(layers, key=lambda l: l["zIndex"])

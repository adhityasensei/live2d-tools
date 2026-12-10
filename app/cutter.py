"""
Image processing utilities for background removal and layer cutting.
"""
from PIL import Image, ImageFilter
import numpy as np
from typing import Dict, Tuple, List
from collections import deque


def remove_background(img: Image.Image, tolerance: int = 30) -> Image.Image:
    """
    Remove solid-color background via flood-fill from image corners with edge defringe.
    Handles magenta (#FF00FF) chroma-key with purple anti-aliasing halos.
    
    Args:
        img: PIL Image in RGBA mode
        tolerance: Color distance threshold for background removal (0-255)
    
    Returns:
        RGBA image with background removed and defringed edges
    """
    img = img.convert("RGBA")
    data = np.array(img, dtype=np.float32)
    h, w = data.shape[:2]
    
    # Sample inset corners (avoids 1-3px outer frame/border pixels) and take median
    pad = min(4, h // 10, w // 10)
    corners = np.array([
        data[pad, pad, :3],
        data[pad, w - 1 - pad, :3],
        data[h - 1 - pad, pad, :3],
        data[h - 1 - pad, w - 1 - pad, :3],
    ])
    bg_color = np.median(corners, axis=0)
    
    # Check if background is magenta-dominant
    is_magenta_bg = (bg_color[0] > bg_color[1] + 40 and 
                     bg_color[2] > bg_color[1] + 40)
    
    # Create mask: pixels within tolerance of bg_color become transparent
    diff = np.abs(data[:, :, :3] - bg_color)
    mask = np.all(diff <= tolerance, axis=2)
    
    # Set alpha to 0 where mask is True
    data[:, :, 3] = np.where(mask, 0, data[:, :, 3])
    
    # (a) Alpha erosion: strip outer 1px anti-aliased ring
    result_img = Image.fromarray(data.astype(np.uint8), mode="RGBA")
    alpha_channel = result_img.split()[3]
    eroded_alpha = alpha_channel.filter(ImageFilter.MinFilter(3))
    result_img.putalpha(eroded_alpha)
    data = np.array(result_img, dtype=np.float32)
    
    # (b) Magenta despill on remaining boundary pixels
    if is_magenta_bg:
        alpha_mask = data[:, :, 3] > 0
        transparent_mask = data[:, :, 3] == 0
        
        # Find boundary pixels (opaque adjacent to transparent)
        dilated = transparent_mask.copy()
        for dy in [-1, 0, 1]:
            for dx in [-1, 0, 1]:
                if dy == 0 and dx == 0:
                    continue
                shifted = np.roll(np.roll(transparent_mask, dy, axis=0), dx, axis=1)
                dilated = dilated | shifted
        
        boundary_mask = alpha_mask & dilated
        
        # Detect magenta spill: min(r, b) > g + 20
        r, g, b = data[:, :, 0], data[:, :, 1], data[:, :, 2]
        magenta_spill = np.minimum(r, b) > (g + 20)
        
        despill_mask = boundary_mask & magenta_spill
        
        # Despill by clamping r and b toward g
        if np.any(despill_mask):
            # Clamp r and b to not exceed g by more than 20
            data[:, :, 0] = np.where(despill_mask, np.minimum(r, g + 20), r)
            data[:, :, 2] = np.where(despill_mask, np.minimum(b, g + 20), b)
    
    # Clamp to valid range
    data = np.clip(data, 0, 255)
    
    return Image.fromarray(data.astype(np.uint8), mode="RGBA")


def cut_layers(
    img: Image.Image,
    regions: Dict[str, Dict[str, int]]
) -> Dict[str, any]:
    """
    Cut named regions from an image into separate layer images.
    
    Args:
        img: PIL Image in RGBA mode
        regions: Dict mapping layer names to {x, y, width, height} bounds
    
    Returns:
        Dict with 'layers' (name -> PIL Image) and 'bounds' (name -> dict)
    """
    img = img.convert("RGBA")
    layers = {}
    bounds = {}
    
    for name, region in regions.items():
        x = region["x"]
        y = region["y"]
        w = region["width"]
        h = region["height"]
        
        # Crop region
        layer_img = img.crop((x, y, x + w, y + h))

        # Auto-trim: tighten to the non-transparent bounding box so loose
        # user-drawn boxes around organic parts (hair, arms, eyes) produce
        # zero-margin output images.
        bbox = layer_img.getbbox()  # returns (bx0, by0, bx1, by1) or None
        if bbox is not None:
            bx0, by0, bx1, by1 = bbox
            layer_img = layer_img.crop(bbox)
            x = x + bx0
            y = y + by0
            w = bx1 - bx0
            h = by1 - by0

        layers[name] = layer_img
        bounds[name] = {"x": x, "y": y, "width": w, "height": h}
    
    return {
        "layers": layers,
        "bounds": bounds,
    }


def detect_regions(img: Image.Image) -> List[Dict[str, any]]:
    """
    Auto-detect sprite parts via connected-component analysis on alpha channel.
    
    Args:
        img: PIL Image in RGBA mode (transparent sprite sheet)
    
    Returns:
        List of detected regions with 'name' and 'x', 'y', 'width', 'height'
        in 3-row order: ['head', 'body', 'hips', 'arm_l', 'arm_r', 'thigh_l', 
        'thigh_r', 'leg_l', 'leg_r', 'hair_front', 'hair_back', 'eyes_open', 
        'eyes_closed', 'mouth_closed', 'mouth_open']
    """
    img = img.convert("RGBA")
    orig_w, orig_h = img.size
    
    # Downscale ~2x for speed (keep aspect ratio, preserves thin strokes)
    scale = 2
    small_w = max(1, orig_w // scale)
    small_h = max(1, orig_h // scale)
    small_img = img.resize((small_w, small_h), Image.NEAREST)
    
    # Extract alpha channel as binary mask (threshold at 128)
    alpha = np.array(small_img.split()[3])
    mask = (alpha > 128).astype(np.uint8)
    
    # BFS connected-component labeling
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    components = []
    
    def bfs(start_y: int, start_x: int) -> List[Tuple[int, int]]:
        """BFS flood-fill to find one connected component."""
        pixels = []
        queue = deque([(start_y, start_x)])
        visited[start_y, start_x] = True
        
        while queue:
            y, x = queue.popleft()
            pixels.append((y, x))
            
            # 4-connectivity
            for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w:
                    if mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        queue.append((ny, nx))
        
        return pixels
    
    # Find all components
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not visited[y, x]:
                comp_pixels = bfs(y, x)
                if comp_pixels:
                    components.append(comp_pixels)
    
    # Filter out noise speckles (< 0.002% of full image area, ~10 pixels at 2x)
    min_area = max(10, int(0.00002 * orig_h * orig_w / (scale * scale)))
    components = [c for c in components if len(c) >= min_area]
    
    # Convert components to bounding boxes (in downscaled coords)
    boxes = []
    for comp in components:
        ys = [p[0] for p in comp]
        xs = [p[1] for p in comp]
        boxes.append({
            'x': min(xs),
            'y': min(ys),
            'x2': max(xs) + 1,
            'y2': max(ys) + 1,
        })
    
    # Merge closely spaced small facial fragments (eyes, eyebrows, mouth)
    # Allow merging small/short horizontal boxes (height < 0.08, width < 0.14)
    # with other small/short boxes when horizontally overlapping and vertically close
    merge_v_thresh = int(0.05 * small_h)  # vertical proximity threshold
    merge_h_thresh = int(0.042 * small_w)  # horizontal proximity threshold
    small_part_h = int(0.08 * small_h)  # max height for "short" parts (eyes, eyebrows, mouth)
    max_short_w = int(0.14 * small_w)  # max width for merged short horizontal parts
    
    merged = []
    used = set()
    
    for i, box1 in enumerate(boxes):
        if i in used:
            continue
        
        # Start a merged group with box1
        merged_box = box1.copy()
        group = [i]
        
        # Find all boxes to merge with this one
        changed = True
        while changed:
            changed = False
            for j, box2 in enumerate(boxes):
                if j in used or j in group:
                    continue
                
                # Calculate dimensions
                box1_w = merged_box['x2'] - merged_box['x']
                box1_h = merged_box['y2'] - merged_box['y']
                box2_w = box2['x2'] - box2['x']
                box2_h = box2['y2'] - box2['y']
                
                # Only merge if BOTH boxes are short (height < 0.08) and not too wide (width < 0.14)
                # This allows eyebrows (wide horizontal bar) to merge with eyes (small boxes)
                both_short = (box1_h < small_part_h and box2_h < small_part_h and
                             box1_w < max_short_w and box2_w < max_short_w)
                
                if not both_short:
                    continue
                
                # Check vertical overlap or proximity (looser for eyebrow-to-eye)
                v_overlap = not (merged_box['y2'] < box2['y'] or box2['y2'] < merged_box['y'])
                v_close = (abs(merged_box['y'] - box2['y2']) <= merge_v_thresh or
                          abs(box2['y'] - merged_box['y2']) <= merge_v_thresh)
                
                # Check horizontal overlap (not just proximity)
                # Boxes overlap horizontally if they share any x-coordinate range
                h_overlap = not (merged_box['x2'] < box2['x'] or box2['x2'] < merged_box['x'])
                # Or are within proximity threshold
                h_close = (abs(merged_box['x'] - box2['x2']) <= merge_h_thresh or
                          abs(box2['x'] - merged_box['x2']) <= merge_h_thresh)
                
                # Check that merged dimensions stay within limits
                new_x = min(merged_box['x'], box2['x'])
                new_x2 = max(merged_box['x2'], box2['x2'])
                new_width = new_x2 - new_x
                
                if (v_overlap or v_close) and (h_overlap or h_close) and new_width < max_short_w:
                    # Merge box2 into merged_box
                    merged_box['x'] = new_x
                    merged_box['y'] = min(merged_box['y'], box2['y'])
                    merged_box['x2'] = new_x2
                    merged_box['y2'] = max(merged_box['y2'], box2['y2'])
                    group.append(j)
                    changed = True
        
        for idx in group:
            used.add(idx)
        merged.append(merged_box)
    
    # Group into horizontal rows (boxes whose vertical centers are within 0.12*height)
    row_thresh = int(0.12 * small_h)
    
    rows: List[List[Dict]] = []
    for box in merged:
        box['cy'] = (box['y'] + box['y2']) // 2
        
        # Find existing row that fits
        placed = False
        for row in rows:
            row_cy = sum(b['cy'] for b in row) // len(row)
            if abs(box['cy'] - row_cy) <= row_thresh:
                row.append(box)
                placed = True
                break
        
        if not placed:
            rows.append([box])
    
    # Sort rows by vertical center (top to bottom)
    rows.sort(key=lambda r: sum(b['cy'] for b in r) // len(r))
    
    # Sort boxes within each row by x (left to right)
    for row in rows:
        row.sort(key=lambda b: b['x'])
    
    # Flatten rows into ordered list
    ordered_boxes = []
    for row in rows:
        ordered_boxes.extend(row)
    
    # Assign default names based on detected part count
    # 10-Part Standing (Seamless): head, body(full), arm_l, arm_r, hair_front, hair_back, eyes_open, eyes_closed, mouth_closed, mouth_open
    # 15-Part Full Body: head, body, hips, arm_l, arm_r, thigh_l, thigh_r, leg_l, leg_r, hair_front, hair_back, eyes_open, eyes_closed, mouth_closed, mouth_open
    if len(ordered_boxes) == 10:
        default_names = [
            'head', 'body',
            'arm_l', 'arm_r',
            'hair_front', 'hair_back', 'eyes_open', 'eyes_closed', 'mouth_closed', 'mouth_open'
        ]
    else:
        default_names = [
            'head', 'body', 'hips',
            'arm_l', 'arm_r', 'thigh_l', 'thigh_r', 'leg_l', 'leg_r',
            'hair_front', 'hair_back', 'eyes_open', 'eyes_closed', 'mouth_closed', 'mouth_open'
        ]
    
    # Scale boxes back to full image coordinates
    regions = []
    for idx, box in enumerate(ordered_boxes):
        name = default_names[idx] if idx < len(default_names) else f'part_{idx + 1}'
        
        regions.append({
            'name': name,
            'x': box['x'] * scale,
            'y': box['y'] * scale,
            'width': (box['x2'] - box['x']) * scale,
            'height': (box['y2'] - box['y']) * scale,
        })
    
    return regions

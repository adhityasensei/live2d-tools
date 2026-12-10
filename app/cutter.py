"""
Image processing utilities for background removal and layer cutting.
"""
from PIL import Image, ImageFilter
import numpy as np
from typing import Dict, Tuple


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

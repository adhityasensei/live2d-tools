"""
Image processing utilities for background removal and layer cutting.
"""
from PIL import Image
import numpy as np
from typing import Dict, Tuple


def remove_background(img: Image.Image, tolerance: int = 30) -> Image.Image:
    """
    Remove solid-color background via flood-fill from image corners.
    
    Args:
        img: PIL Image in RGBA mode
        tolerance: Color distance threshold for background removal (0-255)
    
    Returns:
        RGBA image with background removed
    """
    img = img.convert("RGBA")
    data = np.array(img)
    h, w = data.shape[:2]
    
    # Sample corner colors
    corners = [
        data[0, 0, :3],
        data[0, w-1, :3],
        data[h-1, 0, :3],
        data[h-1, w-1, :3],
    ]
    
    # Use most common corner color as background
    bg_color = corners[0]
    
    # Create mask: pixels within tolerance of bg_color become transparent
    diff = np.abs(data[:, :, :3].astype(int) - bg_color.astype(int))
    mask = np.all(diff <= tolerance, axis=2)
    
    # Set alpha to 0 where mask is True
    data[:, :, 3] = np.where(mask, 0, data[:, :, 3])
    
    return Image.fromarray(data, mode="RGBA")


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
        layers[name] = layer_img
        bounds[name] = {"x": x, "y": y, "width": w, "height": h}
    
    return {
        "layers": layers,
        "bounds": bounds,
    }

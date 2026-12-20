#!/usr/bin/env python3
"""
Generates crisp anti-aliased PNG icons for Gear AI Hub (16, 32, 48, 128)
using only the Python standard library (4x supersampling + zlib/struct PNG writer).
"""

import math
import os
import struct
import zlib


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def sdf_rounded_box(px, py, bx, by, r):
    dx = abs(px) - bx + r
    dy = abs(py) - by + r
    outside = math.hypot(max(dx, 0.0), max(dy, 0.0))
    inside = min(max(dx, dy), 0.0)
    return outside + inside - r


def sdf_gear(px, py, inner_r, outer_r, tooth_count, tooth_half_angle, hole_r):
    r = math.hypot(px, py)
    ang = math.atan2(py, px)
    sector = 2.0 * math.pi / tooth_count
    # Distance to nearest tooth center angle
    a = ((ang + sector * 0.5) % sector) - sector * 0.5
    # Trapezoidal tooth profile
    t_blend = smoothstep(tooth_half_angle + 0.09, tooth_half_angle - 0.06, abs(a))
    target_r = lerp(inner_r, outer_r, t_blend)
    outer_dist = r - target_r
    inner_dist = hole_r - r
    return max(outer_dist, inner_dist)


def render_pixel(nx, ny):
    """Render normalized coordinate in [-1, 1] x [-1, 1] returning (r, g, b, a) in 0..1."""
    # Squircle background
    bg_d = sdf_rounded_box(nx, ny, 0.92, 0.92, 0.34)
    if bg_d > 0.025:
        return (0.0, 0.0, 0.0, 0.0)

    bg_alpha = 1.0 - smoothstep(-0.015, 0.02, bg_d)

    # Diagonal obsidian-to-indigo background gradient
    grad_t = clamp((nx + ny + 1.84) / 3.68)
    r = lerp(0.055, 0.035, grad_t)
    g = lerp(0.075, 0.050, grad_t)
    b = lerp(0.140, 0.105, grad_t)

    # Soft cyan top-left ambient glow
    glow_tl = math.exp(-((nx + 0.42) ** 2 + (ny + 0.42) ** 2) * 1.65)
    r = lerp(r, 0.07, glow_tl * 0.40)
    g = lerp(g, 0.65, glow_tl * 0.30)
    b = lerp(b, 0.95, glow_tl * 0.42)

    # Soft violet bottom-right ambient glow
    glow_br = math.exp(-((nx - 0.45) ** 2 + (ny - 0.45) ** 2) * 1.75)
    r = lerp(r, 0.48, glow_br * 0.38)
    g = lerp(g, 0.25, glow_br * 0.28)
    b = lerp(b, 0.96, glow_br * 0.42)

    # Subtle outer bevel border
    border_band = 1.0 - smoothstep(0.0, 0.038, abs(bg_d + 0.024))
    br_t = clamp((nx - ny + 1.5) / 3.0)
    r = lerp(r, lerp(0.28, 0.56, br_t), border_band * 0.55)
    g = lerp(g, lerp(0.84, 0.48, br_t), border_band * 0.50)
    b = lerp(b, lerp(0.99, 0.99, br_t), border_band * 0.60)

    # Slight rotation for dynamic precision feel
    ca = math.cos(math.pi / 8.0)
    sa = math.sin(math.pi / 8.0)
    gx = nx * ca - ny * sa
    gy = nx * sa + ny * ca

    # Gear halo glow
    rad = math.hypot(nx, ny)
    halo = math.exp(-((rad - 0.48) ** 2) * 10.0)
    r = clamp(r + 0.06 * halo)
    g = clamp(g + 0.22 * halo)
    b = clamp(b + 0.34 * halo)

    # Precision 8-tooth gear
    gear_d = sdf_gear(gx, gy, inner_r=0.45, outer_r=0.61, tooth_count=8, tooth_half_angle=0.19, hole_r=0.25)
    gear_mask = 1.0 - smoothstep(-0.015, 0.018, gear_d)
    if gear_mask > 0.0:
        gt = clamp((nx + ny * 0.8 + 0.7) / 1.4)
        gr = lerp(0.14, 0.47, gt)
        gg = lerp(0.85, 0.42, gt)
        gb = lerp(0.99, 0.99, gt)
        # Subtle specular bevel on upper edge
        bevel = clamp(1.0 - max(gear_d + 0.06, 0.0) * 6.0) * clamp((-ny + 0.2) * 0.55)
        gr = clamp(gr + 0.28 * bevel)
        gg = clamp(gg + 0.28 * bevel)
        gb = clamp(gb + 0.28 * bevel)
        r = lerp(r, gr, gear_mask)
        g = lerp(g, gg, gear_mask)
        b = lerp(b, gb, gear_mask)

    # Central 4-point AI spark inside the gear hub
    ax = abs(nx)
    ay = abs(ny)
    # Diamond-concave star distance
    star_v = (ax ** 0.55) + (ay ** 0.55)
    star_mask = 1.0 - smoothstep(0.37, 0.415, star_v)
    if star_mask > 0.0:
        r = lerp(r, 0.96, star_mask)
        g = lerp(g, 0.99, star_mask)
        b = lerp(b, 1.00, star_mask)

    # Tiny cyan center dot inside star for extra depth at larger sizes
    core_mask = 1.0 - smoothstep(0.045, 0.075, rad)
    if core_mask > 0.0:
        r = lerp(r, 0.55, core_mask * 0.35)
        g = lerp(g, 0.92, core_mask * 0.35)
        b = lerp(b, 1.00, core_mask * 0.35)

    return (clamp(r), clamp(g), clamp(b), bg_alpha)


def write_png(path, width, height, rgba_bytes):
    def chunk(tag, data):
        c = tag + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def generate_icon(size, out_path):
    ss = 3 if size >= 48 else 4
    buf = bytearray(size * size * 4)
    idx = 0
    inv = 1.0 / (ss * ss)
    for y in range(size):
        for x in range(size):
            ar = ag = ab = aa = 0.0
            for sy in range(ss):
                ny = ((y + (sy + 0.5) / ss) / size) * 2.0 - 1.0
                for sx in range(ss):
                    nx = ((x + (sx + 0.5) / ss) / size) * 2.0 - 1.0
                    cr, cg, cb, ca = render_pixel(nx, ny)
                    ar += cr * ca
                    ag += cg * ca
                    ab += cb * ca
                    aa += ca
            aa *= inv
            if aa > 0.0001:
                rr = ar * inv / aa
                gg = ag * inv / aa
                bb = ab * inv / aa
            else:
                rr = gg = bb = 0.0
            buf[idx] = int(clamp(rr) * 255.0 + 0.5)
            buf[idx + 1] = int(clamp(gg) * 255.0 + 0.5)
            buf[idx + 2] = int(clamp(bb) * 255.0 + 0.5)
            buf[idx + 3] = int(clamp(aa) * 255.0 + 0.5)
            idx += 4
    write_png(out_path, size, size, buf)
    print(f"Generated {out_path} ({size}x{size}, {os.path.getsize(out_path)} bytes)")


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    icons_dir = os.path.join(root, "icons")
    os.makedirs(icons_dir, exist_ok=True)
    for sz in (16, 32, 48, 128):
        generate_icon(sz, os.path.join(icons_dir, f"icon{sz}.png"))


if __name__ == "__main__":
    main()

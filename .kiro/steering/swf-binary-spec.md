# SWF Binary Format Reference Notes

- **Units:** 1 pixel = 20 twips (`TWIPS_PER_PIXEL = 20`). Stage `RECT`, shape deltas, and `MATRIX` translation fields are stored in twips.
- **Header:** 3-byte signature (`FWS` uncompressed, `CWS` zlib compressed from byte 8 onward, `ZWS` LZMA compressed from byte 12 onward), 1-byte version, 4-byte little-endian uncompressed `fileLength`.
- **Bitfields:** SWF bit-packed structures (`RECT`, `MATRIX`, `CXFORM`, `SHAPE`) pack bits MSB-first within each byte, while multi-byte integer fields (`UI16`, `UI32`, `SI16`) are little-endian and byte-aligned.
- **Shape Edge Normalization:** SWF shapes may define both `fillStyle0` (left fill) and `fillStyle1` (right fill) per edge. When converting to SVG/Canvas subpaths, reverse `fillStyle0` edges so contour winding joins cleanly, then stitch contiguous endpoint chains into closed polygons/curves.
- **AVM1 ActionScript:** Actions with code `< 0x80` have no length field (1 byte). Actions with code `>= 0x80` are followed by a `UI16` little-endian byte length. Code `0x00` marks `End`.

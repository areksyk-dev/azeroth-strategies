# Westfall and Duskwood atlas artwork

This pack contains transparent, lossless WebP engravings ready to place on the parchment atlas. Westfall has 20 landmark engravings and seven reusable terrain motifs. Duskwood has 11 landmark engravings and four terrain motifs.

Use [manifest.json](manifest.json) to match each landmark to the existing settlement ID, subregion and coordinates in the continent campaign. Crossroads are represented by the road geometry.

For a landmark, start with `suggested_map_width` and calculate the height using the original aspect ratio. Put the fractional `anchor` in the bitmap on `world_position`. Keep labels separate so each atlas can place them around roads and neighboring landmarks. For an SVG served as an image, embed the WebP bytes as a data URL so the browser can render the art inside the atlas.

Use the terrain motifs repeatedly at different scales and with small rotations. The dry fields, gullies and coastal cliffs suit Westfall. The gnarled woodland, wet reeds, briars and lantern suit Duskwood. The suggested terrain widths are a starting point for the composition.

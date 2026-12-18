Tex Lantern sprite assets
=========================
master/   Original transparent 1254 x 1254 PNGs.
32px/     32 x 32 transparent PNGs.
64px/     64 x 64 transparent PNGs (recommended source for 32 CSS px).
toolbar/  Transparent monochrome lantern PNGs + currentColor SVG.
preview.png: Actual 32/64 pixel renders on light and dark UI backgrounds.
The dark preview of the monochrome image uses a white stroke to demonstrate
theme adaptation; use toolbar/lantern.svg with currentColor in the plugin.

Animation states:
01-step-a      Waiting for AI, left foot raised
02-step-b      Waiting for AI, right foot raised
03-jump        New sentence / response ready
04-lantern-glow Space, seated and brighter lantern
05-run-a       Enter, front limb extended
06-run-b       Enter, hind foot pushing off
07-sleep       Escape, curled up, lantern beside rabbit
08-lantern-line Toolbar/status bar standalone generated black outline

The PNG masters have a shared square canvas and actual alpha channels.
AI-generated individual frames may exhibit small differences in contours;
preview in the actual plugin before setting animation timing. The SVG is a
separately drawn vector adaptation of the generated line icon for theme
color support. 

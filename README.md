# Eliasson · Vertical Panorama Pavilion

[Walk through Sonoma](https://jjmata.github.io/eliasson/) in a desktop browser, on a phone, or in Meta Quest Browser.

An independent open-source study of the 2022 Vertical Panorama Pavilion at The Donum Estate in California, designed by **Studio Other Spaces — Olafur Eliasson and Sebastian Behmann** with Signum Architecture as local architect. This is an unofficial interpretation and has no affiliation with the artists, studio or estate.

## Ten minutes to sunset

The last three hours of a representative August day play once at 18× speed, from about 4:50 pm to 7:50 pm. The sequence starts over on first entering VR unless you’ve already adjusted playback. It holds the last light until you replay it.

Squeeze the **right grip** on Quest, press **Space** on the canvas, or use the **Sunset** button to pause, resume or replay. Changing the hour manually pauses playback. To start in the original [daylight view](https://jjmata.github.io/eliasson/?sunset=0), add `?sunset=0` to the URL.

## Visiting

On Quest 3, open the HTTPS link directly in Meta Quest Browser and choose **Enter VR**. Stay within your physical play area. Hold either trigger to aim at the ground, then release on a white ring to teleport. Use the left stick to walk and the right stick to turn 30 degrees. X moves the sun earlier and A moves it later. Y and B cycle through the viewpoints. Exit using the browser's system controls.

On a screen, drag to look around. Walk with WASD or the arrow keys and use Shift for a faster pace. On touch devices, hold the first finger in place and slide a second one to walk. Use the viewpoints menu or keys 1–4 to visit the [garden](https://jjmata.github.io/eliasson/?view=0), [canopy](https://jjmata.github.io/eliasson/?view=1), [oculus](https://jjmata.github.io/eliasson/?view=2) and [lounge](https://jjmata.github.io/eliasson/?view=3). H hides or shows controls. R returns to the starting point. Bracket keys move the light in half-hour steps. Sound is optional.

## Building and hosting

The root is a static site. Run `python3 -m http.server 8000` in the repository and visit localhost on a development computer. Use an HTTPS origin for immersive access from a headset. No package installation, API credentials, tracking or outside asset requests are needed.

- `roof.js` constructs the 14.5 m canopy, 832 glass panels, 12 supports and intertwined steel ribs.
- `light.js` renders the glass and steel into a shared light filter on the GPU. The filter and opaque shadows are updated at staggered intervals during playback. A single interior reflection probe is captured at startup.
- `site.js` generates the clay retaining walls, hillside, furniture and collision boundaries from a floor plan in meters. `garden.js` builds the planting and wind animation.
- `walk.js` handles WebXR, room-scale poses, teleport, snap turns, desktop and touch. `sound.js` synthesizes wind and footsteps locally.
- `sunset.js` computes the sun position and playback time. Run `node --test sunset.test.mjs` with Node 22 or newer to check the timeline.
- `main.js` connects these to the viewer.

## Interpretation and references

The walks are level for comfort in VR. Seating, aperture, brick courses, approach, color ordering and relative heights are estimates based on published material. The sun approximates a summer day in Sonoma. The landscape, oak and gravel are generated visual assets. This isn't a measured scan of the estate or a physical daylight simulation.

- [Studio Other Spaces — project, plans and photography](https://www.studiootherspaces.net/project/vertical_panorama.html)
- [The Donum Estate — artistic concept](https://www.thedonumestate.com/art/artists/43/studio-other-spaces)
- [Signum Architecture — local architect](https://signumarchitecture.com/gallery/donum-estate-vertical-panorama-pavilion/)
- [Eastman — glass and dimensions](https://saflex-vanceva.eastman.com/en/architectural/gallery/vertical-panorama-pavilion)
- [Cedinox — steelwork](https://www.cedinox.es/en/publicaciones/aplicaciones/Do-you-want-to-know-more-about-The-Vertical-Panorama-Pavilion/)

Original software is distributed under the MIT license. Three.js r180 is included under its own MIT license in `vendor/LICENSE`. No rights in the underlying artwork, architecture, third-party photographs, or names are granted by the software license.

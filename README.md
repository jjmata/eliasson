# Unspoken Spaces

Four independent, open-source architectural studies for Meta Quest Browser, desktop and touch. Follow a link below or choose **Spaces** in the viewer.

| Walk | Location | What you can visit |
| --- | --- | --- |
| [Vertical Panorama Pavilion](https://jjmata.github.io/eliasson/) | Sonoma, California · 2022 | The approach, colored canopy, oculus and lounge |
| [Fjordenhus](https://jjmata.github.io/eliasson/?space=fjordenhus) | Vejle, Denmark · 2018 | The bridge, two public halls and the water court |
| [Your rainbow panorama](https://jjmata.github.io/eliasson/?space=rainbow) | Aarhus, Denmark · 2011 | The entire rooftop loop above ARoS |
| [Harpa Concert Hall](https://jjmata.github.io/eliasson/?space=harpa) | Reykjavík, Iceland · 2011 | One foyer level, the glass façade, the foot of the grand stair and the harbour window |

## Visiting on Quest

Open a link in Meta Quest Browser and choose **Enter VR**. Stay within your physical play area. The browser's system controls exit VR.

| Controller | Action |
| --- | --- |
| **Left grip** | Squeeze once to change buildings. After Harpa you return to Sonoma without leaving VR. |
| **Right grip** | Pause, resume or replay sunset |
| Y / B | Previous / next viewpoint in the current building |
| X / A | Earlier / later light |
| Left / right stick | Walk / turn by 30° |
| Either trigger | Hold to aim and release on a white ring to teleport |

## Visiting on a screen

Use **Spaces** to go straight to a building or **N** to advance. Choose **Viewpoints** or press **1–4** for a new position. The address bar follows the selected viewpoint so you can share a link. Drag to look around. Walk with WASD or the arrow keys and use Shift for a faster pace. On a touchscreen, hold the first finger in place and slide a second one to walk. H hides or shows controls. R returns to the entry viewpoint. Sound is optional.

## Ten minutes to sunset

The same three hours of light play at 18× speed in each space, starting around 4:50 pm. Switching spaces keeps the time and playback state. The first entry into VR restarts the sequence unless you have already adjusted playback. The final light holds until you replay it.

Use **Sunset**, Space on the canvas or the right grip to pause, resume or replay. Changing the time manually pauses playback. Bracket keys step by half an hour. For daylight use [Sonoma at 2:30 pm](https://jjmata.github.io/eliasson/?sunset=0) or add `&sunset=0` to any of the other three links.

## Building and hosting

The root is a static site. Run `python3 -m http.server 8000` in the repository and visit localhost on a development computer. Use an HTTPS origin for immersive access from a headset. No package installation, API credentials, tracking or outside asset requests are needed.

- `spaces.js` maps URLs to the four walks. `tour.js` loads each scene on demand and releases its graphics resources when you leave. The WebXR session and controller bindings persist across scenes.
- `fjord.js` builds the brick shells, footbridges, foyer sculptures and the harbour reflection. `rainbow.js` models the glazed ring and the city below. `harpa.js` builds the faceted wall, mirrors, landing and port. `north.js` supplies the sky and shadows for these three studies.
- `sonoma.js` assembles the pavilion. `roof.js` constructs the 14.5 m canopy, 832 glass panels, 12 supports and intertwined steel ribs.
- `light.js` renders the glass and steel into a shared light filter on the GPU. The filter and opaque shadows are updated at staggered intervals during playback. A single interior reflection probe is captured at startup.
- `site.js` generates the clay retaining walls, hillside, furniture and collision boundaries from a floor plan in meters. `garden.js` builds the planting and wind animation.
- `walk.js` handles WebXR, room-scale poses, teleport, snap turns, desktop and touch. `sound.js` synthesizes wind and footsteps locally.
- `sunset.js` computes the sun position and playback time. Run `node --test *.test.mjs` with Node 22.15+ or 24+ to check links, the timeline, geometry, movement and simulated controller input.
- `main.js` connects these to the viewer.

## Interpretation and references

The walks are unofficial interpretations with level walking surfaces for VR comfort. Geometry, materials, artwork details and surrounding cities are approximations based on published references. All four scenes share an artistic light cycle based on Sonoma in August. Sun angles and times are illustrative in Denmark and Iceland. The Sonoma landscape, oak and gravel are generated visual assets. This project is independent of the artists, studios and venues.

- [Fjordenhus](https://www.studiootherspaces.net/project/fjordenhus.html) by Olafur Eliasson and Sebastian Behmann with Studio Olafur Eliasson. The ground floor includes studies of [Meridian](https://www.fjordenhus.dk/en/meridian/) and [Fjord vortex](https://www.fjordenhus.dk/en/fjord-vortex/).
- [Your rainbow panorama](https://www.aros.dk/en/aros-collection/olafur-eliasson-your-rainbow-panorama-2011/) by Olafur Eliasson at ARoS. See also [the museum’s geometry notes](https://www.aros.dk/media/3181/kunst-matematik2.pdf).
- [Harpa façades](https://www.studiootherspaces.net/project/facades-of-harpa.html) by Olafur Eliasson and Studio Olafur Eliasson with Henning Larsen Architects, with geometry developed by Einar Thorsteinn.

### Vertical Panorama Pavilion

Studio Other Spaces (Olafur Eliasson and Sebastian Behmann) with Signum Architecture as local architect at The Donum Estate.

- [Studio Other Spaces — project, plans and photography](https://www.studiootherspaces.net/project/vertical_panorama.html)
- [The Donum Estate — artistic concept](https://www.thedonumestate.com/art/artists/43/studio-other-spaces)
- [Signum Architecture — local architect](https://signumarchitecture.com/gallery/donum-estate-vertical-panorama-pavilion/)
- [Eastman — glass and dimensions](https://saflex-vanceva.eastman.com/en/architectural/gallery/vertical-panorama-pavilion)
- [Cedinox — steelwork](https://www.cedinox.es/en/publicaciones/aplicaciones/Do-you-want-to-know-more-about-The-Vertical-Panorama-Pavilion/)

Original software is distributed under the MIT license. Three.js r180 is included under its own MIT license in `vendor/LICENSE`. No rights in the underlying artwork, architecture, third-party photographs, or names are granted by the software license.

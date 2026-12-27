// Same representative August day as the original walkthrough. Solve for the
// instant the sun's center reaches the horizon at the pavilion's latitude.
const latitude = .667, declination = .219, noon = 13.16;
const radiansPerHour = Math.PI / 12;
export const sunset = noon + Math.acos(-Math.tan(latitude) * Math.tan(declination)) / radiansPerHour;
export const startHour = sunset - 3;
export const duration = 600000;

export function sunPosition(hour, direction) {
  const a = (hour - noon) * radiansPerHour;
  const horizontal = Math.cos(declination) * Math.cos(a);
  return direction.set(
    -Math.cos(declination) * Math.sin(a),
    Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * horizontal,
    Math.sin(latitude) * horizontal - Math.cos(latitude) * Math.sin(declination)
  ).normalize();
}

// Elapsed time is independent of the rendering and locomotion frame rates.
// Suspend on loss of visibility so the viewer never misses the end of the walk.
export function sunsetWalk(autoplay = true) {
  let hour = autoplay ? startHour : 14.5;
  let playing = autoplay, anchor = null, from = hour, touched = false;
  function sample(now) {
    if (!playing) return;
    if (anchor === null) {
      anchor = now;
      from = hour;
    }
    hour = Math.min(sunset, from + (now - anchor) * 3 / duration);
    if (hour >= sunset) playing = false;
  }
  return {
    get hour() { return hour; },
    get playing() { return playing; },
    get remaining() { return Math.round((sunset - Math.max(startHour, hour)) * duration / 3); },
    sample,
    suspend() { anchor = null; },
    enterVR() {
      if (!touched && autoplay) {
        hour = startHour;
        playing = true;
      }
      touched = true;
      anchor = null;
    },
    seek(value) {
      touched = true;
      // A range input may return a rounded maximum just below sunset.
      hour = value >= sunset - 1e-6 ? sunset : Math.max(9, value);
      playing = false;
      anchor = null;
    },
    toggle() {
      touched = true;
      if (!playing && (hour < startHour || hour >= sunset)) hour = startHour;
      playing = !playing;
      anchor = null;
    }
  };
}

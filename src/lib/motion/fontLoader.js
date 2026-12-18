/**
 * Offline Google Fonts loader for Motion Studio Canvas 2D Engine.
 * Loads bundled .ttf files from ./motion-fonts/manifest.json into document.fonts
 * so Canvas text renders identically across all Windows devices.
 */

export const CURATED_GOOGLE_FONT_FAMILIES = [
  "Montserrat",
  "Bebas Neue",
  "Anton",
  "Oswald",
  "Barlow Condensed",
  "Archivo Black",
  "Outfit",
  "Cinzel",
  "Playfair Display",
  "Cormorant Garamond",
  "Fredoka",
  "Rubik",
  "Space Grotesk",
  "Plus Jakarta Sans",
  "Syne",
  "Caveat",
  "Yuji Syuku",
  "Yuji Mai",
  "Yuji Boku",
  "Kaushan Script",
  "Alex Brush",
  "Rock Salt",
  "UnifrakturMaguntia",
  "Grenze Gotisch",
  "Pirata One"
];

let loadPromise = null;

export function ensureMotionFontsLoaded() {
  if (typeof window === "undefined" || typeof FontFace === "undefined") {
    return Promise.resolve({ loaded: 0 });
  }
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const res = await fetch("./motion-fonts/manifest.json");
      if (!res.ok) return { loaded: 0 };
      const entries = await res.json();
      if (!Array.isArray(entries)) return { loaded: 0 };

      let loaded = 0;
      await Promise.all(
        entries.map(async (entry) => {
          try {
            const url = `./motion-fonts/${encodeURIComponent(entry.file)}`;
            const face = new FontFace(entry.family, `url(${url})`, {
              weight: String(entry.weight || 400),
              style: entry.style || "normal"
            });
            const loadedFace = await face.load();
            document.fonts.add(loadedFace);
            loaded++;
          } catch (_) {}
        })
      );
      await document.fonts.ready;
      if (loaded === 0) {
        loadPromise = null;
      }
      return { loaded };
    } catch (_) {
      loadPromise = null;
      return { loaded: 0 };
    }
  })();

  return loadPromise;
}

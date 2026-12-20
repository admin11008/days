import { useTheme } from '../contexts/ThemeContext'

export function WallpaperLayer() {
  const { activePreset, resolvedCustomUrl, wallpaperBlur, wallpaperDim, animateBackground, mode } =
    useTheme()

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Base preset or custom image */}
      {resolvedCustomUrl ? (
        <div
          className="absolute inset-0 scale-105 bg-cover bg-center transition-all duration-700"
          style={{
            backgroundImage: `url("${resolvedCustomUrl}")`,
            filter: wallpaperBlur > 0 ? `blur(${wallpaperBlur}px)` : undefined,
          }}
        />
      ) : (
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: activePreset.backgroundStyle,
            filter: wallpaperBlur > 0 ? `blur(${wallpaperBlur}px)` : undefined,
          }}
        />
      )}

      {/* Animated ambient aurora glow orbs for curated presets (desktop only to keep mobile scrolling silky smooth) */}
      {!resolvedCustomUrl && activePreset.glowOrbs && (
        <div className={animateBackground ? 'animate-aurora absolute inset-0 hidden lg:block' : 'absolute inset-0 hidden lg:block'}>
          {activePreset.glowOrbs.map((orb, idx) => (
            <div
              key={idx}
              className="absolute rounded-full blur-[110px]"
              style={{
                background: orb.color,
                width: orb.size,
                height: orb.size,
                top: orb.top,
                left: orb.left,
                opacity: orb.opacity,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle pattern overlays */}
      {!resolvedCustomUrl && activePreset.overlayPattern === 'stars' && (
        <div className="starfield-overlay animate-pulse-slow absolute inset-0 opacity-65" />
      )}
      {!resolvedCustomUrl && activePreset.overlayPattern === 'grid' && (
        <div className="grid-texture absolute inset-0 opacity-75" />
      )}
      {!resolvedCustomUrl && activePreset.overlayPattern === 'grid-light' && (
        <div className="grid-texture-light absolute inset-0 opacity-85" />
      )}

      {/* Adjustable dim / readability veil */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          backgroundColor:
            mode === 'dark'
              ? `rgba(4, 7, 15, ${Math.min(0.82, wallpaperDim / 100)})`
              : `rgba(255, 255, 255, ${Math.min(0.78, Math.max(0, (wallpaperDim - 10) / 100))})`,
        }}
      />
    </div>
  )
}

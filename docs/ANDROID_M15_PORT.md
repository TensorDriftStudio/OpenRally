# OpenRally Android Port — Galaxy M15 5G

## Source and preservation rules

- The canonical game remains the upstream OpenRally React + Three.js + React Three Fiber + Rapier project.
- This branch is a platform adaptation of that source. Do not replace the game with a different rally project, a prebuilt APK, or a rewritten clone.
- Keep the upstream history and MIT license notice. Audit every bundled model, texture, font, audio file, and third-party dependency separately; the repository code license does not automatically license third-party assets.
- Keep changes isolated on `android/m15-port` until parity, build, and device gates pass.

## Current Android baseline

- Capacitor Android project already exists in the source tree.
- Package ID: `com.openrally.app`.
- Android orientation: landscape.
- Minimum SDK: 24; compile/target SDK: 36.
- Gradle wrapper: 8.14.3.
- Java toolchain: 21.
- Existing touch controls, lifecycle pause/resume, Android back navigation, and mobile rendering branches are retained.

## Target-device profile

Primary validation device: Samsung Galaxy M15 5G, 6 GB RAM, Android 16, Mali GPU.

No M15 frame-rate, thermal, battery, or install result is claimed yet. Do not infer those values from Pixel test claims or desktop browser results.

## Port acceptance gates

1. Install and launch on the physical M15; verify landscape lock, safe areas, immersive UI, audio, and Android Back behavior.
2. Verify title/menu, showroom, vehicle selection, every existing stage, and each existing game mode.
3. Verify touch steering, throttle, brake, handbrake, camera, reset, pause/resume, and control cancellation after app backgrounding.
4. Run sustained sessions and record median/1% low FPS, frame-time spikes, memory trend, WebGL context losses, device temperature trend, and battery drain.
5. Start with a stable 30 FPS sustained target; evaluate 60 FPS only after thermal and frame-time evidence supports it.
6. Validate low/balanced/high quality presets and dynamic resolution on the target device; preserve visual identity and vehicle/track readability.
7. Verify offline startup and all bundled assets. Multiplayer/network-dependent modes must fail gracefully when unavailable.
8. Build a debug APK in CI, install it on device, and attach test evidence before any release claim.

## Change log

- Added a reproducible GitHub Actions gate for locked npm install, typecheck, lint, unit tests, Capacitor sync, and Android debug APK assembly.
- Added this device-specific port acceptance checklist.

## Known remaining work

- Execute CI and repair any failures it exposes.
- Inspect existing rendering, input, asset loading, and settings paths before changing runtime behavior.
- Audit third-party asset provenance and licenses.
- Run physical-device M15 QA and tune based on measurements.
- Produce and verify a release-signed package only after release signing is deliberately configured; never commit signing secrets.

# Roland VR-09 Live Studio — Webapp Design Document

**Date:** 2026-12-23  
**Target Hardware:** Roland V-Combo VR-09 (original VR-09 tone map & SysEx spec)  
**Target Devices:** iPad / iPhone (via Web MIDI Browser) and Mac / Windows (via Chrome / Edge)  
**Delivery:** Offline-first (PWA + standalone single-file HTML bundle) and Online-capable (HTTPS hosting)  
**Visual Theme:** Roland VR-09 Hardware Aesthetic (Matte Obsidian Black, Roland Crimson Red accents, Amber LCD highlights, and authentic color-coded Drawbars)

---

## 1. Intent & Why

The Roland VR-09 is a powerful gigging keyboard, but its physical interface has three major friction points during live play and rehearsal:
1. **Slow sound discovery:** Browsing hundreds of tones and 100 registrations on a tiny 2-line LCD is slow and hard to remember on stage.
2. **Hard 2-sound panel limit:** The front panel only lets you layer/split 2 live parts (Upper + Lower), even though the VR-09 hardware actually contains a 16-channel sound engine (Organ, Piano Dual, Synth, Drum, and GM2 channels).
3. **Hidden deep parameters:** Key Organ/Rotary details and the 3-partial VA Synth engine are only accessible via Roland SysEx, and existing editors (like VR Combo Editor) are dense, desktop-style, and not tailored for fast touch-based live use.

This webapp gives the player a **fast, touch-first, stage-ready companion** on iPad/iPhone to find tones quickly, recall presets instantly, tweak live controls, and layer **more than 2 sounds** simultaneously using a built-in Multi-Layer MIDI Router.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Fast sound browsing (Tone Finder):** Search by name or filter by category (Organ, Piano, E.Piano, Synth, Strings, Brass, Bass, GM2) and audition/assign tones to any layer with one tap.
- **Instant preset recall (Quick Play):** Large, touch-friendly preset pads with custom names that recall either a VR-09 Registration or a custom Multi-Layer setup in one tap.
- **Multi-Layering beyond 2 sounds (>2 layers):** Route live keybed MIDI from the VR-09 back into multiple VR-09 channels simultaneously (up to 8 layers) with per-layer tone, volume, pan, key split range, octave/transpose, velocity range, and sustain pedal routing.
- **Live tactile control:** Touch-friendly Drawbars (9 harmonic bars), Rotary Slow/Fast, Overdrive, MFX, Volume Balance, and quick Synth/Filter controls with bidirectional MIDI/SysEx sync.
- **Optional lightweight Setlist:** Keep a simple secondary Setlist view for ordering presets when needed, without making it the main workflow.
- **Offline-first & Online-capable:** Works 100% offline on stage (both via PWA Service Worker caching on desktop/Android and via a self-contained single-file HTML build that can be stored locally on iPad/iPhone if WKWebView restricts Service Workers), and can also be hosted online over HTTPS for easy access and future online conveniences (e.g., sharing/backup). All user presets persist locally in `localStorage` with JSON export/import backup.
- **VR-09 Hardware Theme:** Styled after the physical Roland VR-09 panel—matte obsidian black chassis, brushed gunmetal cards, Roland crimson red accent LEDs, warm amber LCD readout styling, and authentic color-coded harmonic drawbars (brown/white/black caps).

### Non-Goals
- **Not a DAW or audio host:** The webapp does not generate audio or host AUv3/VST plugins; all sound is produced by the Roland VR-09 hardware.
- **Not a 100% clone of every esoteric VR-09 menu:** Deep editing focuses on high-impact parameters first (Organ character, 3-Partial VA Synth essentials, FX), expandable modularly over time.
- **Not a cloud/account-based service:** No login, no backend server required.

### Anti-Goals (What would make this a failure even if it works)
- **Stuck notes during live preset switching:** Changing layers, key splits, or transposes while holding keys must never leave hanging notes on the VR-09.
- **Tiny, cramped desktop knobs:** Controls that are hard to hit on an iPad/iPhone touchscreen in dim stage lighting.
- **Double-triggering confusion:** Failing to guide the user on `MIDI In Mode 2` and `Local Control OFF` when using the Multi-Layer Router.

---

## 3. Constraints & Technical Realities

1. **iOS / iPadOS Web MIDI Limitation:**
   - Apple's WebKit (Safari and Chrome on iOS/iPadOS) does not natively implement Web MIDI API.
   - Users on iPad/iPhone will open this webapp inside a Web MIDI-enabled iOS browser (such as **Web MIDI Browser** from the App Store), which bridges iOS CoreMIDI (including SysEx) to `navigator.requestMIDIAccess({ sysex: true })`.
   - On Mac/Windows, Chrome and Edge work natively.
2. **VR-09 USB & MIDI Setup:**
   - VR-09 is USB Class-Compliant (connects directly to iPad via USB-C or Lightning-to-USB Camera Adapter).
   - Multi-layer routing requires **MIDI In Mode = 2** on the VR-09:
     - Ch 1: Piano Dual
     - Ch 2: Pedal (Organ Pedal)
     - Ch 3: Lower Part
     - Ch 4: Upper Part
     - Ch 11: Drum Part
     - Ch 5–10, 12, 14, 15: Internal GM2 Sound Generator
   - When using Multi-Layer Routing from the VR-09 keybed, **Local Control = OFF** is recommended (can also be sent via MIDI CC 122 `0` / `127` toggle from the app) so the keybed doesn't double-trigger the internal Upper/Lower parts.
3. **Roland SysEx Protocol:**
   - Standard DT1 packet: `F0 41 <dev> <modelId...> 12 <addr...> <data...> <checksum> F7`
   - Default Device ID: `0x10` (configurable in settings).
   - VR-09 Model IDs:
     - General / Keyboard Engine: `0x62`
     - VR Synth Section: `0x00 0x00 0x71`
   - Roland Checksum: `(128 - (sum(addr + data) % 128)) % 128`.
4. **Touch, Visual Theme & Screen Ergonomics:**
   - Responsive layout supporting both **iPad (landscape/portrait)** and **iPhone (portrait)** with minimum 44×44px touch targets.
   - **VR-09 Hardware Color Palette:** Deep matte black background (`#111214`), gunmetal panels (`#1C1F24`), Roland Red active states/LEDs (`#E3262E`), Warm Amber LCD display accents (`#F59E0B`), and classic B3/VR-09 drawbar cap colors (16' & 5⅓' brown, 8'/4'/2'/1' ivory white, 2⅔'/1⅗'/1⅓' matte black).
   - Screen Wake Lock API (with graceful fallback) to help keep the display awake during live sets.
5. **Offline Delivery in iOS WKWebView:**
   - Because iOS Web MIDI Browser runs on WKWebView where Service Workers can be restricted, the build pipeline outputs **both** a standard PWA (for Chrome/Edge/online HTTPS hosting) **and** a single-file offline bundle (`dist-single/vr09-studio.html` via `vite-plugin-singlefile`) that loads cleanly offline without external CDN fonts or scripts.

---

## 4. Approaches Considered

| Approach | Description | Trade-offs |
|---|---|---|
| **Approach A: Webapp (PWA) + Web MIDI Browser** *(Selected)* | Modern React + TypeScript static webapp using Web MIDI API (`sysex: true`), opened in Web MIDI Browser on iPad/iPhone and Chrome/Edge on desktop. | **Pros:** Fast iteration, instant updates, cross-platform (iPad/iPhone/Mac/PC), no Xcode or 7-day app re-signing headaches. **Cons:** Requires Web MIDI Browser app on iOS; slight JS bridge latency (typically a few ms) for MIDI Thru. |
| **Approach B: Native iOS/iPadOS App (SwiftUI + CoreMIDI)** | Native Apple app talking directly to CoreMIDI. | **Pros:** Sub-millisecond MIDI Thru latency, background execution, opens directly as an iOS app. **Cons:** iOS-only, requires Xcode + paid Apple Developer account (or 7-day re-signing), slower UI iteration. |
| **Approach C: Hybrid Capacitor + CoreMIDI Plugin** | Web UI wrapped in a native iOS shell with custom CoreMIDI bridge. | **Pros:** Shared UI codebase + native MIDI. **Cons:** Highest maintenance complexity; still inherits Xcode/signing overhead of Approach B. |

**User Decision:** **Approach A** — prioritize fast iteration, cross-device flexibility, and zero Apple signing friction while keeping the MIDI routing layer clean and low-overhead.

---

## 5. Product Design & Core Modules

### Navigation Structure (4 Primary Views + Persistent Top Bar)
- **Persistent Top Bar:**
  - MIDI Connection Status pill (Connected device name / Demo Mode toggle / Quick MIDI Setup modal + live TX/RX LED pulse)
  - Mode Badge (`Registration • Local ON` vs `Multi-Layer • Local OFF`)
  - View Tabs: `Quick Play` | `Multi-Layer` | `Tone Finder` | `Deep Edit` | `Setlist` (compact icon/tab)
  - **Quick Transpose (`-` / `0` / `+`):** High-visibility Amber LCD readout (flashes/highlights when ≠ `0` so you never forget you're transposed on the next song) + one-tap Reset to `0`.
  - **Tap Tempo:** Large `TAP` pad calculating BPM from taps and outputting MIDI Clock / Tempo sync for VR-09 Delay & MFX.
  - **PANIC button** (always reachable: sends All Notes Off CC 123 + All Sound Off CC 120 + Sustain Off CC 64 + releases all Latched notes across all 16 channels)
  - **MIDI Monitor toggle** (slide-over drawer showing live incoming/outgoing MIDI & SysEx hex logs for troubleshooting)

### Module 1: Quick Play (Default Live Screen)
- **Preset Grid:** Large touch pads (e.g., 4×2 or 4×3 on iPad, 2×4 on iPhone) showing custom-named presets. Each preset can be:
  - A **VR-09 Registration** recall (Bank 1–25, Slot 1–4 sent on configurable Control Channel, default Ch 16), OR
  - A **Custom Multi-Layer Snapshot** (optionally recalls a base VR-09 Registration first with an ~80ms settle delay, then applies all layer tones, volumes, splits, transposes, drawbar positions, and quick FX settings via a paced MIDI/SysEx queue).
- **Automatic Mode & Local Control Transition *(Builder Call)*:**
  - Recalling a **VR-09 Registration** automatically bypasses the Multi-Layer Router and sends `Local Control = ON` (CC 122 = 127).
  - Recalling a **Multi-Layer Snapshot** automatically enables the Multi-Layer Router and sends `Local Control = OFF` (CC 122 = 0).
  - A manual `Auto Local Control` toggle in MIDI Settings lets the player override this if they prefer manual control.
- **Live Layer Mixer & Tweak Strip (Bottom/Side):**
  - **Per-Layer Live Faders:** Dedicated vertical touch-friendly volume faders (CC 7, 0–127) for every active layer (e.g., Layer 1–8 or Upper/Lower), each with its layer name, channel badge, quick **Mute**, **Latch/Hold** (freeze chord on that layer while playing other layers freely), and live tabular value readout so the player can balance or swell layers in real time on stage.
  - **Master Swell Fader / Expression Routing:** Dedicated swell strip (and CC 11 Expression pedal passthrough) that only swells layers marked `Swell ON` (e.g., swell Strings/Pad into a chorus while Piano stays steady).
  - 9-Drawbar compact view (authentic downward-pull drawbar motion matching physical VR-09, with Drawbar presets like `888000000`, `888888888`, `800000008`, `848000000`)
  - Big toggle buttons: `Rotary Slow/Fast`, `Rotary Brake`, `Overdrive`, `MFX`, `Local Control ON/OFF`
  - Quick Synth knobs/sliders with `Upper / Lower` part selector: `Cutoff`, `Resonance`, `Attack`, `Release`

### Module 2: Multi-Layer MIDI Router (>2 Sounds)
- **Layer Stack (up to 8 layers):**
  - Each layer card shows:
    - **Active / Mute toggle** (instant mute without losing settings)
    - **Target VR-09 Channel** (Ch 4 Upper, Ch 3 Lower, Ch 1 Piano Dual, Ch 2 Pedal, Ch 5–10/12/14/15 GM2)
    - **Assigned Tone** (tap to jump to Tone Finder for this layer)
    - **Volume Fader (CC 7, 0–127) & Pan (CC 10):** Large touch-friendly fader per layer (synced live with the Quick Play Layer Mixer) for smooth real-time fades and swells.
    - **Key Range (Split Zone):** Low Note – High Note (e.g., `C2–B3`, `C4–C7`) with visual keyboard bar and "Tap key on VR-09 to learn" support
    - **Octave / Transpose:** `-24` to `+24` semitones (quick `-1 Oct` / `+1 Oct` buttons)
    - **Velocity Range:** Min–Max (e.g., layer strings only when playing hard, `vel > 90`)
    - **Latch / Hold Toggle:** Freezes currently held notes on this layer until re-triggered or released (great for holding a Pad/Strings drone while soloing on Piano/Organ).
    - **Voice Mode & Priority (Gentle Polyphony Guard):**
      - **Layer Priority:** `High` (never stolen, e.g., Piano/Lead), `Normal`, or `Background` (e.g., Pad/Strings).
      - **Opt-in Voice Mode:** Default `Poly (Unlimited)` so notes are never aggressively cut; optional per-layer modes: `Mono`, `Lowest Note` (Bass extraction), `Highest Note` (Melody extraction), or custom `Voice Cap`.
    - **Controller & Swell Pass-through Toggles *(Builder Call)*:** Per-layer toggles for Sustain Pedal (CC 64), Swell/Expression (CC 11), Pitch Bend, and Mod/Rotary (CC 1) (e.g., let Piano sustain while Bass does not; swell Strings without affecting Piano).
- **Gentle Polyphony Guard (Non-Aggressive Voice Management):**
  - **Same-Note Retrigger Dedup:** When re-triggering the same pitch on a layer while Sustain is held, sends a clean `Note Off` before the new `Note On` so duplicate stacked voices don't silently eat polyphony.
  - **Priority-Based Soft Ceiling:** Default soft ceiling (configurable, e.g., 84 voices, or OFF). Only when total active routed voices approach the ceiling does the router gently release the oldest **sustained (key-already-released)** note on `Background` layers first—never cutting currently held fingers and never touching `High` priority layers.
  - **Live Voice Meter:** Real-time gauge in the Multi-Layer & Quick Play views showing active routed voices with Amber/Red headroom indicators.
- **MIDI Input Source Policy *(Builder Call)*:**
  - Listens to a single configurable primary MIDI input port and channel (default: VR-09 Ch 4) so that Dual mode on the VR-09 never causes duplicate Note-On triggers. Users can also select an external MIDI controller port if desired.
- **Safe Note-Off Tracking (Critical):**
  - The router maintains an active-notes map (`inputNote -> [{ channel, outputNote }]`).
  - Whenever a layer is muted, its transpose/split changes, or a new preset is loaded while keys are held, the router sends exact `Note Off` messages for all currently sounding routed notes to prevent stuck notes.
- **Setup Helper Banner:** One-tap guide & Local Control toggle explaining VR-09 `MIDI In Mode = 2` and `Local Control = OFF`.

### Module 3: Fast Tone Finder
- **Instant Search Bar:** Type to filter tones immediately (e.g., "EP", "B3", "Brass", "Saw", "Strings").
- **Category Pills:** `All`, `Favorites`, `Organ`, `Piano`, `E.Piano`, `Synth Lead`, `Synth Pad`, `Strings`, `Brass`, `Bass`, `GM2`.
- **Target Selector & Channel-Aware Compatibility *(Builder Call)*:**
  - Targets original **Roland VR-09** tone catalog (`vr09Tones.ts`).
  - Automatically filters compatible tones for the selected target channel (e.g., GM2 tones for Ch 5–10/12/14/15, Drum kits for Ch 11, VR-09 panel tones for Upper/Lower/Piano Dual/Pedal), with an **"Unlock All"** toggle for advanced experimentation.
- **One-Tap Audition & Favorite:** Tapping a tone immediately sends its `Bank Select MSB (CC 0) + LSB (CC 32) + Program Change` (or SysEx) to the target channel; star icon pins it to Favorites.

### Module 4: Deep Edit (Modular, Expandable)
- **Part Selector *(Builder Call)*:** `Upper` / `Lower` selector for Synth and Part-level parameters.
- **Bidirectional Sync Policy *(Builder Call)*:** Passive real-time listening for incoming CC/DT1 messages whenever the player moves physical VR-09 controls, plus an on-demand **"Sync from VR-09 (RQ1)"** button (using a paced request queue with timeout) rather than blocking preset switches on hardware RQ1 replies.
- **Organ Tab:** 9 full-height touch Drawbars, Percussion (On/Off, Soft, Fast, 2nd/3rd), Vibrato/Chorus (V1–C3), Rotary (Type, Fast/Slow speed, Drive), Key Click & Leakage sliders.
- **VA Synth (3-Partial) Tab:** Partial selector (`P1`, `P2`, `P3`, `All`) with per-partial Wave, Pitch, Filter (Cutoff/Reso/Env), Amp Env (ADSR), and LFO controls via Model ID `00 00 71` SysEx.
- **Effects Tab:** Overdrive, Tone, Compressor, MFX type/depth, Delay, Reverb.

### Module 5: Optional Lightweight Setlist
- Simple reorderable list of saved presets with optional song title, key/BPM tag, and short performance note.
- Big `Prev` / `Next` buttons for stepping through songs if the user decides to use it for a gig.

### Module 6: Demo / Offline Mode & MIDI Monitor
- **Demo Mode:** Allows full interaction with Quick Play, Multi-Layer routing (including an on-screen mini test keyboard), Tone Finder, and SysEx packet generation even without a VR-09 connected.
- **MIDI Monitor:** Logs timestamped MIDI CC/PC/Note/SysEx bytes (hex) with human-readable labels so any VR-09 SysEx address can be verified live against the physical keyboard.

---

## 6. UI/UX Principles (Theory & Live Stage Practice)

Every screen and interaction is designed around established HCI/UX laws adapted for real-world stage use on iPad and iPhone:

1. **Fitts's Law & Thumb-Zone Ergonomics:**
   - High-frequency stage controls (Preset Pads, Layer Faders, Rotary Slow/Fast, Tap Tempo, PANIC) use large touch targets (≥48×48px primary, ≥44×44px minimum) with ≥8–12px spacing to prevent mis-taps in low light.
   - Touch faders and drawbars use `touch-action: none` and pointer capture so dragging a fader on iPad/iPhone never accidentally scrolls the page.
2. **Hick's Law & Progressive Disclosure:**
   - **Quick Play** stays visually calm and focused on 3 zones: Top Safety/Status Bar, Preset Pads, and Live Layer Faders/Toggles.
   - Complex configuration (key split zones, velocity windows, 3-partial VA Synth, Organ leakage/click, raw MIDI Monitor) is progressively disclosed in dedicated tabs/drawers.
3. **Hardware Mental Model & Direct Manipulation (Jakob's Law):**
   - **Drawbars pull downward** to increase level (0 at top → 8 at bottom), matching the physical Roland VR-09 / Hammond drawbar muscle memory.
   - **Mixer Faders slide upward** to increase volume (0 at bottom → 127 at top), matching standard console mixers.
   - Values render with `font-variant-numeric: tabular-nums` in Amber LCD style so digits never jump horizontally while dragging.
4. **Stage Contrast, Accessibility & Redundant Encoding:**
   - Matte Obsidian Black (`#111214`) prevents stage glare while maintaining WCAG AAA/AA text contrast (`≥7:1` for primary readouts, `≥4.5:1` for secondary labels).
   - State is never conveyed by color alone: active/muted/latched states combine LED color (Roland Red / Amber / Green), icon/badge text, and border luminance.
5. **Error Prevention & Forgiveness (Norman's Principles):**
   - **PANIC** is permanently pinned in the top bar (zero navigation required).
   - **Transpose Warning:** Non-zero transpose lights up in high-contrast Amber so the player never starts the next song in the wrong key.
   - Destructive actions (delete preset/layer/setlist) require confirmation; live performance tweaks are instant and non-destructive.

---

## 7. Architecture & Builder Calls

*(The following technical choices are proposed defaults; user may override.)*
- **Frontend Stack:** React 19 + TypeScript + Vite + Tailwind CSS, built with **dual offline outputs**: standard PWA (with Service Worker) + standalone single-file HTML bundle (`vite-plugin-singlefile`, zero external font/CDN dependencies).
- **State & Persistence:** Lightweight client store (e.g., Zustand) synced to `localStorage` with versioned schema + JSON Export/Import.
- **Core MIDI Engine (Pure TypeScript, UI-agnostic):**
  - `midiService.ts`: Web MIDI API wrapper (`sysex: true`), hot-plug device detection, input/output port selection, Demo Mode adapter.
  - `rolandSysex.ts`: Roland checksum calculator, DT1/RQ1 builder/parser for Model IDs `62H` and `00 00 71`, VR-09 parameter address registry.
  - `multiLayerRouter.ts`: Low-latency real-time Note On/Off, Sustain, Pitch Bend, Mod Wheel router with active-note tracking and stuck-note prevention.
  - `vr09Tones.ts`: Structured catalog of VR-09 panel tones + GM2 Bank/PC definitions.
- **Testing:** Unit tests (Vitest) covering Roland SysEx checksum & packet encoding/decoding, Multi-Layer Router split/transpose/velocity logic, and stuck-note-free preset switching.

---

## 8. What's Left to the Builder

- Exact Roland VR-09 Parameter Address Map byte offsets for all Deep Edit parameters (initial build ships with verified core addresses + a clean, extensible parameter map table and MIDI Monitor so any hardware-specific address can be confirmed or customized quickly against the user's VR-09).
- Exact visual palette, typography, and responsive breakpoints (must remain high-contrast dark mode with ≥44px touch targets).
- Implementation plan sequencing (recommended: MIDI/SysEx/Router core → Quick Play & Tone Finder → Multi-Layer Router UI → Deep Edit & Setlist → PWA offline polish).

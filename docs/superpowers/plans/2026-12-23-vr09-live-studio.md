# Roland VR-09 Live Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an offline-first, touch-optimized Web MIDI companion webapp for the original Roland VR-09 supporting fast Tone Finding, Quick Play Preset Pads, Per-Layer Live Faders, Multi-Layer MIDI Routing (>2 sounds with Gentle Polyphony Guard), Deep Organ/3-Partial Synth Editing, and a lightweight Setlist.

**Architecture:** Pure TypeScript MIDI/SysEx/Router core (`src/midi/`) decoupled from a Zustand persisted store (`src/store/`) and a Roland VR-09 hardware-themed React + Tailwind touch UI (`src/components/`). Dual build outputs produce a standard PWA (`dist/`) and a zero-external-dependency single-file offline HTML bundle (`dist-single/vr09-studio.html`) for reliable offline use inside iOS Web MIDI Browser.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Vitest, `vite-plugin-singlefile`, Lucide React icons.

**Spec:** [2026-12-23-vr09-webapp-design.md](file:///Users/weiserng/.gemini/antigravity/scratch/vr09-studio/docs/superpowers/specs/2026-12-23-vr09-webapp-design.md)

## Global Constraints
- Target hardware: original **Roland VR-09** (`MIDI In Mode 2`, Model IDs `0x62` and `0x00 0x00 0x71`, default Device ID `0x10`, Roland checksum `(128 - (sum % 128)) % 128`).
- Offline-first & zero external runtime assets: no CDN fonts or scripts; both `npm run build` (PWA) and `npm run build:singlefile` (`dist-single/vr09-studio.html`) must succeed cleanly.
- VR-09 Hardware Theme: Matte Obsidian `#111214`, Gunmetal `#1C1F24`, Roland Red `#E3262E`, Amber LCD `#F59E0B`, authentic drawbar caps (16'/5⅓' brown, 8'/4'/2'/1' ivory, 2⅔'/1⅗'/1⅓' matte black), `tabular-nums` on numeric readouts.
- Stage UI/UX: ≥48×48px primary touch targets, ≥44×44px minimum everywhere, `touch-action: none` with pointer capture on faders/drawbars, downward-pull drawbars (0→8), upward-drag faders (0→127), persistent Top Bar with PANIC, Quick Transpose (highlighted Amber when ≠ 0), Tap Tempo, and Mode badge.
- Gentle Polyphony Guard: default layers are `Poly (Unlimited)` with Same-Note Retrigger Dedup and a Priority-based Soft Ceiling (default 84 voices, configurable/off) that only releases oldest sustained (key-released) `Background` notes—never held fingers or `High` priority layers.

## Review Focus
- **Held-key preset/mute/transpose transition:** Changing presets, muting a layer, or changing Global/Layer Transpose while keys are physically held must send exact `Note Off` for every sounding routed note so zero stuck notes occur.
- **Same-note retrigger under Sustain:** Re-pressing the same pitch while Sustain (CC 64) is down must emit `Note Off` before the new `Note On` per layer without breaking active-note tracking.
- **Gentle Soft Ceiling boundaries:** When total active routed voices exceed the soft ceiling, only sustained (key-already-released) notes on `Background` layers are released oldest-first; currently held keys and `High` priority layers must never be cut.
- **Lowest/Highest note extraction release:** In `lowest` or `highest` voice mode, releasing the current extreme note while other chord notes remain held must cleanly re-voice the next lowest/highest held note without leaving orphan notes.
- **Single-file offline integrity:** `dist-single/vr09-studio.html` must contain zero external `http://` or `https://` `<script>`, `<link>`, or font URLs so it loads 100% offline inside iOS Web MIDI Browser.

---

### Task 1: Project Scaffolding, Dual Offline Build & VR-09 Theme Tokens

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `public/manifest.json`
- Create: `src/index.css`, `src/main.tsx`, `src/App.tsx`

**Interfaces:**
- Produces: Vite project with `npm test` (Vitest), `npm run build` (PWA), `npm run build:singlefile` (`SINGLE_FILE=true vite build` → `dist-single/vr09-studio.html`), and Tailwind CSS theme variables for Roland VR-09 hardware styling.

- [ ] **Step 1: Initialize project & install dependencies in `/Users/weiserng/.gemini/antigravity/scratch/vr09-studio`**
  Install `react`, `react-dom`, `zustand`, `lucide-react`, and devDependencies `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `vite-plugin-singlefile`.
- [ ] **Step 2: Configure `vite.config.ts` for dual PWA and single-file builds**
  When `process.env.SINGLE_FILE === 'true'`, enable `viteSingleFile()` and output to `dist-single/` with `vr09-studio.html` entry; otherwise build standard PWA to `dist/`.
- [ ] **Step 3: Create VR-09 hardware theme in `src/index.css` & PWA `public/manifest.json`**
  Define custom CSS tokens (`--vr-bg: #111214`, `--vr-panel: #1C1F24`, `--vr-border: #2C3038`, `--vr-red: #E3262E`, `--vr-amber: #F59E0B`), `tabular-nums` helper, and `touch-action: none` utility. Zero external font imports.
- [ ] **Step 4: Verify scaffold builds cleanly**
  Run: `npm run build && npm run build:singlefile`
  Expected: Both `dist/` and `dist-single/` build with 0 errors.

---

### Task 2: Roland VR-09 SysEx Protocol, Tone Catalog & MIDI Service

**Files:**
- Create: `src/midi/types.ts`
- Create: `src/midi/rolandSysex.ts`
- Create: `src/midi/vr09Tones.ts`
- Create: `src/midi/midiService.ts`
- Test: `src/midi/__tests__/rolandSysex.test.ts`
- Test: `src/midi/__tests__/vr09Tones.test.ts`

**Interfaces:**
- Produces:
  - `rolandChecksum(bytes: number[]): number`
  - `buildDT1(model: 'keyboard' | 'synth', address: number[], data: number[], deviceId?: number): Uint8Array`
  - `buildRQ1(model: 'keyboard' | 'synth', address: number[], size: number[], deviceId?: number): Uint8Array`
  - `parseRolandSysEx(msg: Uint8Array): ParsedSysEx | null`
  - `VR09_PARAMS`: structured parameter address registry (Drawbars 1–9, Rotary Slow/Fast/Brake, Overdrive, MFX, Organ Percussion/Vib-Chorus/Click/Leakage, VA Synth 3-Partial params)
  - `VR09_TONES: ToneDefinition[]`, `getCompatibleTonesForChannel(channel: number, unlockAll?: boolean): ToneDefinition[]`, `searchTones(opts: ToneSearchOptions): ToneDefinition[]`
  - `MidiService` class with Web MIDI (`sysex: true`), Demo Mode, paced SysEx queue, `sendNoteOn`, `sendNoteOff`, `sendCC`, `sendProgramChange`, `sendSysEx`, `sendLocalControl`, `sendPanicAllChannels`, and TX/RX log subscription.

- [ ] **Step 1: Write failing unit tests for Roland SysEx checksum/DT1/RQ1/parser and VR-09 Tone channel filtering**
  Test known Roland checksum values, Model ID `0x62` vs `0x00 0x00 0x71` packet framing, round-trip `parseRolandSysEx`, and `getCompatibleTonesForChannel` (Ch 5 returns GM2 only unless `unlockAll: true`; Ch 4 returns VR-09 panel tones; Ch 11 returns Drums).
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/midi/__tests__/rolandSysex.test.ts src/midi/__tests__/vr09Tones.test.ts`
  Expected: FAIL (modules not found).
- [ ] **Step 3: Implement `src/midi/types.ts`, `src/midi/rolandSysex.ts`, `src/midi/vr09Tones.ts`, and `src/midi/midiService.ts`**
  Include comprehensive original Roland VR-09 tone bank (Organ, Piano, E.Piano, Synth Lead, Synth Pad, Strings, Brass, Bass, Drums, and full 128 GM2 voices) and Web MIDI service with Demo Mode fallback.
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/midi/__tests__/rolandSysex.test.ts src/midi/__tests__/vr09Tones.test.ts`
  Expected: PASS.

---

### Task 3: Multi-Layer MIDI Router (Gentle Polyphony Guard) & Tap Tempo

**Files:**
- Create: `src/midi/multiLayerRouter.ts`
- Create: `src/midi/tapTempo.ts`
- Test: `src/midi/__tests__/multiLayerRouter.test.ts`
- Test: `src/midi/__tests__/tapTempo.test.ts`

**Interfaces:**
- Consumes: `MidiOutputSink` (`sendNoteOn`, `sendNoteOff`, `sendCC`, `sendPitchBend`), `LayerConfig` from `src/midi/types.ts`.
- Produces:
  - `MultiLayerRouter` class: `setLayers(layers)`, `setGlobalTranspose(semitones)`, `setSoftCeiling(limit | null)`, `handleIncomingMidi(data: Uint8Array)`, `triggerVirtualNote(note, velocity)`, `releaseVirtualNote(note)`, `releaseLayerLatch(layerId)`, `panic()`, `getActiveVoiceCount(): number`, `getLayerVoiceCounts(): Record<string, number>`.
  - `TapTempoEngine` class: `tap(nowMs?: number): number`, `setBpm(bpm: number)`, `startClock(sendRealtimeByte)`, `stopClock()`.

- [ ] **Step 1: Write failing unit tests covering all Review Focus failure modes**
  Pin tests for:
  1. Split key-range, velocity gate, per-layer transpose + global transpose routing across 4+ layers.
  2. Held-key preset switch / mute / transpose change sends exact `Note Off` for every sounding routed note (zero stuck notes).
  3. Same-Note Retrigger Dedup under Sustain (CC 64 = 127) emits `Note Off` before new `Note On`.
  4. Gentle Polyphony Guard Soft Ceiling: trims oldest sustained (key-released) `Background` notes first; never cuts held fingers or `High` priority layers.
  5. `lowest` and `highest` voice modes cleanly re-voice when extreme note releases while other chord notes remain held.
  6. Latch/Hold freezes notes on target layer until released or PANIC.
  7. Primary input channel filter ignores other channels (prevents Dual-mode double-triggering).
  8. Tap Tempo rolling BPM calculation & reset after timeout.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/midi/__tests__/multiLayerRouter.test.ts src/midi/__tests__/tapTempo.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/midi/multiLayerRouter.ts` and `src/midi/tapTempo.ts`**
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/midi/__tests__/multiLayerRouter.test.ts src/midi/__tests__/tapTempo.test.ts`
  Expected: PASS.

---

### Task 4: Persistent Store, Preset Recall State Machine & JSON Backup

**Files:**
- Create: `src/store/defaultPresets.ts`
- Create: `src/store/useStudioStore.ts`
- Test: `src/store/__tests__/useStudioStore.test.ts`

**Interfaces:**
- Consumes: `MidiService`, `MultiLayerRouter`, `VR09_TONES`, `buildDT1` from `src/midi/`.
- Produces: `useStudioStore` (Zustand store persisted to `localStorage` under `vr09-studio-v1`) with:
  - `recallPreset(presetId)` (Auto Local Control ON/OFF, optional base Registration with 80ms settle delay, paced layer Bank/PC/CC7/CC10/Drawbar/FX dispatch, stuck-note-safe router update)
  - Layer CRUD, live fader `setLayerVolume(layerId, vol)`, `toggleLayerMute`, `toggleLayerLatch`, `setMasterSwell(val)`
  - Drawbars, Organ/Synth/FX Deep Edit state + passive DT1/CC sync handler + on-demand `requestSyncRQ1()`
  - Setlist CRUD + `nextSong()` / `prevSong()`
  - `exportBackupJson()` / `importBackupJson(json)`

- [ ] **Step 1: Write failing unit tests for preset recall mode switching, Local Control transitions, Master Swell routing, and JSON backup round-trip**
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/store/__tests__/useStudioStore.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/store/defaultPresets.ts` and `src/store/useStudioStore.ts`**
  Include stage-ready starter presets (e.g., Worship Piano+Pad+Strings 3-Layer, Funk Split Bass+EP+Brass 4-Layer, B3 Rock Organ Registration, Ambient Synth Pad+Bell).
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/store/__tests__/useStudioStore.test.ts`
  Expected: PASS.

---

### Task 5: Touch-First Stage UI — Top Safety Bar, Quick Play & Per-Layer Fader Mixer

**Files:**
- Create: `src/hooks/useWakeLock.ts`
- Create: `src/components/TopBar.tsx`
- Create: `src/components/TouchFader.tsx`
- Create: `src/components/DrawbarBank.tsx`
- Create: `src/components/QuickPlayView.tsx`
- Create: `src/components/MidiMonitorDrawer.tsx`
- Create: `src/components/MidiSetupModal.tsx`

**Interfaces:**
- Consumes: `useStudioStore`.
- Produces: Complete Quick Play stage experience matching VR-09 hardware aesthetic, including:
  - Persistent TopBar (MIDI status + TX/RX LEDs, Mode badge, Quick Transpose with Amber warning when ≠ 0, Tap Tempo, PANIC, MIDI Monitor toggle)
  - Large touch Preset Grid (Registration + Multi-Layer Snapshots)
  - **Per-Layer Live Fader Mixer** (vertical `touch-action: none` faders, layer name, channel badge, Mute, Latch, tabular readout) + Master Swell fader
  - Compact Drawbars (authentic downward-pull 0→8) + Rotary Slow/Fast, Brake, OD, MFX, Local Control, Quick Synth (`Upper`/`Lower`)
  - MIDI Setup Modal (port picker, VR-09 MIDI In Mode 2 guide, Demo Mode mini test keyboard, JSON Backup Export/Import)

- [ ] **Step 1: Implement `useWakeLock`, `TouchFader`, and `DrawbarBank`**
  Ensure pointer capture + `touch-action: none`, authentic drawbar colors (brown/ivory/black), and ≥48px touch targets.
- [ ] **Step 2: Implement `TopBar`, `QuickPlayView`, `MidiMonitorDrawer`, and `MidiSetupModal`**
- [ ] **Step 3: Verify TypeScript compilation**
  Run: `npx tsc --noEmit`
  Expected: 0 errors.

---

### Task 6: Multi-Layer Editor, Tone Finder, Deep Edit, Setlist & Final Verification

**Files:**
- Create: `src/components/MultiLayerView.tsx`
- Create: `src/components/ToneFinderView.tsx`
- Create: `src/components/DeepEditView.tsx`
- Create: `src/components/SetlistView.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `useStudioStore`, `TouchFader`, `DrawbarBank`, `VR09_TONES`.
- Produces: Full wired application across all 5 tabs (`Quick Play`, `Multi-Layer`, `Tone Finder`, `Deep Edit`, `Setlist`).

- [ ] **Step 1: Implement `MultiLayerView.tsx`**
  Include Live Voice Meter (headroom bar with Amber/Red warning), Gentle Polyphony Guard Soft Ceiling selector, MIDI In Mode 2 helper banner, and Layer Cards (Tone picker jump, Fader, Pan, visual Key-Range Split bar + "Learn Key", Octave/Transpose, Velocity Range, Voice Mode `Poly`/`Cap`/`Mono`/`Lowest`/`Highest`, Priority `High`/`Normal`/`Background`, Latch, and Sustain/Swell/PB/Mod toggles).
- [ ] **Step 2: Implement `ToneFinderView.tsx`**
  Instant search, category pills (`All`, `Favorites`, `Organ`, `Piano`, `E.Piano`, `Synth Lead`, `Synth Pad`, `Strings`, `Brass`, `Bass`, `GM2`), target layer/part selector, channel-aware filter with `Unlock All` toggle, one-tap audition, favorite star.
- [ ] **Step 3: Implement `DeepEditView.tsx` and `SetlistView.tsx`**
  `DeepEditView`: `Upper`/`Lower` selector, `Sync from VR-09 (RQ1)` button, Organ tab (full Drawbars, Percussion, Vib/Chorus, Rotary, Click/Leakage), VA Synth 3-Partial tab (`P1`/`P2`/`P3`/`All`), Effects tab.
  `SetlistView`: reorderable lightweight gig list with song title, key/BPM, notes, big Prev/Next buttons.
- [ ] **Step 4: Wire all views in `src/App.tsx` and verify full test suite + dual offline builds**
  Run: `npx vitest run && npx tsc --noEmit && npm run build && npm run build:singlefile`
  Verify `dist-single/vr09-studio.html` contains zero external `http://` or `https://` `<script>`/`<link>` tags.
  Expected: All tests pass, 0 TS errors, both `dist/` and `dist-single/vr09-studio.html` build cleanly.

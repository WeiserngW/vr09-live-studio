import { useEffect, useState } from 'react';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { DeepEditView } from './components/DeepEditView';
import { MasterView } from './components/MasterView';
import { MidiMonitorDrawer } from './components/MidiMonitorDrawer';
import { MidiSetupModal } from './components/MidiSetupModal';
import { MultiLayerView } from './components/MultiLayerView';
import { SetlistView } from './components/SetlistView';
import { ToneFinderView } from './components/ToneFinderView';
import { TopBar, type StudioView } from './components/TopBar';
import { useStudioStore } from './store/useStudioStore';

export function App() {
  const initMidi = useStudioStore((s) => s.initMidi);

  const [activeView, setActiveView] = useState<StudioView>('master');
  const [midiMonitorOpen, setMidiMonitorOpen] = useState(false);
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [midiSetupOpen, setMidiSetupOpen] = useState(false);
  const [toneFinderTargetLayerId, setToneFinderTargetLayerId] = useState<string | null>(null);

  useEffect(() => {
    void initMidi();
  }, [initMidi]);

  const handlePickToneForLayer = (layerId: string) => {
    setToneFinderTargetLayerId(layerId);
    setActiveView('tone-finder');
  };

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[var(--vr-bg)] text-[var(--vr-text)] flex flex-col">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenMidiSetup={() => setMidiSetupOpen(true)}
        midiMonitorOpen={midiMonitorOpen}
        onToggleMidiMonitor={() => setMidiMonitorOpen((v) => !v)}
        aiAssistantOpen={aiAssistantOpen}
        onToggleAiAssistant={() => setAiAssistantOpen((v) => !v)}
      />

      <main
        className={`flex-1 min-h-0 flex flex-col ${
          activeView === 'master' ? 'overflow-hidden' : 'overflow-y-auto pb-6'
        }`}
      >
        {activeView === 'master' && (
          <MasterView onPickToneForLayer={handlePickToneForLayer} />
        )}
        {activeView === 'multi-layer' && (
          <MultiLayerView onPickToneForLayer={handlePickToneForLayer} />
        )}
        {activeView === 'tone-finder' && (
          <ToneFinderView initialTargetLayerId={toneFinderTargetLayerId} />
        )}
        {activeView === 'deep-edit' && <DeepEditView />}
        {activeView === 'setlist' && <SetlistView />}
      </main>

      <AiAssistantDrawer
        open={aiAssistantOpen}
        onClose={() => setAiAssistantOpen(false)}
      />

      <MidiMonitorDrawer
        open={midiMonitorOpen}
        onClose={() => setMidiMonitorOpen(false)}
        onOpenTestKeyboard={() => setMidiSetupOpen(true)}
      />

      <MidiSetupModal
        open={midiSetupOpen}
        onClose={() => setMidiSetupOpen(false)}
      />
    </div>
  );
}

export default App;

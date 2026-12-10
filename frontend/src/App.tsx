import { useState } from 'react';
import './App.css';
import { LayerCutter } from './LayerCutter';
import { RigEditor } from './RigEditor';
import { PromptGenerator } from './PromptGenerator';
import { Region } from './types';

type Tab = 'cutter' | 'rig' | 'prompt';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('cutter');
  const [rigRegions, setRigRegions] = useState<Region[] | undefined>();
  const [rigImageFile, setRigImageFile] = useState<File | undefined>();
  const [rigLoadId, setRigLoadId] = useState(0);

  const handleSendToRig = (regions: Region[], imageFile: File) => {
    setRigRegions([...regions]); // fresh array reference
    setRigImageFile(imageFile);
    setRigLoadId((prev) => prev + 1); // increment trigger
    setActiveTab('rig');
  };

  return (
    <div className="app">
      <header className="header">
        <h1>live2d-tools — 2.5D Rig Editor & Motion Engine</h1>
        <div className="tabs">
          <button
            className={`tab ${activeTab === 'cutter' ? 'active' : ''}`}
            onClick={() => setActiveTab('cutter')}
          >
            1. Layer Cutter
          </button>
          <button
            className={`tab ${activeTab === 'rig' ? 'active' : ''}`}
            onClick={() => setActiveTab('rig')}
          >
            2. Rig & Motion
          </button>
          <button
            className={`tab ${activeTab === 'prompt' ? 'active' : ''}`}
            onClick={() => setActiveTab('prompt')}
          >
            3. Prompt Generator
          </button>
        </div>
      </header>

      <div style={{ display: activeTab === 'cutter' ? undefined : 'none' }}>
        <LayerCutter onSendToRig={handleSendToRig} />
      </div>
      <div style={{ display: activeTab === 'rig' ? undefined : 'none' }}>
        <RigEditor initialRegions={rigRegions} initialImageFile={rigImageFile} rigLoadId={rigLoadId} />
      </div>
      <div style={{ display: activeTab === 'prompt' ? undefined : 'none' }}>
        <PromptGenerator />
      </div>
    </div>
  );
}

export default App;

import { useState } from 'react';
import './App.css';
import { LayerCutter } from './LayerCutter';
import { RigEditor } from './RigEditor';
import { Region } from './types';

type Tab = 'cutter' | 'rig';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('cutter');
  const [rigRegions, setRigRegions] = useState<Region[] | undefined>();
  const [rigImageFile, setRigImageFile] = useState<File | undefined>();

  const handleSendToRig = (regions: Region[], imageFile: File) => {
    setRigRegions(regions);
    setRigImageFile(imageFile);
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
        </div>
      </header>

      {activeTab === 'cutter' && <LayerCutter onSendToRig={handleSendToRig} />}
      {activeTab === 'rig' && <RigEditor initialRegions={rigRegions} initialImageFile={rigImageFile} />}
    </div>
  );
}

export default App;

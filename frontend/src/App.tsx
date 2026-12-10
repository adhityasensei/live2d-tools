import { useState } from 'react';
import './App.css';
import { LayerCutter } from './LayerCutter';
import { RigEditor } from './RigEditor';
import { PromptGenerator } from './PromptGenerator';
import { Region } from './types';

type Tab = 'cutter' | 'rig' | 'prompt';

/* ── Inline SVG icons ─────────────────────────────────────────────────────────
   All drawn on a 16×16 grid, stroke-only, inheriting currentColor so they
   automatically match the tab's active/inactive text colour.
──────────────────────────────────────────────────────────────────────────── */

/** Studio logo — layered diamond / frame mark */
const LogoIcon = () => (
  <svg
    width="20" height="20" viewBox="0 0 20 20"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Outer diamond */}
    <path
      d="M10 1.5 L18.5 10 L10 18.5 L1.5 10 Z"
      stroke="#6366f1" strokeWidth="1.5" fill="none" strokeLinejoin="round"
    />
    {/* Inner diamond */}
    <path
      d="M10 5.5 L14.5 10 L10 14.5 L5.5 10 Z"
      stroke="#818cf8" strokeWidth="1.2" fill="rgba(99,102,241,0.15)" strokeLinejoin="round"
    />
    {/* Centre dot */}
    <circle cx="10" cy="10" r="1.5" fill="#818cf8" />
  </svg>
);

/** Layer Cutter — stacked layers */
const CutterIcon = () => (
  <svg
    width="14" height="14" viewBox="0 0 14 14"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path d="M1 4.5 L7 2 L13 4.5 L7 7 Z"
      stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" fill="none" />
    <path d="M1 7.5 L7 10 L13 7.5"
      stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    <path d="M1 10.5 L7 13 L13 10.5"
      stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
  </svg>
);

/** Rig & Motion — figure with pivot dot + arc */
const RigIcon = () => (
  <svg
    width="14" height="14" viewBox="0 0 14 14"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Head circle */}
    <circle cx="7" cy="3" r="1.6" stroke="currentColor" strokeWidth="1.2" />
    {/* Body line */}
    <line x1="7" y1="4.6" x2="7" y2="9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    {/* Arms */}
    <line x1="3.5" y1="6.5" x2="10.5" y2="6.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    {/* Legs */}
    <line x1="7" y1="9" x2="4.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="7" y1="9" x2="9.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

/** Prompt Generator — doc with spark */
const PromptIcon = () => (
  <svg
    width="14" height="14" viewBox="0 0 14 14"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Page */}
    <path d="M2 1.5 H8.5 L12 5 V12.5 H2 Z"
      stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" fill="none" />
    {/* Dog-ear */}
    <path d="M8.5 1.5 V5 H12" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    {/* Text lines */}
    <line x1="4" y1="7" x2="9.5" y2="7" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    <line x1="4" y1="9" x2="8" y2="9" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
  </svg>
);

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('cutter');
  const [rigRegions, setRigRegions] = useState<Region[] | undefined>();
  const [rigImageFile, setRigImageFile] = useState<File | undefined>();
  const [rigLoadId, setRigLoadId] = useState(0);

  const handleSendToRig = (regions: Region[], imageFile: File) => {
    setRigRegions([...regions]);
    setRigImageFile(imageFile);
    setRigLoadId((prev) => prev + 1);
    setActiveTab('rig');
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-badge">
          <span className="header-logo"><LogoIcon /></span>
          <span>live2d-tools</span>
        </div>
        <div className="header-divider" />
        <nav className="tabs">
          <button
            className={`tab ${activeTab === 'cutter' ? 'active' : ''}`}
            onClick={() => setActiveTab('cutter')}
          >
            <span className="tab-icon"><CutterIcon /></span>
            Layer Cutter
          </button>
          <button
            className={`tab ${activeTab === 'rig' ? 'active' : ''}`}
            onClick={() => setActiveTab('rig')}
          >
            <span className="tab-icon"><RigIcon /></span>
            Rig &amp; Motion
          </button>
          <button
            className={`tab ${activeTab === 'prompt' ? 'active' : ''}`}
            onClick={() => setActiveTab('prompt')}
          >
            <span className="tab-icon"><PromptIcon /></span>
            Prompt Generator
          </button>
        </nav>
      </header>

      <div style={{ display: activeTab === 'cutter' ? 'flex' : 'none', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <LayerCutter onSendToRig={handleSendToRig} />
      </div>
      <div style={{ display: activeTab === 'rig' ? 'flex' : 'none', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <RigEditor initialRegions={rigRegions} initialImageFile={rigImageFile} rigLoadId={rigLoadId} />
      </div>
      <div style={{ display: activeTab === 'prompt' ? 'flex' : 'none', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <PromptGenerator />
      </div>
    </div>
  );
}

export default App;

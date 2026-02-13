
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Observation, ViewState, Project, FloorPlanArea } from './types';
import ObservationEditor from './components/ObservationEditor';
import * as docx from 'docx';

declare const pdfjsLib: any;

const App: React.FC = () => {
  const [view, setViewState] = useState<ViewState>('upload');
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showProjectList, setShowProjectList] = useState(false);
  const [activeObservationId, setActiveObservationId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  
  // Staging for creation
  const [projectNameInput, setProjectNameInput] = useState('');
  const [stagedPlanImage, setStagedPlanImage] = useState<string | null>(null);
  const [planNameInput, setPlanNameInput] = useState('');

  // Viewport State
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });

  // Placement state
  const [placingState, setPlacingState] = useState<'idle' | 'position' | 'direction'>('idle');
  const [pendingPos, setPendingPos] = useState<{ x: number, y: number } | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number, y: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('plantag_projects_v2');
    if (saved) {
      try {
        setProjects(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse projects", e);
      }
    }
  }, []);

  useEffect(() => {
    if (projects.length > 0) {
      localStorage.setItem('plantag_projects_v2', JSON.stringify(projects));
    }
  }, [projects]);

  const activeArea = currentProject?.areas.find(a => a.id === activeAreaId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    try {
      let dataUrl = '';
      if (file.type === 'application/pdf') {
        const typedArray = new Uint8Array(await file.arrayBuffer());
        const pdf = await pdfjsLib.getDocument(typedArray).promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 2.5 });
        const canvas = document.createElement('canvas');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        dataUrl = canvas.toDataURL('image/png');
      } else {
        dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (event) => resolve(event.target?.result as string);
          reader.readAsDataURL(file);
        });
      }
      setStagedPlanImage(dataUrl);
      setPlanNameInput(file.name.split('.')[0]);
      setIsProcessing(false);
    } catch (err) {
      console.error(err);
      setIsProcessing(false);
    }
  };

  const createNewProject = () => {
    if (!projectNameInput.trim()) return;
    const newProject: Project = {
      id: crypto.randomUUID(),
      name: projectNameInput.trim(),
      areas: [],
      timestamp: Date.now()
    };
    setCurrentProject(newProject);
    setViewState('add_plan');
  };

  const confirmPlanAddition = () => {
    if (!stagedPlanImage || !planNameInput.trim() || !currentProject) return;

    const newArea: FloorPlanArea = {
      id: crypto.randomUUID(),
      name: planNameInput.trim(),
      image: stagedPlanImage,
      observations: []
    };

    const updatedProject = {
      ...currentProject,
      areas: [...currentProject.areas, newArea]
    };

    setCurrentProject(updatedProject);
    setActiveAreaId(newArea.id);
    setProjects(prev => {
      const exists = prev.find(p => p.id === updatedProject.id);
      if (exists) return prev.map(p => p.id === updatedProject.id ? updatedProject : p);
      return [updatedProject, ...prev];
    });

    setViewState('inspect');
    setStagedPlanImage(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setOffset(prev => ({ x: prev.x + (e.clientX - lastMousePos.x), y: prev.y + (e.clientY - lastMousePos.y) }));
      setLastMousePos({ x: e.clientX, y: e.clientY });
      return;
    }
    if (placingState !== 'direction' || !imageRef.current) return;
    const rect = imageRef.current.getBoundingClientRect();
    setMousePos({ x: ((e.clientX - rect.left) / rect.width) * 100, y: ((e.clientY - rect.top) / rect.height) * 100 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (view !== 'inspect') return;
    setZoom(prev => Math.min(Math.max(prev + (e.deltaY > 0 ? -0.1 : 0.1), 0.2), 5));
  };

  const handlePlanClick = (e: React.MouseEvent) => {
    if (isDragging || !imageRef.current || !activeArea || !currentProject) return;
    const rect = imageRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    if (placingState === 'idle') {
      setPendingPos({ x, y });
      setPlacingState('direction');
      setMousePos({ x, y });
    } else if (placingState === 'direction' && pendingPos) {
      const dy = y - pendingPos.y;
      const dx = x - pendingPos.x;
      const angle = (Math.atan2(dy, dx) * 180 / Math.PI) + 90;
      
      const nextNum = currentProject.areas.reduce((acc, area) => 
        Math.max(acc, ...area.observations.map(o => o.seqNumber)), 0) + 1;

      const newObs: Observation = {
        id: crypto.randomUUID(),
        seqNumber: nextNum,
        x: pendingPos.x,
        y: pendingPos.y,
        angle,
        photo: null,
        notes: '',
        timestamp: Date.now()
      };

      const updatedArea = { ...activeArea, observations: [...activeArea.observations, newObs] };
      const updatedProject = { ...currentProject, areas: currentProject.areas.map(a => a.id === activeAreaId ? updatedArea : a) };

      setCurrentProject(updatedProject);
      setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
      setActiveObservationId(newObs.id);
      setPlacingState('idle');
      setPendingPos(null);
    }
  };

  const saveObservation = (updated: Observation) => {
    if (!currentProject || !activeArea) return;
    const updatedArea = { ...activeArea, observations: activeArea.observations.map(o => o.id === updated.id ? updated : o) };
    const updatedProject = { ...currentProject, areas: currentProject.areas.map(a => a.id === activeAreaId ? updatedArea : a) };
    setCurrentProject(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  };

  const deleteObservation = (id: string) => {
    if (!currentProject || !activeArea) return;
    const updatedArea = { ...activeArea, observations: activeArea.observations.filter(o => o.id !== id) };
    const updatedProject = { ...currentProject, areas: currentProject.areas.map(a => a.id === activeAreaId ? updatedArea : a) };
    setCurrentProject(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
    setActiveObservationId(null);
  };

  const loadProject = (project: Project) => {
    setCurrentProject(project);
    setActiveAreaId(project.areas[0]?.id || null);
    setViewState('inspect');
    setShowProjectList(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const getAnnotatedMapBytes = async (area: FloorPlanArea): Promise<Uint8Array | null> => {
    const img = new Image();
    img.src = area.image;
    await new Promise((r) => { img.onload = r; });
    const canvas = document.createElement('canvas');
    canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    area.observations.forEach((obs) => {
      const px = (obs.x / 100) * canvas.width;
      const py = (obs.y / 100) * canvas.height;
      ctx.save();
      ctx.translate(px, py); ctx.rotate((obs.angle * Math.PI) / 180);
      ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(15, 0); ctx.lineTo(-15, 0); ctx.closePath();
      ctx.fillStyle = '#6366f1'; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(px, py, 14, 0, 2 * Math.PI);
      ctx.fillStyle = '#4f46e5'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 16px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(obs.seqNumber.toString(), px, py);
    });
    const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  };

  const exportToWord = async () => {
    if (!currentProject) return;
    setIsExporting(true);
    try {
      const children: any[] = [
        new docx.Paragraph({ children: [new docx.TextRun({ text: "PlanTag Site Survey Report", bold: true, size: 40, color: "4F46E5" })], alignment: docx.AlignmentType.CENTER, spacing: { after: 400 } }),
        new docx.Paragraph({ children: [new docx.TextRun({ text: `Project: ${currentProject.name}`, bold: true, size: 28 })] }),
        new docx.Paragraph({ children: [new docx.TextRun({ text: `Generated: ${new Date().toLocaleString()}`, size: 20, italics: true })], spacing: { after: 600 } }),
      ];

      for (const area of currentProject.areas) {
        children.push(new docx.Paragraph({ children: [new docx.TextRun({ text: `Area: ${area.name}`, bold: true, size: 24 })], spacing: { before: 400, after: 200 } }));
        const map = await getAnnotatedMapBytes(area);
        if (map) children.push(new docx.Paragraph({ children: [new docx.ImageRun({ data: map, transformation: { width: 550, height: 412 }, type: "jpg" })], alignment: docx.AlignmentType.CENTER, spacing: { after: 400 } }));

        for (const obs of area.observations) {
          children.push(new docx.Paragraph({ children: [new docx.TextRun({ text: `OBS-${obs.id.slice(0, 4).toUpperCase()} | Key #${obs.seqNumber}`, bold: true, size: 22 })], spacing: { before: 200 } }));
          children.push(new docx.Paragraph({ children: [new docx.TextRun({ text: `Notes: ${obs.notes || "N/A"}` })] }));
          if (obs.photo) {
            const binary = window.atob(obs.photo.split(',')[1]);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            children.push(new docx.Paragraph({ children: [new docx.ImageRun({ data: bytes, transformation: { width: 450, height: 338 }, type: "jpg" })], alignment: docx.AlignmentType.CENTER }));
          }
        }
        children.push(new docx.Paragraph({ children: [new docx.PageBreak()] }));
      }

      const doc = new docx.Document({ sections: [{ properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } }, children: children as any }] });
      const blob = await docx.Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${currentProject.name.replace(/\s+/g, '_')}_Report.docx`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 overflow-hidden text-slate-900 select-none">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-[100] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 text-white p-2 rounded-lg"><svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg></div>
          <div><h1 className="font-bold text-slate-900 tracking-tight text-lg leading-none">PlanTag</h1><p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">Multi-Area Site Inspection</p></div>
        </div>
        <div className="flex items-center gap-2 relative">
          <button onClick={() => setShowProjectList(!showProjectList)} className="text-xs font-semibold text-slate-600 px-3 py-2 rounded-md hover:bg-slate-50 transition-colors">Previous Projects</button>
          <button onClick={() => { setViewState('naming_project'); setCurrentProject(null); setProjectNameInput(''); }} className="text-xs font-semibold text-slate-600 px-3 py-2 rounded-md hover:bg-slate-50 transition-colors">New Project</button>
          {currentProject && (
            <>
              <button onClick={() => setViewState('add_plan')} className="text-xs font-semibold text-indigo-600 px-3 py-2 rounded-md hover:bg-indigo-50 transition-colors">Add New Area</button>
              <button onClick={() => { setViewState('upload'); setCurrentProject(null); }} className="text-xs font-semibold text-red-600 px-3 py-2 rounded-md hover:bg-red-50">Close Project</button>
              <button onClick={exportToWord} disabled={isExporting} className="text-xs font-bold text-white bg-slate-900 px-4 py-2 rounded-md shadow-md ml-2">{isExporting ? 'Generating...' : 'Print Report'}</button>
            </>
          )}
          {showProjectList && (
            <div className="absolute top-full right-0 mt-2 w-72 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-[110]">
              {projects.length === 0 ? <div className="p-6 text-center text-xs text-slate-400">No saved projects</div> : projects.map(p => (
                <button key={p.id} onClick={() => loadProject(p)} className="w-full text-left p-4 hover:bg-indigo-50 border-b border-slate-100 flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-200 rounded-lg overflow-hidden flex-shrink-0 shadow-sm"><img src={p.areas[0]?.image} className="w-full h-full object-cover" /></div>
                  <div className="min-w-0"><div className="text-sm font-bold truncate text-slate-800">{p.name}</div><div className="text-[10px] text-slate-400">{p.areas.length} Areas</div></div>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row h-[calc(100vh-73px)] overflow-hidden">
        <div ref={containerRef} className={`flex-1 relative overflow-hidden bg-slate-200 flex items-start justify-center cursor-default ${isDragging ? 'cursor-grabbing' : ''}`} onMouseMove={handleMouseMove} onWheel={handleWheel} onMouseDown={(e) => { if (e.button === 1 || e.shiftKey) { setIsDragging(true); setLastMousePos({ x: e.clientX, y: e.clientY }); } }} onMouseUp={() => setIsDragging(false)} onMouseLeave={() => setIsDragging(false)}>
          {view === 'upload' && (
            <div className="w-full h-full flex items-center justify-center p-8">
              <div onClick={() => setViewState('naming_project')} className="max-w-md w-full p-16 bg-white rounded-3xl border-4 border-dashed border-slate-300 hover:border-indigo-400 transition-all cursor-pointer flex flex-col items-center text-center group shadow-2xl">
                <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mb-6"><svg className="h-10 w-10 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" /></svg></div>
                <h2 className="text-2xl font-bold text-slate-800">Start New Project</h2>
                <p className="text-slate-500 mt-2">Create a multi-plan project to track field observations.</p>
              </div>
            </div>
          )}

          {view === 'naming_project' && (
            <div className="w-full h-full flex items-center justify-center p-8">
              <div className="max-w-md w-full p-8 bg-white rounded-3xl shadow-2xl">
                <h2 className="text-2xl font-bold text-slate-800 mb-2">Project Name</h2>
                <input type="text" value={projectNameInput} onChange={e => setProjectNameInput(e.target.value)} placeholder="e.g. Skyline Apartments" className="w-full p-4 rounded-xl border border-slate-200 text-lg mb-6" autoFocus />
                <div className="flex gap-4"><button onClick={() => setViewState('upload')} className="flex-1 px-4 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl">Cancel</button><button onClick={createNewProject} className="flex-1 px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold">Next</button></div>
              </div>
            </div>
          )}

          {view === 'add_plan' && (
            <div className="w-full h-full flex items-center justify-center p-8">
              <div className="max-w-md w-full p-8 bg-white rounded-3xl shadow-2xl">
                <h2 className="text-2xl font-bold text-slate-800 mb-2">Add Floor Plan</h2>
                {isProcessing ? <div className="py-12 text-center">Processing...</div> : (
                  <>
                    {!stagedPlanImage ? (
                      <div onClick={() => fileInputRef.current?.click()} className="py-12 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 text-center mb-6">
                        <p className="text-slate-400 font-medium">Click to upload Plan/PDF</p>
                        <input type="file" ref={fileInputRef} className="hidden" accept="image/*,application/pdf" onChange={handleFileUpload} />
                      </div>
                    ) : (
                      <div className="mb-6"><p className="text-xs font-bold text-slate-400 uppercase mb-2">Area / Plan Name</p><input type="text" value={planNameInput} onChange={e => setPlanNameInput(e.target.value)} className="w-full p-4 rounded-xl border border-slate-200 text-lg mb-4" /></div>
                    )}
                    <div className="flex gap-4"><button onClick={() => setViewState(currentProject?.areas.length ? 'inspect' : 'naming_project')} className="flex-1 px-4 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl">Back</button><button onClick={confirmPlanAddition} disabled={!stagedPlanImage} className="flex-1 px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold disabled:opacity-50">Add Area</button></div>
                  </>
                )}
              </div>
            </div>
          )}

          {view === 'inspect' && activeArea && (
            <div className="relative shadow-2xl transition-transform duration-75 origin-top-left" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`, minWidth: 'max-content' }}>
              <img ref={imageRef} src={activeArea.image} className="block select-none pointer-events-auto" onClick={handlePlanClick} />
              {placingState === 'direction' && pendingPos && mousePos && (
                <>
                  <div className="absolute w-4 h-4 bg-indigo-600 rounded-full border-2 border-white z-20" style={{ left: `${pendingPos.x}%`, top: `${pendingPos.y}%`, transform: 'translate(-50%, -50%)' }} />
                  <div className="absolute z-10 pointer-events-none" style={{ left: `${pendingPos.x}%`, top: `${pendingPos.y}%`, transform: `translate(-50%, -50%) rotate(${((Math.atan2(mousePos.y - pendingPos.y, mousePos.x - pendingPos.x) * 180 / Math.PI) + 90)}deg)` }}><div className="w-0 h-0 border-l-[12px] border-r-[12px] border-b-[24px] border-b-indigo-500/60 -translate-y-[28px]" /></div>
                </>
              )}
              {activeArea.observations.map(obs => (
                <div key={obs.id} className="absolute z-20" style={{ left: `${obs.x}%`, top: `${obs.y}%`, transform: 'translate(-50%, -50%)' }}>
                  <button onClick={(e) => { e.stopPropagation(); setActiveObservationId(obs.id); }} className="relative w-12 h-12 flex items-center justify-center transition-all hover:scale-105">
                    <div className="absolute z-10 flex flex-col items-center" style={{ transform: `rotate(${obs.angle}deg)` }}><div className={`w-0 h-0 border-l-[10px] border-r-[10px] border-b-[20px] -translate-y-[14px] ${obs.id === activeObservationId ? 'border-b-indigo-600' : 'border-b-indigo-500'}`} /></div>
                    <div className={`w-6 h-6 rounded-full border-2 border-white shadow-md z-30 flex items-center justify-center text-[10px] font-bold text-white ${obs.photo ? 'bg-indigo-600' : 'bg-slate-500'}`}>{obs.seqNumber}</div>
                  </button>
                </div>
              ))}
            </div>
          )}
          {view === 'inspect' && <div className="fixed bottom-8 left-8 flex flex-col gap-2 z-40 bg-white/90 rounded-xl border border-slate-200 p-1 shadow-lg"><button onClick={() => setZoom(z => Math.min(z + 0.2, 5))} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600">+</button><div className="text-[10px] font-bold text-slate-400 text-center">{Math.round(zoom * 100)}%</div><button onClick={() => setZoom(z => Math.max(z - 0.2, 0.2))} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600">-</button></div>}
        </div>

        {view === 'inspect' && currentProject && (
          <aside className="w-full md:w-80 lg:w-96 bg-white border-l border-slate-200 flex flex-col shadow-xl z-30">
            <div className="flex-1 overflow-y-auto">
              {/* Header updated to show project name instead of "Project Areas" */}
              <div className="p-4 border-b bg-slate-50 flex items-center justify-between"><h3 className="font-bold text-slate-800 text-sm truncate pr-2">{currentProject.name}</h3><button onClick={() => setViewState('add_plan')} className="text-indigo-600 text-[10px] font-bold uppercase tracking-widest flex-shrink-0">+ Add Plan</button></div>
              <div className="p-2 space-y-1">
                {currentProject.areas.map(area => (
                  <button key={area.id} onClick={() => { setActiveAreaId(area.id); setZoom(1); setOffset({x:0, y:0}); }} className={`w-full text-left p-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${activeAreaId === area.id ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}>
                    <span className="truncate">{area.name}</span><span className={`px-1.5 py-0.5 rounded text-[9px] ${activeAreaId === area.id ? 'bg-white/20' : 'bg-slate-100 text-slate-400'}`}>{area.observations.length}</span>
                  </button>
                ))}
              </div>
              <div className="p-4 border-b border-t bg-slate-50"><h3 className="font-bold text-slate-800 text-sm">Observations</h3></div>
              <div className="p-3 space-y-3">
                {activeArea?.observations.length === 0 ? <div className="p-6 text-center text-[10px] text-slate-400 italic">Click the floor plan to add pins</div> : activeArea?.observations.map(obs => (
                  <div key={obs.id} onClick={() => setActiveObservationId(obs.id)} className={`p-3 rounded-xl border-2 transition-all cursor-pointer bg-white ${obs.id === activeObservationId ? 'border-indigo-600' : 'border-transparent shadow-sm'}`}>
                    <div className="flex gap-3">
                      <div className="w-16 h-16 rounded-lg bg-slate-100 overflow-hidden relative border border-slate-200">{obs.photo ? <img src={obs.photo} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-slate-300">...</div>}<div className="absolute top-0.5 left-0.5 bg-slate-900/60 text-white text-[9px] font-black w-4 h-4 flex items-center justify-center rounded">{obs.seqNumber}</div></div>
                      <div className="flex-1 min-w-0"><div className="text-[9px] font-black text-indigo-600 uppercase mb-1">Key #{obs.seqNumber}</div><p className={`text-[11px] leading-tight line-clamp-2 ${obs.notes ? 'text-slate-700' : 'text-slate-300 italic'}`}>{obs.notes || 'No notes'}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </main>
      {activeObservationId && activeArea && <ObservationEditor observation={activeArea.observations.find(o => o.id === activeObservationId)!} onSave={saveObservation} onDelete={deleteObservation} onClose={() => setActiveObservationId(null)} />}
    </div>
  );
};

export default App;

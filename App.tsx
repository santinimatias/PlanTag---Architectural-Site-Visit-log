
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Observation, ViewState, Project, FloorPlanArea } from './types';
import ObservationEditor from './components/ObservationEditor';
import { loadAllProjects, saveProject, deleteProject, supabase } from './services/database';
import { processUploadedFile } from './utils/fileProcessing';
import { exportProjectToWord } from './services/exportService';
import { useViewport } from './hooks/useViewport';
import { AuthModal } from './components/AuthModal';
import CameraModule from './components/CameraModule';
import type { User } from '@supabase/supabase-js';

declare const pdfjsLib: any;

const ObservationMarker = React.memo<{
  obs: Observation;
  isActive: boolean;
  onClick: (id: string) => void;
}>(({ obs, isActive, onClick }) => (
  <div className="absolute z-20" style={{ left: `${obs.x}%`, top: `${obs.y}%`, transform: 'translate(-50%, -50%)' }}>
    <button onClick={(e) => { e.stopPropagation(); onClick(obs.id); }} className="relative w-14 h-14 flex items-center justify-center transition-all hover:scale-110 active:scale-95">
      <div className="absolute z-10 flex flex-col items-center" style={{ transform: `rotate(${obs.angle}deg)` }}>
        <svg width="28" height="32" viewBox="0 0 28 32" className="-translate-y-[18px]" style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.25))' }}>
          <path d="M14 0 L24 14 L18 14 L18 26 L10 26 L10 14 L4 14 Z" fill={`url(#${isActive ? 'obsArrowActive' : 'obsArrowInactive'})`} stroke={isActive ? '#1e3a8a' : '#1e40af'} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </div>
      <div className={`w-7 h-7 rounded-full border-3 border-white shadow-xl z-30 flex items-center justify-center text-[11px] font-bold text-white transition-all ${obs.photo ? (isActive ? 'bg-blue-700 ring-4 ring-blue-200' : 'bg-blue-600') : 'bg-slate-500'}`}>
        {obs.seqNumber}
      </div>
    </button>
  </div>
));

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [view, setViewState] = useState<ViewState>('upload');
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showProjectList, setShowProjectList] = useState(false);
  const [activeObservationId, setActiveObservationId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const [projectNameInput, setProjectNameInput] = useState('');
  const [stagedPlanImage, setStagedPlanImage] = useState<string | null>(null);
  const [planNameInput, setPlanNameInput] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const viewport = useViewport();

  const [placingState, setPlacingState] = useState<'idle' | 'position' | 'direction'>('idle');
  const [pendingPos, setPendingPos] = useState<{ x: number, y: number } | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number, y: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.substring(1));
    const type = hashParams.get('type');
    if (type === 'recovery') {
      setIsPasswordRecovery(true);
    }

    const initAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user ?? null);
      setAuthLoading(false);
    };
    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const loadProjects = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const loadedProjects = await loadAllProjects();
        setProjects(loadedProjects);
      } catch (err) {
        console.error('Failed to load projects:', err);
        setError('Failed to load projects from database');
      } finally {
        setIsLoading(false);
      }
    };
    loadProjects();
  }, [user]);

  const updateProject = useCallback(async (updatedProject: Project) => {
    try {
      await saveProject(updatedProject);
      setCurrentProject(updatedProject);
      setProjects(prev => {
        const exists = prev.find(p => p.id === updatedProject.id);
        if (exists) {
          return prev.map(p => p.id === updatedProject.id ? updatedProject : p);
        }
        return [updatedProject, ...prev];
      });
    } catch (err) {
      console.error('Failed to save project:', err);
      setError('Failed to save project to database');
    }
  }, []);

  const activeArea = useMemo(() =>
    currentProject?.areas.find(a => a.id === activeAreaId),
    [currentProject, activeAreaId]
  );

  const activeObservation = useMemo(() =>
    activeArea?.observations.find(o => o.id === activeObservationId),
    [activeArea, activeObservationId]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      const { dataUrl, fileName } = await processUploadedFile(file);
      setStagedPlanImage(dataUrl);
      setPlanNameInput(fileName);
    } catch (err) {
      console.error('File upload error:', err);
      setError('Failed to process uploaded file');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCameraCapture = (dataUrl: string) => {
    setStagedPlanImage(dataUrl);
    setPlanNameInput(`Floor Plan ${Date.now()}`);
    setIsCameraOpen(false);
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

  const confirmPlanAddition = async () => {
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

    await updateProject(updatedProject);
    setActiveAreaId(newArea.id);
    setViewState('inspect');
    setStagedPlanImage(null);
    viewport.resetViewport();
  };

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    viewport.handleMouseMove(e, (clientPos) => {
      if (placingState === 'direction' && imageRef.current) {
        const rect = imageRef.current.getBoundingClientRect();
        setMousePos({
          x: ((clientPos.x - rect.left) / rect.width) * 100,
          y: ((clientPos.y - rect.top) / rect.height) * 100
        });
      }
    });
  }, [viewport, placingState]);

  const handlePlanClick = useCallback(async (e: React.MouseEvent) => {
    if (viewport.isDragging || !imageRef.current || !activeArea || !currentProject) return;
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

      await updateProject(updatedProject);
      setActiveObservationId(newObs.id);
      setPlacingState('idle');
      setPendingPos(null);
    }
  }, [viewport.isDragging, activeArea, currentProject, placingState, pendingPos, activeAreaId, updateProject]);

  const saveObservation = useCallback(async (updated: Observation) => {
    if (!currentProject || !activeArea) return;
    const updatedArea = { ...activeArea, observations: activeArea.observations.map(o => o.id === updated.id ? updated : o) };
    const updatedProject = { ...currentProject, areas: currentProject.areas.map(a => a.id === activeAreaId ? updatedArea : a) };
    await updateProject(updatedProject);
  }, [currentProject, activeArea, activeAreaId, updateProject]);

  const deleteObservation = useCallback(async (id: string) => {
    if (!currentProject || !activeArea) return;
    const updatedArea = { ...activeArea, observations: activeArea.observations.filter(o => o.id !== id) };
    const updatedProject = { ...currentProject, areas: currentProject.areas.map(a => a.id === activeAreaId ? updatedArea : a) };
    await updateProject(updatedProject);
    setActiveObservationId(null);
  }, [currentProject, activeArea, activeAreaId, updateProject]);

  const loadProject = (project: Project) => {
    setCurrentProject(project);
    setActiveAreaId(project.areas[0]?.id || null);
    setViewState('inspect');
    setShowProjectList(false);
    viewport.resetViewport();
  };

  const handleExportToWord = async () => {
    if (!currentProject) return;
    setIsExporting(true);
    setError(null);
    try {
      await exportProjectToWord(currentProject);
    } catch (err) {
      console.error('Export error:', err);
      setError('Failed to export project to Word document');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setCurrentProject(null);
    setProjects([]);
    setViewState('upload');
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!confirm('Are you sure you want to delete this project? This action cannot be undone.')) {
      return;
    }
    setError(null);
    try {
      await deleteProject(projectId);
      setProjects(prev => prev.filter(p => p.id !== projectId));
      if (currentProject?.id === projectId) {
        setCurrentProject(null);
        setViewState('upload');
      }
    } catch (err) {
      console.error('Failed to delete project:', err);
      setError('Failed to delete project from database');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent"></div>
          <p className="mt-4 text-slate-600 font-semibold">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthModal onSuccess={() => {}} />;
  }

  if (isPasswordRecovery) {
    return (
      <AuthModal
        onSuccess={() => {
          setIsPasswordRecovery(false);
          window.location.hash = '';
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 overflow-hidden text-slate-900 select-none">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-[100] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 text-white p-2 rounded-lg"><svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg></div>
          <div><h1 className="font-bold text-slate-900 tracking-tight text-lg leading-none">PlanTag</h1><p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">Multi-Area Site Inspection</p></div>
        </div>
        <div className="flex items-center gap-2 relative">
          <div className="text-xs text-slate-500 mr-2">{user?.email}</div>
          <button onClick={handleSignOut} className="text-xs font-semibold text-slate-600 px-3 py-2 rounded-md hover:bg-slate-50 transition-colors">Sign Out</button>
          <button onClick={() => setShowProjectList(!showProjectList)} className="text-xs font-semibold text-slate-600 px-3 py-2 rounded-md hover:bg-slate-50 transition-colors">Previous Projects</button>
          <button onClick={() => { setViewState('naming_project'); setCurrentProject(null); setProjectNameInput(''); }} className="text-xs font-semibold text-slate-600 px-3 py-2 rounded-md hover:bg-slate-50 transition-colors">New Project</button>
          {currentProject && (
            <>
              <button onClick={() => setViewState('add_plan')} className="text-xs font-semibold text-blue-600 px-3 py-2 rounded-md hover:bg-blue-50 transition-colors">Add New Area</button>
              <button onClick={() => { setViewState('upload'); setCurrentProject(null); }} className="text-xs font-semibold text-red-600 px-3 py-2 rounded-md hover:bg-red-50">Close Project</button>
              <button onClick={handleExportToWord} disabled={isExporting} className="text-xs font-bold text-white bg-slate-900 px-4 py-2 rounded-md shadow-md ml-2">{isExporting ? 'Generating...' : 'Print Report'}</button>
            </>
          )}
          {showProjectList && (
            <div className="absolute top-full right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-[110]">
              {projects.length === 0 ? <div className="p-6 text-center text-xs text-slate-400">No saved projects</div> : projects.map(p => (
                <div key={p.id} className="w-full border-b border-slate-100 flex items-center hover:bg-blue-50 group">
                  <button onClick={() => loadProject(p)} className="flex-1 text-left p-4 flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-200 rounded-lg overflow-hidden flex-shrink-0 shadow-sm"><img src={p.areas[0]?.image} className="w-full h-full object-cover" /></div>
                    <div className="min-w-0"><div className="text-sm font-bold truncate text-slate-800">{p.name}</div><div className="text-[10px] text-slate-400">{p.areas.length} Areas</div></div>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProject(p.id);
                    }}
                    className="p-3 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors flex-shrink-0"
                    title="Delete project"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row h-[calc(100vh-73px)] overflow-hidden">
        {error && (
          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-50 bg-red-50 border border-red-200 text-red-800 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3 max-w-md">
            <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-600 hover:text-red-800">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}
        <div ref={containerRef} className={`flex-1 relative overflow-hidden bg-slate-200 flex items-start justify-center cursor-default ${viewport.isDragging ? 'cursor-grabbing' : ''}`} onMouseMove={handleMouseMove} onWheel={viewport.handleWheel} onMouseDown={viewport.handleMouseDown} onMouseUp={viewport.handleMouseUp} onMouseLeave={viewport.handleMouseUp} onContextMenu={(e) => e.preventDefault()}>
          {view === 'upload' && (
            <div className="w-full h-full flex items-center justify-center p-8">
              <div onClick={() => setViewState('naming_project')} className="max-w-md w-full p-16 bg-white rounded-3xl border-4 border-dashed border-slate-300 hover:border-blue-400 transition-all cursor-pointer flex flex-col items-center text-center group shadow-2xl">
                <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-6"><svg className="h-10 w-10 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" /></svg></div>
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
                <div className="flex gap-4"><button onClick={() => setViewState('upload')} className="flex-1 px-4 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl">Cancel</button><button onClick={createNewProject} className="flex-1 px-8 py-3 bg-blue-600 text-white rounded-xl font-bold">Next</button></div>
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
                      <>
                        <div className="space-y-3 mb-6">
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full py-6 border-2 border-dashed border-slate-200 rounded-xl hover:bg-slate-50 text-center transition-colors flex flex-col items-center gap-2"
                          >
                            <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                            <p className="text-slate-600 font-semibold text-sm">Upload Plan/PDF</p>
                          </button>
                          <input type="file" ref={fileInputRef} className="hidden" accept="image/*,application/pdf" onChange={handleFileUpload} />

                          <button
                            onClick={() => setIsCameraOpen(true)}
                            className="w-full py-6 border-2 border-dashed border-slate-200 rounded-xl hover:bg-slate-50 text-center transition-colors flex flex-col items-center gap-2"
                          >
                            <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <p className="text-slate-600 font-semibold text-sm">Take Photo</p>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="mb-6"><p className="text-xs font-bold text-slate-400 uppercase mb-2">Area / Plan Name</p><input type="text" value={planNameInput} onChange={e => setPlanNameInput(e.target.value)} className="w-full p-4 rounded-xl border border-slate-200 text-lg mb-4" /></div>
                    )}
                    <div className="flex gap-4"><button onClick={() => setViewState(currentProject?.areas.length ? 'inspect' : 'naming_project')} className="flex-1 px-4 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl">Back</button><button onClick={confirmPlanAddition} disabled={!stagedPlanImage} className="flex-1 px-8 py-3 bg-blue-600 text-white rounded-xl font-bold disabled:opacity-50">Add Area</button></div>
                  </>
                )}
              </div>
            </div>
          )}

          {view === 'inspect' && activeArea && (
            <div className="relative shadow-2xl transition-transform duration-75 origin-top-left" style={{ transform: `translate(${viewport.offset.x}px, ${viewport.offset.y}px) scale(${viewport.zoom})`, minWidth: 'max-content' }}>
              <svg width="0" height="0" style={{ position: 'absolute' }}>
                <defs>
                  <linearGradient id="arrowGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style={{ stopColor: '#3b82f6', stopOpacity: 0.9 }} />
                    <stop offset="100%" style={{ stopColor: '#2563eb', stopOpacity: 0.95 }} />
                  </linearGradient>
                  <linearGradient id="obsArrowInactive" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style={{ stopColor: '#3b82f6', stopOpacity: 1 }} />
                    <stop offset="100%" style={{ stopColor: '#2563eb', stopOpacity: 1 }} />
                  </linearGradient>
                  <linearGradient id="obsArrowActive" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style={{ stopColor: '#2563eb', stopOpacity: 1 }} />
                    <stop offset="100%" style={{ stopColor: '#1e40af', stopOpacity: 1 }} />
                  </linearGradient>
                </defs>
              </svg>
              <img ref={imageRef} src={activeArea.image} className="block select-none pointer-events-auto" onClick={handlePlanClick} />
              {placingState === 'direction' && pendingPos && mousePos && (
                <>
                  <div className="absolute w-5 h-5 bg-blue-600 rounded-full border-3 border-white shadow-lg z-20" style={{ left: `${pendingPos.x}%`, top: `${pendingPos.y}%`, transform: 'translate(-50%, -50%)' }} />
                  <div className="absolute z-10 pointer-events-none" style={{ left: `${pendingPos.x}%`, top: `${pendingPos.y}%`, transform: `translate(-50%, -50%) rotate(${((Math.atan2(mousePos.y - pendingPos.y, mousePos.x - pendingPos.x) * 180 / Math.PI) + 90)}deg)` }}>
                    <svg width="32" height="40" viewBox="0 0 32 40" className="-translate-y-[34px]" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))' }}>
                      <path d="M16 0 L28 16 L20 16 L20 32 L12 32 L12 16 L4 16 Z" fill="url(#arrowGradient)" stroke="#1e40af" strokeWidth="1.5" strokeLinejoin="round" />
                    </svg>
                  </div>
                </>
              )}
              {activeArea.observations.map(obs => (
                <ObservationMarker
                  key={obs.id}
                  obs={obs}
                  isActive={obs.id === activeObservationId}
                  onClick={setActiveObservationId}
                />
              ))}
            </div>
          )}
          {view === 'inspect' && <div className="fixed bottom-8 left-8 flex flex-col gap-2 z-40 bg-white/90 rounded-xl border border-slate-200 p-1 shadow-lg"><button onClick={viewport.zoomIn} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600">+</button><div className="text-[10px] font-bold text-slate-400 text-center">{Math.round(viewport.zoom * 100)}%</div><button onClick={viewport.zoomOut} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600">-</button></div>}
        </div>

        {view === 'inspect' && currentProject && (
          <aside className="w-full md:w-80 lg:w-96 bg-white border-l border-slate-200 flex flex-col shadow-xl z-30">
            <div className="flex-1 overflow-y-auto">
              {/* Header updated to show project name instead of "Project Areas" */}
              <div className="p-4 border-b bg-slate-50 flex items-center justify-between"><h3 className="font-bold text-slate-800 text-sm truncate pr-2">{currentProject.name}</h3><button onClick={() => setViewState('add_plan')} className="text-blue-600 text-[10px] font-bold uppercase tracking-widest flex-shrink-0">+ Add Plan</button></div>
              <div className="p-2 space-y-1">
                {currentProject.areas.map(area => (
                  <button key={area.id} onClick={() => { setActiveAreaId(area.id); viewport.resetViewport(); }} className={`w-full text-left p-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${activeAreaId === area.id ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}>
                    <span className="truncate">{area.name}</span><span className={`px-1.5 py-0.5 rounded text-[9px] ${activeAreaId === area.id ? 'bg-white/20' : 'bg-slate-100 text-slate-400'}`}>{area.observations.length}</span>
                  </button>
                ))}
              </div>
              <div className="p-4 border-b border-t bg-slate-50"><h3 className="font-bold text-slate-800 text-sm">Observations</h3></div>
              <div className="p-3 space-y-3">
                {activeArea?.observations.length === 0 ? <div className="p-6 text-center text-[10px] text-slate-400 italic">Click the floor plan to add pins</div> : activeArea?.observations.map(obs => (
                  <div key={obs.id} onClick={() => setActiveObservationId(obs.id)} className={`p-3 rounded-xl border-2 transition-all cursor-pointer bg-white ${obs.id === activeObservationId ? 'border-blue-600' : 'border-transparent shadow-sm'}`}>
                    <div className="flex gap-3">
                      <div className="w-16 h-16 rounded-lg bg-slate-100 overflow-hidden relative border border-slate-200">{obs.photo ? <img src={obs.photo} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-slate-300">...</div>}<div className="absolute top-0.5 left-0.5 bg-slate-900/60 text-white text-[9px] font-black w-4 h-4 flex items-center justify-center rounded">{obs.seqNumber}</div></div>
                      <div className="flex-1 min-w-0"><div className="text-[9px] font-black text-blue-600 uppercase mb-1">Key #{obs.seqNumber}</div><p className={`text-[11px] leading-tight line-clamp-2 ${obs.notes ? 'text-slate-700' : 'text-slate-300 italic'}`}>{obs.notes || 'No notes'}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </main>
      {activeObservation && <ObservationEditor observation={activeObservation} onSave={saveObservation} onDelete={deleteObservation} onClose={() => setActiveObservationId(null)} />}
      {isCameraOpen && <CameraModule onCapture={handleCameraCapture} onClose={() => setIsCameraOpen(false)} />}
    </div>
  );
};

export default App;

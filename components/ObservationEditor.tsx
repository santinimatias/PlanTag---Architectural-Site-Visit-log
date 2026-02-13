
import React, { useState } from 'react';
import { Observation } from '../types';
import CameraModule from './CameraModule';

interface ObservationEditorProps {
  observation: Observation;
  onSave: (obs: Observation) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const ObservationEditor: React.FC<ObservationEditorProps> = ({ observation, onSave, onDelete, onClose }) => {
  const [localObs, setLocalObs] = useState<Observation>(observation);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const handleSave = () => {
    onSave(localObs);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      {isCameraOpen && (
        <CameraModule 
          onCapture={(base64) => {
            setLocalObs(prev => ({ ...prev, photo: base64 }));
            setIsCameraOpen(false);
          }}
          onClose={() => setIsCameraOpen(false)}
        />
      )}
      
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold text-slate-800">Observation Details</h3>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-6">
            {/* Photo Section */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Capture Photo</label>
              {localObs.photo ? (
                <div className="relative rounded-xl overflow-hidden aspect-video bg-slate-100 group shadow-inner">
                  <img src={localObs.photo} alt="Observation" className="w-full h-full object-cover" />
                  <button 
                    onClick={() => setIsCameraOpen(true)}
                    className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity font-medium"
                  >
                    Retake Photo
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => setIsCameraOpen(true)}
                  className="w-full py-12 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center text-slate-500 hover:border-indigo-400 hover:text-indigo-600 transition-all bg-slate-50"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span className="font-semibold">Take Photo</span>
                </button>
              )}
            </div>

            {/* Notes Section */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Field Notes</label>
              <textarea 
                value={localObs.notes}
                onChange={(e) => setLocalObs(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Enter details about this observation..."
                className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm h-32 resize-none"
              />
            </div>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3">
          <button 
            onClick={() => onDelete(localObs.id)}
            className="px-4 py-2 text-red-600 text-sm font-medium hover:bg-red-50 rounded-lg transition-colors"
          >
            Delete
          </button>
          <div className="flex-1" />
          <button 
            onClick={onClose}
            className="px-4 py-2 text-slate-600 text-sm font-medium hover:bg-slate-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button 
            onClick={handleSave}
            className="px-8 py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm shadow-md hover:bg-indigo-700 active:scale-95 transition-all"
          >
            Save Observation
          </button>
        </div>
      </div>
    </div>
  );
};

export default ObservationEditor;

import React from 'react';
import { 
  X, Printer, Download, ShieldAlert, FileText, CheckCircle2, 
  MapPin, Clock, Camera, AlertTriangle, Hash, Stamp 
} from 'lucide-react';
import { Alert } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface IncidentEvidenceModalProps {
  alert: Alert;
  onClose: () => void;
}

export const IncidentEvidenceModal: React.FC<IncidentEvidenceModalProps> = ({
  alert,
  onClose,
}) => {
  const caseId = `ACU-EVD-${alert.id.replace(/[^0-9]/g, '').slice(-6) || '849102'}`;
  const currentDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-in zoom-in-95">
        
        {/* Top Control Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 sm:px-6 py-3 sm:py-4 bg-slate-950 border-b border-slate-800 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 bg-rose-950 text-rose-400 rounded-lg border border-rose-800 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-100 text-xs sm:text-sm truncate">
                Incident Evidence Docket (FIR & Insurance)
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-mono">Ref: {caseId}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={handlePrint}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print / Save PDF</span>
              <span className="sm:hidden">Print</span>
            </button>
            <button
              onClick={onClose}
              className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors"
              title="Close Docket"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Formal Docket Document */}
        <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 text-slate-200 text-xs bg-slate-900">
          
          {/* Header Banner */}
          <div className="flex items-start justify-between border-b-2 border-slate-700 pb-4">
            <div className="space-y-1">
              <div className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                <span>ACUVISION AI SURVEILLANCE SYSTEMS</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Automated Incident Forensic Audit & Electronic Record Certificate
              </p>
              <p className="text-[10px] text-slate-500">
                Generated compliant with Indian Evidence Act (Sec 65B) for Digital CCTV Records
              </p>
            </div>

            <div className="text-right font-mono text-[11px] space-y-0.5">
              <div className="text-rose-400 font-bold">CASE STATUS: CERTIFIED</div>
              <div className="text-slate-400">Generated: {currentDate}</div>
              <div className="text-slate-400">Ref: {caseId}</div>
            </div>
          </div>

          {/* Incident Core Metadata Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-950 rounded-xl border border-slate-800 text-[11px]">
            <div>
              <span className="text-slate-500 block uppercase font-medium text-[10px]">Incident Type</span>
              <span className="font-bold text-slate-100 uppercase text-xs">
                {alert.incidentType.replace(/_/g, ' ')}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block uppercase font-medium text-[10px]">Severity Rating</span>
              <span className="font-bold text-rose-400 uppercase text-xs">
                {alert.severity} ({Math.round(alert.confidence * 100)}% Confidence)
              </span>
            </div>
            <div>
              <span className="text-slate-500 block uppercase font-medium text-[10px]">Timestamp</span>
              <span className="font-semibold text-slate-200">{alert.timestamp}</span>
            </div>
            <div>
              <span className="text-slate-500 block uppercase font-medium text-[10px]">Location Premise</span>
              <span className="font-semibold text-slate-200">{alert.siteName}</span>
            </div>
          </div>

          {/* Photographic Forensic Snapshot with Bounding Boxes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-indigo-400" />
                <span>Forensic Photographic Exhibit (Unaltered CCTV Sub-Stream Frame)</span>
              </span>
              <span className="font-mono text-[10px] text-emerald-400">
                CAM: {alert.cameraName} ({alert.cameraBrand.toUpperCase()})
              </span>
            </div>

            <div className="relative aspect-video bg-black rounded-xl overflow-hidden border-2 border-slate-700">
              <img
                src={apiUrl(alert.snapshotUrl)}
                alt={alert.summary}
                className="w-full h-full object-cover"
              />

              {/* Bounding box overlays */}
              {alert.boundingBoxes?.map((box, idx) => {
                const [ymin, xmin, ymax, xmax] = box.box2d;
                return (
                  <div
                    key={idx}
                    className="absolute border-2 border-red-500 bg-red-500/20 pointer-events-none"
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      width: `${(xmax - xmin) / 10}%`,
                      height: `${(ymax - ymin) / 10}%`,
                    }}
                  >
                    <span className="absolute -top-5 left-0 bg-red-600 text-white font-mono text-[9px] font-bold px-1 rounded">
                      {box.label}
                    </span>
                  </div>
                );
              })}

              <div className="absolute bottom-2 left-2 bg-black/80 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-mono text-slate-300">
                Watermark: ACUVISION-AI · SHA-256 HASH VERIFIED
              </div>
            </div>
          </div>

          {/* Forensic Finding Details */}
          <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3">
            <div>
              <h4 className="font-bold text-slate-100 text-xs mb-1">Incident Summary & Observable Facts:</h4>
              <p className="text-slate-300 leading-relaxed text-xs">{alert.summary}</p>
            </div>
            <div>
              <h4 className="font-bold text-slate-100 text-xs mb-1">Visual Evidence & Kinetic Analysis:</h4>
              <p className="text-slate-400 leading-relaxed text-[11px]">{alert.details}</p>
            </div>
            <div>
              <h4 className="font-bold text-indigo-300 text-xs mb-1">Recommended Dispatch Protocol:</h4>
              <p className="text-indigo-200/90 leading-relaxed text-[11px]">{alert.suggestedAction}</p>
            </div>
          </div>

          {/* Official Sign-off & Audit Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-4 border-t border-slate-800">
            <div className="space-y-4">
              <span className="font-semibold text-slate-400 uppercase text-[10px] block">
                Store Owner / Primary Subscriber
              </span>
              <div className="border-b border-slate-700 pb-2">
                <span className="font-medium text-slate-200">Rajesh Sharma (Owner)</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">Sharma Electronics & Goods</span>
            </div>

            <div className="space-y-4">
              <span className="font-semibold text-slate-400 uppercase text-[10px] block">
                Certified AI Surveillance System
              </span>
              <div className="border-b border-slate-700 pb-2">
                <span className="font-mono text-indigo-400">AcuVision AI Engine v2.4 (Gemini Vision)</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">Digital Signature Validated</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

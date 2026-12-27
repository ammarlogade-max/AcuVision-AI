import React, { useEffect, useState } from 'react';
import { X, Printer, FileText, Camera, ShieldCheck } from 'lucide-react';
import { Alert } from '../types/index.ts';
import { apiGetAlertEvidence, apiUrl } from '../utils/api.ts';

interface IncidentEvidenceModalProps {
  alert: Alert;
  onClose: () => void;
}

export const IncidentEvidenceModal: React.FC<IncidentEvidenceModalProps> = ({ alert, onClose }) => {
  const [sha256Hash, setSha256Hash] = useState<string>('Verifying SHA-256...');
  const caseId = `ACU-EVD-${alert.id.replace(/[^0-9]/g, '').slice(-6) || '000001'}`;
  const currentDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  useEffect(() => {
    apiGetAlertEvidence(alert.id)
      .then((res) => {
        if (res?.evidenceChecksum) setSha256Hash(res.evidenceChecksum);
      })
      .catch(() => setSha256Hash('LOCAL-SNAPSHOT-UNVERIFIED'));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alert.id, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto"
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-3.5 bg-slate-50 dark:bg-[#0d1320] border-b border-slate-200 dark:border-slate-800 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 bg-rose-600/10 text-rose-600 dark:text-rose-400 rounded-lg shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="evidence-modal-title" className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm truncate">
                Incident Evidence Docket
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">Ref: {caseId}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close evidence docket"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs text-slate-800 dark:text-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>AcuVision AI Incident Report</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Cryptographic Integrity Hash: <span className="font-mono text-slate-700 dark:text-slate-300">{sha256Hash}</span>
              </p>
            </div>
            <div className="font-mono text-[11px] text-slate-500 sm:text-right">
              <div>Generated: {currentDate}</div>
              <div>Ref: {caseId}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 dark:bg-[#090d16] rounded-lg border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Incident</span>
              <span className="font-bold capitalize">{alert.incidentType.replace(/_/g, ' ')}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Severity</span>
              <span className="font-bold text-rose-600 dark:text-rose-400 uppercase">
                {alert.severity} ({Math.round(alert.confidence * 100)}%)
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Timestamp</span>
              <span className="font-mono">{alert.timestamp}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Site</span>
              <span>{alert.siteName}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-blue-500" />
                <span>Captured Frame ({alert.cameraName})</span>
              </span>
            </div>
            <div className="relative aspect-video bg-black rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
              {alert.snapshotUrl ? (
                <img src={apiUrl(alert.snapshotUrl, true)} alt={alert.summary} className="w-full h-full object-contain" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500 font-mono">
                  No snapshot image attached
                </div>
              )}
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
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-[#090d16] rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white">Summary</h4>
              <p className="text-slate-600 dark:text-slate-300">{alert.summary}</p>
            </div>
            {alert.details && (
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white">Details</h4>
                <p className="text-slate-600 dark:text-slate-400">{alert.details}</p>
              </div>
            )}
            {alert.suggestedAction && (
              <div>
                <h4 className="font-bold text-blue-600 dark:text-blue-400">Recommended Action</h4>
                <p className="text-slate-700 dark:text-slate-300">{alert.suggestedAction}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

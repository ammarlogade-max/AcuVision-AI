import { BoundingBox } from './aiInferenceEngine.ts';

export interface TrackedObject {
  trackId: string;
  cameraId: string;
  label: string;
  firstSeenMs: number;
  lastSeenMs: number;
  dwellTimeSeconds: number;
  confidence: number;
  currentBox: [number, number, number, number];
  centroidHistory: Array<{ x: number; y: number; t: number }>;
  state: 'entering' | 'active' | 'loitering' | 'exited';
}

interface TemporalCandidate {
  cameraId: string;
  incidentType: string;
  timestamps: number[];
  confidences: number[];
}

/**
 * Multi-object Centroid Tracker & Multi-Frame Temporal Verification Engine.
 * Correlates detections across frames and suppresses transient 1-frame noise.
 */
export class TrackingEngine {
  private activeTracks: Map<string, TrackedObject> = new Map();
  private temporalCandidates: Map<string, TemporalCandidate> = new Map();
  private trackCounter = 1000;
  private maxDwellBeforeLoiterSec = 15;

  public updateTracks(cameraId: string, detections: BoundingBox[]): TrackedObject[] {
    const now = Date.now();
    const updated: TrackedObject[] = [];

    for (const det of detections) {
      const centroidX = (det.box2d[1] + det.box2d[3]) / 2;
      const centroidY = (det.box2d[0] + det.box2d[2]) / 2;

      let matchedTrack: TrackedObject | null = null;
      for (const track of this.activeTracks.values()) {
        if (track.cameraId === cameraId && track.label === det.label) {
          const lastPoint = track.centroidHistory[track.centroidHistory.length - 1];
          const dist = Math.hypot(centroidX - lastPoint.x, centroidY - lastPoint.y);
          if (dist < 150) {
            matchedTrack = track;
            break;
          }
        }
      }

      if (matchedTrack) {
        matchedTrack.lastSeenMs = now;
        matchedTrack.dwellTimeSeconds = Math.round((now - matchedTrack.firstSeenMs) / 1000);
        matchedTrack.currentBox = det.box2d;
        matchedTrack.centroidHistory.push({ x: centroidX, y: centroidY, t: now });
        if (matchedTrack.centroidHistory.length > 30) matchedTrack.centroidHistory.shift();
        matchedTrack.state = matchedTrack.dwellTimeSeconds >= this.maxDwellBeforeLoiterSec ? 'loitering' : 'active';
        updated.push(matchedTrack);
      } else {
        this.trackCounter++;
        const newTrack: TrackedObject = {
          trackId: `TRK-${this.trackCounter}`,
          cameraId,
          label: det.label,
          firstSeenMs: now,
          lastSeenMs: now,
          dwellTimeSeconds: 0,
          confidence: det.confidence,
          currentBox: det.box2d,
          centroidHistory: [{ x: centroidX, y: centroidY, t: now }],
          state: 'entering',
        };
        this.activeTracks.set(newTrack.trackId, newTrack);
        updated.push(newTrack);
      }
    }

    for (const [id, track] of this.activeTracks.entries()) {
      if (now - track.lastSeenMs > 8000) {
        track.state = 'exited';
        this.activeTracks.delete(id);
      }
    }

    return updated;
  }

  /**
   * Verifies temporal consistency across frames:
   * - Multi-panel storyboards (frameCount > 1) are already temporally verified in 1 pass.
   * - High-confidence (>= 0.80) threats pass immediately.
   * - Lower-confidence single-frame detections require >= 2 sightings within 20s to avoid false alarms.
   */
  public verifyTemporalConsistency(params: {
    cameraId: string;
    incidentType: string;
    confidence: number;
    frameCount: number;
  }): { verified: boolean; hitsInWindow: number } {
    const { cameraId, incidentType, confidence, frameCount } = params;
    if (frameCount > 1 || confidence >= 0.8) {
      return { verified: true, hitsInWindow: Math.max(frameCount, 1) };
    }

    const now = Date.now();
    const key = `${cameraId}:${incidentType}`;
    const existing = this.temporalCandidates.get(key) || {
      cameraId,
      incidentType,
      timestamps: [],
      confidences: [],
    };

    const windowMs = 20_000;
    const recentPairs = existing.timestamps
      .map((t, idx) => ({ t, c: existing.confidences[idx] }))
      .filter((p) => now - p.t <= windowMs);
    recentPairs.push({ t: now, c: confidence });

    this.temporalCandidates.set(key, {
      cameraId,
      incidentType,
      timestamps: recentPairs.map((p) => p.t),
      confidences: recentPairs.map((p) => p.c),
    });

    return {
      verified: recentPairs.length >= 2,
      hitsInWindow: recentPairs.length,
    };
  }

  public getActiveTracks(cameraId?: string): TrackedObject[] {
    const all = Array.from(this.activeTracks.values());
    return cameraId ? all.filter((t) => t.cameraId === cameraId) : all;
  }
}

export const trackingEngine = new TrackingEngine();

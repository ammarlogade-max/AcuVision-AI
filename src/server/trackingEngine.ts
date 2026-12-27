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

/**
 * Phase Z27: Tracking & Temporal Engine
 * Correlates bounding boxes across successive video frames,
 * maintains track histories, and calculates dwell time.
 */
export class TrackingEngine {
  private activeTracks: Map<string, TrackedObject> = new Map();
  private trackCounter = 1000;
  private maxDwellBeforeLoiterSec = 15;

  /**
   * Updates tracks with new detections from a frame
   */
  public updateTracks(cameraId: string, detections: BoundingBox[]): TrackedObject[] {
    const now = Date.now();
    const updated: TrackedObject[] = [];

    for (const det of detections) {
      // Find matching track based on spatial proximity (IoU / centroid distance)
      const centroidX = (det.box2d[1] + det.box2d[3]) / 2;
      const centroidY = (det.box2d[0] + det.box2d[2]) / 2;

      let matchedTrack: TrackedObject | null = null;

      for (const track of this.activeTracks.values()) {
        if (track.cameraId === cameraId && track.label === det.label) {
          const lastPoint = track.centroidHistory[track.centroidHistory.length - 1];
          const dist = Math.hypot(centroidX - lastPoint.x, centroidY - lastPoint.y);
          if (dist < 150) { // Spatial threshold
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

        if (matchedTrack.dwellTimeSeconds >= this.maxDwellBeforeLoiterSec) {
          matchedTrack.state = 'loitering';
        } else {
          matchedTrack.state = 'active';
        }

        updated.push(matchedTrack);
      } else {
        // Create new Track ID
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

    // Evict stale tracks (unseen for > 8 seconds)
    for (const [id, track] of this.activeTracks.entries()) {
      if (now - track.lastSeenMs > 8000) {
        track.state = 'exited';
        this.activeTracks.delete(id);
      }
    }

    return updated;
  }

  public getActiveTracks(cameraId?: string): TrackedObject[] {
    const all = Array.from(this.activeTracks.values());
    if (cameraId) return all.filter(t => t.cameraId === cameraId);
    return all;
  }
}

export const trackingEngine = new TrackingEngine();

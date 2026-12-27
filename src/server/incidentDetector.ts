import { GoogleGenAI, Type } from '@google/genai';
import { assertSafeHttpImageUrl } from './security.ts';
import { trackingEngine } from './trackingEngine.ts';

export interface DetectionResult {
  incidentDetected: boolean;
  incidentType: 'accident' | 'late_night_arrival' | 'fighting' | 'stealing' | 'weapon' | 'loitering' | 'perimeter_intrusion' | 'camera_tamper' | 'fire_smoke' | 'face_concealment' | 'suspicious_package' | 'none';
  confidence: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  details: string;
  suggestedAction: string;
  boundingBoxes?: Array<{
    label: string;
    box2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0-1000
  }>;
  isDemoSimulation?: boolean;
  rateLimited?: boolean;
  analysisError?: boolean;
  modelUsed?: string;
  detectedTimestamp?: string;
  inferenceMs?: number;
  temporalVerified?: boolean;
}

let lastCallTimestamp = 0;
const MIN_CALL_INTERVAL_MS = Number(process.env.GEMINI_MIN_INTERVAL_MS || 2500);

let totalInferences = 0;
let totalInferenceLatencyMs = 0;
let lastModelUsed = '';

export function getIncidentDetectorMetrics() {
  return {
    totalInferences,
    avgInferenceLatencyMs: totalInferences > 0 ? Math.round(totalInferenceLatencyMs / totalInferences) : 0,
    lastModelUsed: lastModelUsed || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  };
}

export async function analyzeSecurityFrame(
  base64Image: string,
  incidentHint?: string,
  frameTimestamps?: string[],
  cameraId: string = 'cam-live'
): Promise<DetectionResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!base64Image) {
    return getNeutralDetection('Empty frame provided for analysis');
  }

  let cleanBase64 = '';
  let mimeType = 'image/jpeg';

  // Check if an HTTP URL was sent (block internal/private SSRF targets)
  if (base64Image.startsWith('http://') || base64Image.startsWith('https://')) {
    try {
      const safeUrl = assertSafeHttpImageUrl(base64Image);
      const response = await fetch(safeUrl.toString());
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer();
        cleanBase64 = Buffer.from(arrayBuffer).toString('base64');
        mimeType = response.headers.get('content-type') || 'image/jpeg';
      } else {
        return getNeutralDetection('Failed to fetch remote camera frame snapshot');
      }
    } catch (err: any) {
      console.warn('Blocked or failed image URL fetch for Gemini analysis:', err?.message);
      return getNeutralDetection(err?.message || 'Failed to fetch remote camera frame snapshot');
    }
  } else {
    // Data URI or raw base64 string
    const match = base64Image.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = match[1];
      cleanBase64 = match[2];
    } else {
      cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
    }
  }

  // Ensure cleanBase64 is non-empty
  if (!cleanBase64 || cleanBase64.startsWith('http') || cleanBase64.length < 50) {
    return getNeutralDetection('Invalid image data stream');
  }

  // If no Gemini API key configured, return honest neutral detection (NO fake canned weapon hallucinations!)
  if (!apiKey) {
    return getNeutralDetection('Gemini API key not configured on server. Real-time edge motion and curfew rules active.');
  }

  // Server-side rate limiter: ensure at least 4.2 seconds between Gemini calls (max 14/min < 15 RPM)
  const now = Date.now();
  const timeSinceLast = now - lastCallTimestamp;
  if (timeSinceLast < MIN_CALL_INTERVAL_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_CALL_INTERVAL_MS - timeSinceLast));
  }
  lastCallTimestamp = Date.now();

  try {
    const ai = new GoogleGenAI({ apiKey });

    const storyboardNote =
      Array.isArray(frameTimestamps) && frameTimestamps.length > 1
        ? `\n\nIMPORTANT TEMPORAL CONTEXT: This image is a chronological storyboard grid (${frameTimestamps.length} panels, left-to-right, top-to-bottom) from one surveillance clip with timestamps [${frameTimestamps.join(', ')}] printed at the top-left of each panel. Inspect EVERY single panel carefully. If ANY panel shows a security threat or safety hazard (fire/flames/smoke haze, sparks, stealing, reaching into cash drawer, fighting, weapon, fall, face concealment, or trespass), set "incidentDetected": true and set "detectedTimestamp" to the exact [MM:SS] timestamp label of the panel where the incident is most clearly visible.`
        : '';

    const prompt = `You are AcuVision AI, an edge CCTV security incident analyzer.
Inspect this surveillance camera frame for high-risk anomalies, security threats, and safety incidents.${storyboardNote}
Identify if any of these specific anomalies are present:

1. "fighting": Violent physical altercation, two or more people pushing, striking, grappling, wrestling, physical struggle, aggression, or throwing punches. If you see individuals engaged in physical confrontation or brawl, flag as "fighting" (severity: "critical" or "high", incidentDetected: true) and draw bounding boxes around subjects.
2. "weapon": Any knife, blade, kitchen knife, box cutter, firearm, club, or dangerous weapon displayed or brandished.
3. "accident": Human slips, falls, person lying on the ground/floor, head injury posture, medical collapse, or vehicle crash. If someone is horizontal on the floor or slumped over unnaturally, classify as "accident" (severity: "critical").
4. "late_night_arrival": After-hours entrance, person in pitch-dark or infrared illuminated environment, or curfew window trespasser.
5. "stealing": Shoplifting, reaching into cashier drawer, pocketing merchandise or valuables, stuffing items into a jacket/backpack, or purse snatching.
6. "fire_smoke": Visible open flames, lighter flame, smoke haze, or electrical fire hazard.
7. "face_concealment": Individual covering or concealing their face, mouth, or nose with cloth, fabric, handkerchief, scarf, shirt/collar pulled over mouth, mask, balaclava, ski mask, bandanna, or motorcycle helmet. If a person is holding a cloth or fabric in front of their mouth or nose or actively hiding their facial identity from the surveillance camera, classify as "face_concealment" (severity: "high" or "critical", incidentDetected: true) and draw bounding boxes around their face and upper body.
8. "camera_tamper": Hand or object physically covering, spraying, or blocking the camera lens.
9. "loitering": Prolonged hovering in restricted doorways or ATMs.
10. "perimeter_intrusion": Climbing or jumping across fences, gates, or virtual tripwire lines.
11. "none": Normal everyday civilian activity with no threat, fight, weapon, fall, or anomaly.

Return ONLY a valid JSON object matching the requested schema. If no genuine security threat is visible in the frame, set "incidentDetected": false and "incidentType": "none". Never hallucinate a weapon or critical threat if not clearly visible.`;

    const configuredModel = process.env.GEMINI_MODEL?.trim();
    const modelsToTry = configuredModel
      ? [configuredModel, 'gemini-3.5-flash-lite', 'gemini-flash-latest'].filter((v, i, a) => a.indexOf(v) === i)
      : ['gemini-3.5-flash-lite', 'gemini-flash-latest'];
    let lastError: any = null;
    let response: any = null;
    let usedModel = '';

    const inferenceStartedAt = Date.now();
    for (const model of modelsToTry) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                incidentDetected: { type: Type.BOOLEAN },
                incidentType: {
                  type: Type.STRING,
                  enum: [
                    'accident',
                    'late_night_arrival',
                    'fighting',
                    'stealing',
                    'weapon',
                    'loitering',
                    'perimeter_intrusion',
                    'camera_tamper',
                    'fire_smoke',
                    'face_concealment',
                    'suspicious_package',
                    'none',
                  ],
                },
                confidence: { type: Type.NUMBER },
                severity: {
                  type: Type.STRING,
                  enum: ['low', 'medium', 'high', 'critical'],
                },
                summary: { type: Type.STRING },
                details: { type: Type.STRING },
                suggestedAction: { type: Type.STRING },
                detectedTimestamp: { type: Type.STRING },
                boundingBoxes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      box2d: {
                        type: Type.ARRAY,
                        items: { type: Type.NUMBER },
                      },
                    },
                    required: ['label', 'box2d'],
                  },
                },
              },
              required: [
                'incidentDetected',
                'incidentType',
                'confidence',
                'severity',
                'summary',
                'details',
                'suggestedAction',
              ],
            },
          },
        });

        if (response && response.text) {
          usedModel = model;
          break; // Successfully generated content!
        }
      } catch (err: any) {
        lastError = err;
        console.warn(`[AcuVision AI Vision: ${model} failed, attempting fallback]:`, err.status || err.message?.substring(0, 120));
      }
    }

    if (!response || !response.text) {
      throw lastError || new Error('All vision models temporarily unavailable');
    }

    lastCallTimestamp = Date.now();
    const inferenceMs = Math.max(1, lastCallTimestamp - inferenceStartedAt);
    totalInferences++;
    totalInferenceLatencyMs += inferenceMs;
    lastModelUsed = usedModel;

    const parsed: DetectionResult = JSON.parse(response.text || '{}');

    // Confidence & multi-frame temporal gate to suppress transient false alarms
    if (parsed.incidentDetected && parsed.incidentType !== 'none') {
      const conf = Number(parsed.confidence || 0);
      if (conf < 0.55) {
        return {
          ...parsed,
          incidentDetected: false,
          incidentType: 'none',
          severity: 'low',
          temporalVerified: false,
          inferenceMs,
          modelUsed: usedModel,
          summary: 'Low-confidence anomaly suppressed.',
          details: `Detected ${parsed.incidentType} at ${Math.round(conf * 100)}% confidence (below 55% threshold).`,
        };
      }

      const temporal = trackingEngine.verifyTemporalConsistency({
        cameraId,
        incidentType: parsed.incidentType,
        confidence: conf,
        frameCount: Array.isArray(frameTimestamps) ? frameTimestamps.length : 1,
      });

      if (!temporal.verified) {
        return {
          ...parsed,
          incidentDetected: false,
          incidentType: 'none',
          temporalVerified: false,
          inferenceMs,
          modelUsed: usedModel,
          summary: 'Candidate anomaly awaiting multi-frame confirmation.',
          details: `${parsed.summary} (Confidence ${Math.round(conf * 100)}% requires 2nd corroborating frame to prevent false alarm.)`,
        };
      }

      return { ...parsed, modelUsed: usedModel, inferenceMs, temporalVerified: true };
    }

    return { ...parsed, modelUsed: usedModel, inferenceMs, temporalVerified: false };
  } catch (err: any) {
    lastCallTimestamp = Date.now();
    const rawMsg = err?.message || 'Temporarily unavailable';
    console.error('[Gemini Vision API Error]:', rawMsg);
    if (rawMsg.includes('429') || err?.status === 429 || rawMsg.toLowerCase().includes('quota') || rawMsg.toLowerCase().includes('resource_exhausted')) {
      return {
        incidentDetected: false,
        incidentType: 'none',
        confidence: 0,
        severity: 'low',
        rateLimited: true,
        analysisError: true,
        summary: 'Gemini API rate limit or daily quota reached (HTTP 429).',
        details: `Gemini response: ${rawMsg.slice(0, 220)}. Wait ~60 seconds before scanning again or check your Google AI Studio quota/billing.`,
        suggestedAction: 'Pause Auto-Patrol for 60 seconds or use a Gemini API key with available quota.',
      };
    }
    return {
      ...getNeutralDetection(`AI Vision evaluation error: ${rawMsg.slice(0, 220)}`),
      analysisError: true,
    };
  }
}

function getNeutralDetection(message: string): DetectionResult {
  return {
    incidentDetected: false,
    incidentType: 'none',
    confidence: 0,
    severity: 'low',
    summary: 'No active threat identified in this sampled frame.',
    details: message,
    suggestedAction: 'Continue surveillance monitoring.',
  };
}

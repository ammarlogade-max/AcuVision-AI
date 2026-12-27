import React, { useState, useRef, useEffect } from 'react';
import { 
  Camera, Play, Pause, Video, Crosshair, 
  Sparkles, RefreshCw, Volume2, VolumeX, ShieldAlert, Upload, 
  Clock, CheckCircle2, AlertTriangle, Maximize2, Minimize2, X,
  Radio, Wifi, Eye
} from 'lucide-react';
import { Camera as CameraType, Alert, IncidentType } from '../types/index.ts';
import { stopAllAlertSounds, subscribeAlarmState, toggleAlarmMuted } from '../utils/audioAlert.ts';
import { apiFetch, apiUrl } from '../utils/api.ts';

interface LiveCameraPlayerProps {
  cameras: CameraType[];
  selectedCameraId?: string;
  onAlertTriggered: (alert: Alert) => void;
}

export interface VideoTimelineIncident {
  id: string;
  timestampSeconds: number;
  formattedTime: string;
  incidentType: IncidentType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  confidence: number;
  snapshotUrl: string;
  boundingBoxes?: Array<{
    label: string;
    box2d: [number, number, number, number];
  }>;
}

export const LiveCameraPlayer: React.FC<LiveCameraPlayerProps> = ({
  cameras,
  selectedCameraId,
  onAlertTriggered,
}) => {
  const [activeCamId, setActiveCamId] = useState<string>(selectedCameraId || (cameras[0]?.id ?? ''));
  const activeCamera = cameras.find((c) => c.id === activeCamId) || cameras[0] || null;

  // Real stream modes only: Webcam/Phone camera, IP RTSP stream, or Real CCTV Video recording
  const [feedMode, setFeedMode] = useState<'webcam' | 'ip_stream' | 'video_upload'>(
    activeCamera?.rtspUrl ? 'ip_stream' : 'webcam'
  );

  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastDetection, setLastDetection] = useState<any>(null);
  const [showZoneOverlay, setShowZoneOverlay] = useState(true);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);

  // IP Stream URL State
  const [ipStreamUrl, setIpStreamUrl] = useState<string>(
    activeCamera?.rtspUrl 
      ? (activeCamera.rtspUrl.startsWith('http') ? activeCamera.rtspUrl : apiUrl(`/api/cameras/${activeCamera.id}/live-stream`))
      : ''
  );
  const [ipStreamName, setIpStreamName] = useState<string>(activeCamera?.name || 'Live CCTV Feed');
  const [isIpStreamConnected, setIsIpStreamConnected] = useState<boolean>(false);
  const [ipStreamError, setIpStreamError] = useState<string | null>(null);
  const ipStreamVideoRef = useRef<HTMLVideoElement>(null);

  // Video Upload & Playback States
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string>('');
  const [uploadedVideoName, setUploadedVideoName] = useState<string>('');
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoTimelineEvents, setVideoTimelineEvents] = useState<VideoTimelineIncident[]>([]);
  const [isVideoAutoPatrol, setIsVideoAutoPatrol] = useState(false);
  const [isLoopingVideo, setIsLoopingVideo] = useState(true);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Auto patrol & 1-pass video scan state
  const [isAutoScanning, setIsAutoScanning] = useState(false);
  const [isFullScanning, setIsFullScanning] = useState(false);
  const [fullScanProgress, setFullScanProgress] = useState<string>('');
  const autoScanTimerRef = useRef<NodeJS.Timeout | null>(null);
  const videoScanTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isAnalyzingRef = useRef(false);
  const prevMotionSampleRef = useRef<Uint8ClampedArray | null>(null);
  const lastMotionTriggerAtRef = useRef<number>(0);
  const pendingAutoOnePassRef = useRef<boolean>(false);
  const hasScannedCurrentVideoRef = useRef<boolean>(false);
  const triggerAiDetectionRef = useRef<() => Promise<void>>(async () => {});

  const videoRef = useRef<HTMLVideoElement>(null);
  const uploadedVideoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Global alarm playback/mute state
  const [alarmState, setAlarmState] = useState<{ isPlaying: boolean; isMuted: boolean }>({
    isPlaying: false,
    isMuted: false,
  });

  useEffect(() => {
    return subscribeAlarmState(setAlarmState);
  }, []);

  // Update active camera state if parent selection changes
  useEffect(() => {
    if (selectedCameraId) {
      setActiveCamId(selectedCameraId);
      const cam = cameras.find((c) => c.id === selectedCameraId);
      if (cam) {
        setIpStreamName(cam.name);
        if (cam.id.startsWith('cam-device-')) {
          setFeedMode('webcam');
          startWebcam();
        } else if (cam.rtspUrl) {
          setIpStreamUrl(cam.rtspUrl.startsWith('http') ? cam.rtspUrl : apiUrl(`/api/cameras/${cam.id}/live-stream`));
          setFeedMode('ip_stream');
        }
      }
    }
  }, [selectedCameraId, cameras]);

  // Clean up webcam MediaStream & blob object URLs on unmount
  useEffect(() => {
    return () => {
      stopWebcam();
      if (autoScanTimerRef.current) clearInterval(autoScanTimerRef.current);
      if (videoScanTimerRef.current) clearInterval(videoScanTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedVideoUrl && uploadedVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedVideoUrl);
      }
    };
  }, [uploadedVideoUrl]);

  // Stop streams when switching modes
  useEffect(() => {
    if (feedMode !== 'webcam') {
      stopWebcam();
      setIsAutoScanning(false);
    }
    if (feedMode !== 'video_upload') {
      setIsVideoAutoPatrol(false);
      if (uploadedVideoRef.current) {
        uploadedVideoRef.current.pause();
      }
    }
  }, [feedMode]);

  // Webcam continuous scanning (throttled to 6.5s to respect free-tier RPM quota)
  useEffect(() => {
    if (isAutoScanning && isWebcamActive) {
      triggerAiDetectionRef.current();
      const interval = setInterval(() => {
        triggerAiDetectionRef.current();
      }, 6500);
      autoScanTimerRef.current = interval;
      return () => clearInterval(interval);
    } else {
      if (autoScanTimerRef.current) {
        clearInterval(autoScanTimerRef.current);
      }
    }
  }, [isAutoScanning, isWebcamActive]);

  // Video playback continuous motion-aware auto-patrol (triggers 1-pass full scan once, then monitors motion every 500ms with 2.6s cooldown)
  useEffect(() => {
    if (isVideoAutoPatrol && feedMode === 'video_upload') {
      const v = uploadedVideoRef.current;
      if (v && v.paused) {
        v.play().catch(() => {
          v.muted = true;
          v.play().catch(() => {});
        });
        setIsVideoPlaying(true);
      }

      if (!hasScannedCurrentVideoRef.current && uploadedVideoUrl && !isFullScanning) {
        void runFullVideoOnePassScan({ keepPlayingAfter: true });
      }

      prevMotionSampleRef.current = null;
      lastMotionTriggerAtRef.current = 0;

      const motionCanvas = document.createElement('canvas');
      motionCanvas.width = 128;
      motionCanvas.height = 72;
      const motionCtx = motionCanvas.getContext('2d', { willReadFrequently: true });

      const interval = setInterval(() => {
        const video = uploadedVideoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0 || isAnalyzingRef.current) return;
        const now = Date.now();
        if (now - lastMotionTriggerAtRef.current < 2600) return;

        let motionScore = 0;
        let meanLuma = 255;
        if (motionCtx) {
          motionCtx.drawImage(video, 0, 0, 128, 72);
          const frameData = motionCtx.getImageData(0, 0, 128, 72).data;
          let lumaSum = 0;
          let lumaCount = 0;
          for (let i = 0; i < frameData.length; i += 32) {
            lumaSum += (frameData[i] + frameData[i + 1] + frameData[i + 2]) / 3;
            lumaCount++;
          }
          meanLuma = lumaCount > 0 ? lumaSum / lumaCount : 0;

          if (meanLuma < 4) {
            return;
          }

          if (!prevMotionSampleRef.current) {
            motionScore = 100;
          } else {
            let diff = 0;
            let count = 0;
            for (let i = 0; i < frameData.length; i += 16) {
              diff += Math.abs(frameData[i] - prevMotionSampleRef.current[i]);
              count++;
            }
            motionScore = count > 0 ? diff / count : 0;
          }
          prevMotionSampleRef.current = new Uint8ClampedArray(frameData);
        }

        // Trigger immediately on motion spike OR heartbeat fallback every 4.5s
        if (motionScore > 3.5 || now - lastMotionTriggerAtRef.current >= 4500) {
          lastMotionTriggerAtRef.current = now;
          void triggerAiDetectionRef.current();
        }
      }, 500);

      videoScanTimerRef.current = interval;
      return () => {
        clearInterval(interval);
      };
    } else {
      if (videoScanTimerRef.current) {
        clearInterval(videoScanTimerRef.current);
      }
    }
  }, [isVideoAutoPatrol, feedMode]);

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 }, 
          height: { ideal: 720 },
          facingMode: { ideal: 'environment' },
        },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsWebcamActive(true);
      }
    } catch (err) {
      console.warn('Environment camera failed, falling back to default:', err);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          setIsWebcamActive(true);
        }
      } catch (err2) {
        console.warn('Webcam permission denied or unavailable:', err2);
        setVideoUploadError('Camera access was not granted or is unavailable on this device. Please allow camera permissions in your browser or connect an IP camera.');
      }
    }
  };

  const stopWebcam = () => {
    setIsAutoScanning(false);
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
      setIsWebcamActive(false);
    }
  };

  const processVideoFile = (file: File) => {
    setVideoUploadError(null);
    if (!file) return;

    if (file.size > 500 * 1024 * 1024) {
      setVideoUploadError('Video file exceeds 500MB limit. Please upload a shorter clip or compress to MP4.');
      return;
    }

    try {
      const url = URL.createObjectURL(file);
      pendingAutoOnePassRef.current = true;
      hasScannedCurrentVideoRef.current = false;
      setUploadedVideoUrl(url);
      setUploadedVideoName(file.name);
      setFeedMode('video_upload');
      setVideoTimelineEvents([]);
      setLastDetection(null);
      setIsVideoPlaying(false);
      setVideoCurrentTime(0);
      setVideoUploadError(null);
    } catch (err) {
      console.error('Failed to create object URL for video:', err);
      setVideoUploadError('Could not read this video file. Please try another MP4, WebM, or MOV video.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processVideoFile(file);
    }
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processVideoFile(file);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Capture current frame and send to Gemini Vision API /api/detect-incident
  const triggerAiDetection = async () => {
    if (isAnalyzingRef.current) return;
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    let base64Image = '';
    let captureTimestampSec = 0;

    try {
      if (feedMode === 'webcam' && videoRef.current) {
        const v = videoRef.current;
        if (v.readyState < 2 || v.videoWidth === 0) {
          setLastDetection({
            incidentDetected: false,
            incidentType: 'none',
            confidence: 0,
            severity: 'low',
            analysisError: true,
            summary: 'Webcam stream is still initializing.',
            details: 'Wait a moment for the live video frame to appear, then run AI analysis again.',
          });
          return;
        }
        const scale = Math.min(1, 960 / v.videoWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let sum = 0;
          let cnt = 0;
          for (let i = 0; i < pixels.length; i += 256) {
            sum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
            cnt++;
          }
          if (cnt > 0 && sum / cnt < 4) {
            return;
          }
          base64Image = canvas.toDataURL('image/jpeg', 0.8);
        }
      } else if (feedMode === 'video_upload' && uploadedVideoRef.current) {
        const v = uploadedVideoRef.current;
        captureTimestampSec = v.currentTime;
        if (v.readyState < 2 || v.videoWidth === 0) {
          setLastDetection({
            incidentDetected: false,
            incidentType: 'none',
            confidence: 0,
            severity: 'low',
            analysisError: true,
            summary: 'Video frame could not be decoded yet.',
            details: 'If your video is H.265/HEVC or still loading, wait a second or convert it to standard H.264 MP4.',
          });
          return;
        }
        const scale = Math.min(1, 960 / v.videoWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let sum = 0;
          let cnt = 0;
          for (let i = 0; i < pixels.length; i += 256) {
            sum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
            cnt++;
          }
          if (cnt > 0 && sum / cnt < 4) {
            return;
          }
          base64Image = canvas.toDataURL('image/jpeg', 0.8);
        }
      } else if (feedMode === 'ip_stream') {
        if (activeCamera) {
          try {
            const snapRes = await apiFetch(`/api/cameras/${activeCamera.id}/snapshot`);
            const ctype = snapRes.headers.get('content-type') || '';
            if (snapRes.ok && (ctype.includes('image/jpeg') || ctype.includes('image/png'))) {
              const blob = await snapRes.blob();
              base64Image = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.readAsDataURL(blob);
              });
            }
          } catch {
            // handled below
          }
        }
        if (!base64Image && ipStreamVideoRef.current && ipStreamVideoRef.current.readyState >= 2 && ipStreamVideoRef.current.videoWidth > 0) {
          const v = ipStreamVideoRef.current;
          const scale = Math.min(1, 960 / v.videoWidth);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            try {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              base64Image = canvas.toDataURL('image/jpeg', 0.8);
            } catch {
              base64Image = '';
            }
          }
        }
        if (!base64Image) {
          setLastDetection({
            incidentDetected: false,
            incidentType: 'none',
            confidence: 0,
            severity: 'low',
            analysisError: true,
            summary: 'Live IP stream snapshot unavailable.',
            details: 'Camera has no reachable RTSP frame yet. Connect a public RTSP feed, run the Edge Agent, or test with Device Webcam / Video Upload.',
          });
          return;
        }
      }

      if (!base64Image) {
        return;
      }

      let data: any = null;
      try {
        const res = await apiFetch('/api/detect-incident', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: base64Image,
            incidentHint: 'auto',
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const text = await res.text();
          if (text.trim().startsWith('{')) {
            data = JSON.parse(text);
          }
        }
      } catch (fetchErr) {
        console.warn('[AcuVision AI] Detection request error:', fetchErr);
      }

      if (!data) {
        data = {
          incidentDetected: false,
          incidentType: 'none',
          confidence: 0,
          severity: 'low',
          analysisError: true,
          summary: 'Backend AI detection endpoint did not return a response.',
          details: 'Check that your Render backend is awake and VITE_API_BASE_URL is configured.',
          suggestedAction: 'Retry once the backend finishes waking up.',
        };
      }

      if (data.rateLimited) {
        setIsVideoAutoPatrol(false);
        setIsAutoScanning(false);
      }

      setLastDetection(data);

      if (data.incidentDetected && data.incidentType !== 'none') {
        const incidentTimeStr = feedMode === 'video_upload' 
          ? `Video @ ${formatSeconds(captureTimestampSec)}`
          : 'Just now';

        const newAlert: Alert = {
          id: `alt-${Date.now()}`,
          cameraId: activeCamera?.id || 'cam-live',
          cameraName: feedMode === 'video_upload' ? `Video: ${uploadedVideoName}` : (activeCamera?.name || 'Live Camera Feed'),
          cameraBrand: activeCamera?.brand || 'hikvision',
          siteId: 'site-01',
          siteName: 'My Facility CCTV',
          timestamp: incidentTimeStr,
          incidentType: data.incidentType,
          severity: data.severity || 'high',
          status: 'new',
          confidence: data.confidence || 0.95,
          summary: data.summary || 'Security incident detected by AcuVision AI.',
          details: data.details || 'Automated visual analysis identified anomaly in live footage.',
          suggestedAction: data.suggestedAction || 'Review incident and verify camera location.',
          snapshotUrl: base64Image,
          boundingBoxes: data.boundingBoxes,
        };

        onAlertTriggered(newAlert);

        if (feedMode === 'video_upload') {
          const bookmark: VideoTimelineIncident = {
            id: `bm-${Date.now()}`,
            timestampSeconds: captureTimestampSec,
            formattedTime: formatSeconds(captureTimestampSec),
            incidentType: data.incidentType,
            severity: data.severity || 'high',
            summary: data.summary,
            confidence: data.confidence,
            snapshotUrl: base64Image,
            boundingBoxes: data.boundingBoxes,
          };
          setVideoTimelineEvents((prev) => [bookmark, ...prev]);
        }
      }
    } catch (err) {
      console.warn('AI analysis handled safely:', err);
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  };

  triggerAiDetectionRef.current = triggerAiDetection;

  /**
   * 1-Pass Full Video Scan:
   * Samples up to 9 evenly spaced keyframes across the entire uploaded video on an offscreen
   * element, packs them into a single chronological storyboard JPEG, and detects in ONE pass.
   */
  const runFullVideoOnePassScan = async (options?: { keepPlayingAfter?: boolean }) => {
    if (!uploadedVideoUrl || isFullScanning || isAnalyzingRef.current) return;
    pendingAutoOnePassRef.current = false;
    const keepPlaying = Boolean(options?.keepPlayingAfter);
    if (!keepPlaying) {
      setIsVideoAutoPatrol(false);
    }
    setIsFullScanning(true);
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setFullScanProgress('Sampling full video timeline (1-Pass AI Scan)...');

    const offVideo = document.createElement('video');
    offVideo.muted = true;
    offVideo.playsInline = true;
    offVideo.preload = 'auto';

    try {
      await new Promise<void>((resolve, reject) => {
        offVideo.onloadeddata = () => resolve();
        offVideo.onerror = () => reject(new Error('Could not decode uploaded video.'));
        offVideo.src = uploadedVideoUrl;
      });

      const dur = offVideo.duration || 0;
      if (!dur || offVideo.videoWidth === 0) {
        throw new Error('Video has invalid duration or unsupported codec.');
      }

      // Sample up to 9 frames evenly across the whole clip (covers ~1 frame/sec on 10s videos)
      const sampleCount = Math.min(9, Math.max(4, Math.ceil(dur / 1.2)));
      const timestamps: number[] = [];
      for (let i = 0; i < sampleCount; i++) {
        const ratio = sampleCount === 1 ? 0.5 : 0.06 + (0.90 * i) / (sampleCount - 1);
        const t = Math.min(dur - 0.1, dur * ratio);
        timestamps.push(Math.max(0, Number(t.toFixed(2))));
      }

      const panelW = 384;
      const panelH = 216;
      const frames: Array<{ timeSec: number; label: string; canvas: HTMLCanvasElement; motionScore: number; meanLuma: number }> = [];
      let prevSample: Uint8ClampedArray | null = null;

      for (const ts of timestamps) {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 1500);
          const onSeeked = () => {
            clearTimeout(timeout);
            offVideo.removeEventListener('seeked', onSeeked);
            resolve();
          };
          offVideo.addEventListener('seeked', onSeeked);
          offVideo.currentTime = ts;
        });

        const c = document.createElement('canvas');
        c.width = panelW;
        c.height = panelH;
        const cctx = c.getContext('2d', { willReadFrequently: true });
        if (cctx) {
          cctx.drawImage(offVideo, 0, 0, panelW, panelH);
          const pixels = cctx.getImageData(0, 0, panelW, panelH).data;
          let lumaSum = 0;
          let lumaCnt = 0;
          for (let i = 0; i < pixels.length; i += 64) {
            lumaSum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
            lumaCnt++;
          }
          const meanLuma = lumaCnt > 0 ? lumaSum / lumaCnt : 0;

          let motionScore = 0;
          if (prevSample) {
            let diff = 0;
            let cnt = 0;
            for (let i = 0; i < pixels.length; i += 64) {
              diff += Math.abs(pixels[i] - prevSample[i]);
              cnt++;
            }
            motionScore = cnt > 0 ? diff / cnt : 0;
          }
          prevSample = new Uint8ClampedArray(pixels);
          frames.push({ timeSec: ts, label: formatSeconds(ts), canvas: c, motionScore, meanLuma });
        }
      }

      // Drop pitch-black transition frames if valid lit frames exist
      const nonBlackFrames = frames.filter((f) => f.meanLuma >= 4);
      const selected = nonBlackFrames.length > 0 ? nonBlackFrames : frames;
      if (selected.length === 0) {
        throw new Error('Could not extract video keyframes.');
      }

      setFullScanProgress(`Inspecting all ${selected.length} keyframes in 1 pass...`);

      const cols = Math.min(3, selected.length);
      const rows = Math.ceil(selected.length / cols);
      const gridCanvas = document.createElement('canvas');
      gridCanvas.width = panelW * cols;
      gridCanvas.height = panelH * rows;
      const gctx = gridCanvas.getContext('2d');
      if (!gctx) throw new Error('Canvas unavailable');

      gctx.fillStyle = '#090d16';
      gctx.fillRect(0, 0, gridCanvas.width, gridCanvas.height);

      selected.forEach((f, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = col * panelW;
        const y = row * panelH;
        gctx.drawImage(f.canvas, x, y, panelW, panelH);
        gctx.fillStyle = 'rgba(0,0,0,0.78)';
        gctx.fillRect(x + 6, y + 6, 56, 20);
        gctx.fillStyle = '#ffffff';
        gctx.font = 'bold 12px monospace';
        gctx.fillText(f.label, x + 12, y + 20);
      });

      const storyboardBase64 = gridCanvas.toDataURL('image/jpeg', 0.84);
      const frameLabels = selected.map((f) => f.label);

      const res = await apiFetch('/api/detect-incident', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: storyboardBase64,
          incidentHint: 'auto',
          frameTimestamps: frameLabels,
        }),
      });

      if (!res.ok) {
        throw new Error(`Detection server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      hasScannedCurrentVideoRef.current = true;
      // Omit storyboard grid box coordinates when rendering over single jumped frame
      setLastDetection({ ...data, boundingBoxes: undefined });

      if (data.incidentDetected && data.incidentType !== 'none') {
        const cleanedTs = typeof data.detectedTimestamp === 'string'
          ? data.detectedTimestamp.replace(/[\[\]\s]/g, '')
          : '';
        const matchedFrame = cleanedTs
          ? selected.find((f) => f.label === cleanedTs || cleanedTs.includes(f.label))
          : undefined;
        const peakFrame =
          matchedFrame ||
          [...selected].sort((a, b) => b.motionScore - a.motionScore)[0] ||
          selected[selected.length - 1];

        const peakBase64 = peakFrame.canvas.toDataURL('image/jpeg', 0.88);
        const incidentTimeStr = `Video @ ${peakFrame.label}`;

        const newAlert: Alert = {
          id: `alt-${Date.now()}`,
          cameraId: activeCamera?.id || 'cam-live',
          cameraName: `Video: ${uploadedVideoName}`,
          cameraBrand: activeCamera?.brand || 'hikvision',
          siteId: 'site-01',
          siteName: 'Monitored Facility',
          timestamp: incidentTimeStr,
          incidentType: data.incidentType,
          severity: data.severity || 'high',
          status: 'new',
          confidence: data.confidence || 0.95,
          summary: data.summary || 'Security incident detected in uploaded video.',
          details: data.details || `Detected across frames [${frameLabels.join(', ')}].`,
          suggestedAction: data.suggestedAction || 'Review flagged footage immediately.',
          snapshotUrl: peakBase64,
        };

        onAlertTriggered(newAlert);

        const bookmark: VideoTimelineIncident = {
          id: `bm-${Date.now()}`,
          timestampSeconds: peakFrame.timeSec,
          formattedTime: peakFrame.label,
          incidentType: data.incidentType,
          severity: data.severity || 'high',
          summary: data.summary,
          confidence: data.confidence,
          snapshotUrl: peakBase64,
        };
        setVideoTimelineEvents((prev) => [bookmark, ...prev]);
        if (!keepPlaying) {
          jumpToVideoTime(peakFrame.timeSec);
        }
      }
    } catch (err: any) {
      setLastDetection({
        incidentDetected: false,
        incidentType: 'none',
        confidence: 0,
        severity: 'low',
        analysisError: true,
        summary: '1-Pass video scan encountered an error.',
        details: err?.message || 'Could not scan video.',
      });
    } finally {
      offVideo.src = '';
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
      setIsFullScanning(false);
      setFullScanProgress('');
    }
  };

  const toggleVideoPlay = () => {
    if (uploadedVideoRef.current) {
      if (uploadedVideoRef.current.paused) {
        uploadedVideoRef.current.play();
        setIsVideoPlaying(true);
      } else {
        uploadedVideoRef.current.pause();
        setIsVideoPlaying(false);
      }
    }
  };

  const handleVideoSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (uploadedVideoRef.current) {
      uploadedVideoRef.current.currentTime = time;
      setVideoCurrentTime(time);
    }
  };

  const jumpToVideoTime = (sec: number) => {
    if (uploadedVideoRef.current) {
      uploadedVideoRef.current.currentTime = sec;
      uploadedVideoRef.current.pause();
      setIsVideoPlaying(false);
      setVideoCurrentTime(sec);
    }
  };

  return (
    <div className={`overflow-hidden transition-all ${
      isPlayerFullscreen
        ? 'fixed inset-0 z-50 bg-black flex flex-col'
        : 'bg-slate-900 border border-slate-800 rounded-2xl shadow-xl'
    }`}>
      {/* Top Stream Control Bar */}
      <div className="flex flex-wrap items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 border-b border-slate-800 bg-slate-950/90 gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {isPlayerFullscreen && (
            <button
              onClick={() => setIsPlayerFullscreen(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Exit Fullscreen (वापस जाएं)</span>
            </button>
          )}

          <div className="flex items-center gap-2 truncate">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="font-semibold text-slate-100 text-xs sm:text-sm truncate">
              {feedMode === 'video_upload' 
                ? (uploadedVideoName ? `CCTV Video: ${uploadedVideoName}` : 'Upload CCTV Video') 
                : feedMode === 'webcam'
                ? 'Device Live Camera / Webcam'
                : (activeCamera?.name || ipStreamName)}
            </span>
          </div>

          <span className="text-xs text-slate-400 hidden sm:inline">·</span>
          <span className="text-xs font-mono text-slate-400 hidden sm:inline uppercase">
            {feedMode === 'video_upload' 
              ? 'REAL RECORDED FOOTAGE' 
              : feedMode === 'webcam'
              ? 'PHONE / WEBCAM LIVE'
              : (activeCamera ? `${activeCamera.brand} · Sub-stream` : 'RTSP STREAM')}
          </span>
        </div>

        {/* Real Stream Mode Switcher */}
        <div className="flex items-center gap-2 text-xs w-full sm:w-auto overflow-x-auto scrollbar-none pb-0.5 sm:pb-0">
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 shrink-0">
            <button
              onClick={() => {
                setFeedMode('webcam');
                startWebcam();
              }}
              className={`flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                feedMode === 'webcam'
                  ? 'bg-indigo-600 text-white shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Real Camera / Phone</span>
            </button>

            <button
              onClick={() => setFeedMode('ip_stream')}
              className={`flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                feedMode === 'ip_stream'
                  ? 'bg-indigo-600 text-white shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>IP RTSP Stream</span>
            </button>

            <button
              onClick={() => {
                setFeedMode('video_upload');
                fileInputRef.current?.click();
              }}
              className={`flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                feedMode === 'video_upload'
                  ? 'bg-indigo-600 text-white shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Click to select real CCTV MP4, WebM, or MOV video footage"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Video (फ़ाइल चुनें)</span>
            </button>
          </div>

          <button
            onClick={() => setShowZoneOverlay(!showZoneOverlay)}
            className={`p-1.5 rounded-lg border text-xs transition-colors flex items-center gap-1.5 ${
              showZoneOverlay
                ? 'bg-slate-800 border-slate-700 text-indigo-400'
                : 'bg-slate-950 border-slate-800 text-slate-500'
            }`}
            title="Toggle Restricted Zone Overlay"
          >
            <Crosshair className="w-4 h-4" />
            <span className="hidden md:inline">Restricted Zone</span>
          </button>
        </div>
      </div>

      {/* Main Video Viewport */}
      <div 
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative aspect-video bg-black flex items-center justify-center overflow-hidden group ${
          isDraggingOver ? 'ring-4 ring-indigo-500 ring-inset' : ''
        }`}
      >
        {/* Drag and Drop Visual Highlight Overlay */}
        {isDraggingOver && (
          <div className="absolute inset-0 bg-indigo-950/90 backdrop-blur-sm border-4 border-dashed border-indigo-400 flex flex-col items-center justify-center text-center p-6 z-30 animate-in fade-in">
            <Upload className="w-12 h-12 text-indigo-300 animate-bounce mb-2" />
            <h3 className="text-base font-bold text-white">Drop your CCTV Video File Here</h3>
            <p className="text-xs text-indigo-200 mt-1">Accepts MP4, WebM, MOV, and MKV footage</p>
          </div>
        )}

        {/* FEED MODE 1: WEBCAM / PHONE CAMERA */}
        {feedMode === 'webcam' && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${isWebcamActive ? 'block' : 'hidden'}`}
            />
            {!isWebcamActive && (
              <div className="p-6 text-center space-y-3 z-10 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
                  <Camera className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Test With Device Camera / Phone</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Activate your device's camera to immediately test live stream capture and real Gemini AI anomaly detection.
                  </p>
                </div>
                <button
                  onClick={startWebcam}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
                >
                  Start Camera Feed
                </button>
              </div>
            )}
          </>
        )}

        {/* FEED MODE 2: IP RTSP STREAM */}
        {feedMode === 'ip_stream' && (
          <>
            {activeCamera ? (
              <img
                src={apiUrl(`/api/cameras/${activeCamera.id}/live-stream`, true)}
                alt={activeCamera.name}
                className="w-full h-full object-contain"
                onError={() => {
                  setIpStreamError(`Live stream connection for ${activeCamera.name} is offline. If camera is on local Wi-Fi, run AcuVision Connector on site or use your device camera.`);
                }}
              />
            ) : ipStreamUrl ? (
              <video
                ref={ipStreamVideoRef}
                src={ipStreamUrl}
                autoPlay
                playsInline
                muted
                crossOrigin="anonymous"
                onError={() => {
                  setIpStreamError('Could not decode stream directly. If using raw RTSP, use the AcuVision Connector or a local HLS bridge.');
                }}
                onLoadedData={() => {
                  setIsIpStreamConnected(true);
                  setIpStreamError(null);
                }}
                className="w-full h-full object-cover"
              />
            ) : null}

            {(!ipStreamUrl || ipStreamError) && (
              <div className="p-6 text-center space-y-3 z-10 max-w-md bg-slate-950/80 rounded-2xl border border-slate-800">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
                  <Wifi className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Live IP Camera / NVR Stream</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    {ipStreamError || 'Enter your IP camera stream URL below or connect your DVR/NVR using the AcuVision Connector.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    onClick={() => {
                      setFeedMode('webcam');
                      startWebcam();
                    }}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition-colors border border-slate-700"
                  >
                    Switch to Phone / Webcam
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* FEED MODE 3: UPLOAD REAL CCTV VIDEO */}
        {feedMode === 'video_upload' && (
          uploadedVideoUrl ? (
            videoUploadError ? (
              <div className="p-6 text-center max-w-md space-y-3 bg-slate-950/95 rounded-2xl border border-rose-800 text-rose-200 shadow-2xl z-20">
                <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
                <h4 className="font-bold text-sm text-white">Video Format Notice</h4>
                <p className="text-xs text-rose-300/90 leading-relaxed">{videoUploadError}</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors"
                >
                  Choose Another File
                </button>
              </div>
            ) : (
              <video
                ref={uploadedVideoRef}
                src={uploadedVideoUrl}
                playsInline
                crossOrigin={uploadedVideoUrl.startsWith('http') ? 'anonymous' : undefined}
                onTimeUpdate={() => {
                  if (uploadedVideoRef.current) {
                    setVideoCurrentTime(uploadedVideoRef.current.currentTime);
                  }
                }}
                onLoadedMetadata={() => {
                  if (uploadedVideoRef.current) {
                    setVideoDuration(uploadedVideoRef.current.duration);
                    setVideoUploadError(null);
                  }
                }}
                onLoadedData={() => {
                  if (pendingAutoOnePassRef.current) {
                    pendingAutoOnePassRef.current = false;
                    void runFullVideoOnePassScan();
                  }
                }}
                onEnded={() => {
                  if (isVideoAutoPatrol || isLoopingVideo) {
                    if (uploadedVideoRef.current) {
                      uploadedVideoRef.current.currentTime = 0;
                      uploadedVideoRef.current.play().catch(() => {});
                      setIsVideoPlaying(true);
                    }
                  } else {
                    setIsVideoPlaying(false);
                    setIsVideoAutoPatrol(false);
                  }
                }}
                className="w-full h-full object-contain"
              />
            )
          ) : (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="p-8 text-center space-y-3 cursor-pointer z-10 max-w-sm hover:scale-[1.01] transition-transform"
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white">Select Real CCTV Footage File</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Click or drag and drop an MP4, WebM, or MOV video to inspect frame-by-frame with AI.
                </p>
              </div>
              <button
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
              >
                Browse Video File
              </button>
            </div>
          )
        )}

        {/* Video Scrim & Watermark */}
        <div className="absolute top-2 sm:top-3 left-2 sm:left-3 flex items-center gap-1.5 sm:gap-2 bg-slate-950/85 backdrop-blur-md px-2 sm:px-2.5 py-1 rounded border border-slate-800 text-[10px] sm:text-[11px] font-mono text-slate-300 pointer-events-none">
          <span className="text-red-400 font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            <span>{feedMode === 'video_upload' ? 'PLAYBACK' : 'LIVE'}</span>
          </span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <span className="hidden sm:inline">
            {feedMode === 'video_upload' 
              ? `${formatSeconds(videoCurrentTime)} / ${formatSeconds(videoDuration)}` 
              : activeCamera ? `${activeCamera.ipAddress}:554` : 'Direct Stream'}
          </span>
          <span className="text-slate-600">·</span>
          <span className="truncate max-w-[120px] sm:max-w-none text-slate-200 font-bold">
            {feedMode === 'video_upload' 
              ? (uploadedVideoName || 'CCTV FILE') 
              : (activeCamera?.name || ipStreamName)}
          </span>
        </div>

        {/* Mobile Fullscreen Focus / Exit Button (Top Right) */}
        <button
          onClick={() => setIsPlayerFullscreen(!isPlayerFullscreen)}
          className="md:hidden absolute top-2 right-2 z-20 flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-black/75 backdrop-blur-md text-white border border-white/20 active:scale-95 transition-all shadow-md"
          title={isPlayerFullscreen ? 'Exit Focus Mode' : 'Full Screen Focus'}
          aria-label="Toggle Fullscreen"
        >
          {isPlayerFullscreen ? <Minimize2 className="w-4 h-4 text-rose-400" /> : <Maximize2 className="w-4 h-4 text-emerald-400" />}
        </button>

        {/* Virtual Restricted Zone Overlay */}
        {showZoneOverlay && (
          <div className="absolute inset-x-[15%] inset-y-[20%] border-2 border-dashed border-amber-500/70 bg-amber-500/10 pointer-events-none rounded flex items-start justify-end p-2">
            <span className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase text-amber-300 bg-amber-950/80 px-1.5 sm:px-2 py-0.5 rounded border border-amber-500/40">
              Curfew Zone (12am-5am)
            </span>
          </div>
        )}

        {/* Render Detection Bounding Boxes if returned by real AI */}
        {lastDetection?.boundingBoxes?.map((box: any, idx: number) => {
          const [ymin, xmin, ymax, xmax] = box.box2d;
          const top = `${ymin / 10}%`;
          const left = `${xmin / 10}%`;
          const width = `${(xmax - xmin) / 10}%`;
          const height = `${(ymax - ymin) / 10}%`;

          return (
            <div
              key={idx}
              className="absolute border-2 border-red-500 bg-red-500/20 rounded pointer-events-none animate-pulse"
              style={{ top, left, width, height }}
            >
              <div className="absolute -top-6 left-0 bg-red-600 text-white font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
                {box.label}
              </div>
            </div>
          );
        })}

        {/* Center Analysis Spinner */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center gap-3 z-30">
            <div className="w-10 h-10 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-medium text-indigo-200">
              {fullScanProgress || 'AcuVision AI inspecting live camera frame for anomalies...'}
            </span>
          </div>
        )}

        {/* Bottom Floating Trigger Bar - DESKTOP ONLY */}
        <div className="hidden md:flex flex-wrap absolute bottom-3 inset-x-3 items-center justify-between bg-slate-950/90 backdrop-blur-md px-3 lg:px-4 py-2 lg:py-2.5 rounded-lg border border-slate-800 text-xs gap-2">
          <div className="flex items-center gap-2 text-slate-300">
            <ShieldAlert className="w-4 h-4 text-indigo-400" />
            <span className="font-medium text-slate-200">
              {feedMode === 'video_upload' ? (
                <span className="flex items-center gap-1.5">
                  Frame: {formatSeconds(videoCurrentTime)}
                  {isVideoAutoPatrol && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800 animate-pulse">
                      AUTO-SCANNING VIDEO
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  {feedMode === 'webcam' ? 'Device Camera Stream' : (activeCamera?.name || 'IP Camera Stream')}
                  {isAutoScanning && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800 animate-pulse">
                      CONTINUOUS SCAN (ARMED)
                    </span>
                  )}
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {feedMode === 'video_upload' && (
              <>
                <button
                  onClick={toggleVideoPlay}
                  className="flex items-center gap-1 px-3 py-1.5 font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md border border-slate-700"
                >
                  {isVideoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isVideoPlaying ? 'Pause Video' : 'Play Video'}</span>
                </button>

                <button
                  onClick={() => setIsVideoAutoPatrol(!isVideoAutoPatrol)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-colors ${
                    isVideoAutoPatrol
                      ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  }`}
                  title="Continuously analyze video every 6.5 seconds while playing"
                >
                  <span className={`w-2 h-2 rounded-full ${isVideoAutoPatrol ? 'bg-white animate-ping' : 'bg-slate-400'}`} />
                  <span>{isVideoAutoPatrol ? 'Stop Auto-Scan' : 'Auto-Patrol Video'}</span>
                </button>
              </>
            )}

            {(feedMode === 'webcam' || feedMode === 'ip_stream') && (
              <button
                onClick={() => setIsAutoScanning(!isAutoScanning)}
                className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-colors ${
                  isAutoScanning
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                }`}
                title="Continuously scan frame every 6.5s without clicking"
              >
                <span className={`w-2 h-2 rounded-full ${isAutoScanning ? 'bg-white animate-ping' : 'bg-slate-400'}`} />
                <span>{isAutoScanning ? 'Stop Auto-Scan' : 'Continuous Threat Patrol (Live)'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (alarmState.isPlaying) {
                  stopAllAlertSounds();
                } else {
                  toggleAlarmMuted();
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-colors border ${
                alarmState.isPlaying
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 animate-pulse'
                  : alarmState.isMuted
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-600'
                  : 'bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border-emerald-700'
              }`}
              title={
                alarmState.isPlaying
                  ? 'Stop the sounding alarm immediately'
                  : alarmState.isMuted
                  ? 'Alarms muted — click to turn alarm sound back on'
                  : 'Silence / mute alarms during live or recorded video analysis'
              }
            >
              {alarmState.isPlaying || alarmState.isMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>
                {alarmState.isPlaying
                  ? 'Stop Alarm'
                  : alarmState.isMuted
                  ? 'Muted'
                  : 'Alarm On'}
              </span>
            </button>

            <button
              onClick={triggerAiDetection}
              disabled={isAnalyzing}
              className="flex items-center gap-2 px-4 py-1.5 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors shadow-sm disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
              <span>
                {isAnalyzing 
                  ? 'Analyzing...' 
                  : feedMode === 'video_upload' 
                  ? `Scan Frame (${formatSeconds(videoCurrentTime)})` 
                  : 'Run AI Vision Analysis'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE-ONLY DEDICATED TOUCH CONTROLS */}
      <div className="md:hidden p-3 bg-slate-950 border-t border-slate-800 space-y-2.5">
        <button
          onClick={() => (feedMode === 'video_upload' ? void runFullVideoOnePassScan() : void triggerAiDetection())}
          disabled={isAnalyzing || isFullScanning}
          className="w-full h-12 flex items-center justify-center gap-2 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] transition-all shadow-md shadow-indigo-600/30 disabled:opacity-50 text-sm"
        >
          <Sparkles className="w-4 h-4 text-indigo-200" />
          <span>
            {isFullScanning
              ? 'Scanning Whole Video (1-Pass)...'
              : isAnalyzing
              ? 'Analyzing Frame...'
              : feedMode === 'video_upload'
              ? '1-Pass Full Video Scan'
              : 'Scan Frame for Threats (AI)'}
          </span>
        </button>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {feedMode === 'video_upload' && (
            <>
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="h-11 flex flex-col items-center justify-center rounded-xl font-bold bg-slate-900 border border-slate-800 text-slate-200 text-[10px]"
              >
                {isVideoPlaying ? <Pause className="w-4 h-4 text-amber-400 mb-0.5" /> : <Play className="w-4 h-4 text-emerald-400 mb-0.5" />}
                <span>{isVideoPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVideoAutoPatrol(!isVideoAutoPatrol)}
                className={`h-11 flex flex-col items-center justify-center rounded-xl font-bold border transition-all text-[10px] ${
                  isVideoAutoPatrol
                    ? 'bg-rose-600 border-rose-500 text-white shadow ring-1 ring-rose-400'
                    : 'bg-indigo-950/80 border-indigo-800 text-indigo-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full mb-0.5 ${isVideoAutoPatrol ? 'bg-white animate-ping' : 'bg-indigo-400'}`} />
                <span>{isVideoAutoPatrol ? 'Stop Patrol' : 'Auto-Patrol'}</span>
              </button>
            </>
          )}

          {(feedMode === 'webcam' || feedMode === 'ip_stream') && (
            <button
              type="button"
              onClick={() => setIsAutoScanning(!isAutoScanning)}
              className={`col-span-2 h-11 flex flex-col items-center justify-center rounded-xl font-bold border transition-all text-[11px] ${
                isAutoScanning
                  ? 'bg-rose-600 border-rose-500 text-white shadow'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full mb-0.5 ${isAutoScanning ? 'bg-white animate-ping' : 'bg-slate-500'}`} />
              <span>{isAutoScanning ? 'Stop Patrol' : 'Auto Patrol'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPlayerFullscreen(!isPlayerFullscreen)}
            className="h-11 flex flex-col items-center justify-center rounded-xl font-bold bg-slate-900 border border-slate-800 text-slate-200 text-[10px]"
          >
            {isPlayerFullscreen ? <Minimize2 className="w-4 h-4 text-indigo-400 mb-0.5" /> : <Maximize2 className="w-4 h-4 text-indigo-400 mb-0.5" />}
            <span>{isPlayerFullscreen ? 'Exit Focus' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (alarmState.isPlaying) {
                stopAllAlertSounds();
              } else {
                toggleAlarmMuted();
              }
            }}
            className={`h-11 flex flex-col items-center justify-center rounded-xl font-bold border text-[10px] transition-colors ${
              alarmState.isPlaying
                ? 'bg-amber-500 border-amber-300 text-slate-950 animate-pulse'
                : alarmState.isMuted
                ? 'bg-slate-800 border-slate-600 text-slate-300'
                : 'bg-rose-950/60 border-rose-800 text-rose-300'
            }`}
          >
            {alarmState.isPlaying || alarmState.isMuted ? (
              <VolumeX className={`w-4 h-4 mb-0.5 ${alarmState.isPlaying ? 'text-slate-950' : 'text-slate-400'}`} />
            ) : (
              <Volume2 className="w-4 h-4 text-rose-400 mb-0.5" />
            )}
            <span>{alarmState.isPlaying ? 'Stop Alarm' : alarmState.isMuted ? 'Muted' : 'Mute Alarm'}</span>
          </button>
        </div>
      </div>

      {/* Hidden File Input for Real CCTV Video Uploads */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Real IP Stream Configuration Box */}
      {feedMode === 'ip_stream' && (
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold text-slate-200">Connect Real IP Camera or RTSP Stream</h4>
              <p className="text-slate-400 text-[11px]">
                Paste your IP camera stream URL (HTTP/HTTPS, HLS .m3u8, WebRTC, or local connector port).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={ipStreamUrl}
              onChange={(e) => setIpStreamUrl(e.target.value)}
              placeholder="e.g. http://localhost:8554/live/stream.m3u8 or /api/cameras/cam-01/stream"
              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => {
                if (ipStreamVideoRef.current) {
                  ipStreamVideoRef.current.load();
                  ipStreamVideoRef.current.play().catch(() => {});
                }
              }}
              className="px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
            >
              Connect Stream
            </button>
          </div>
        </div>
      )}

      {/* Video Scrubber & Playback Controls (When in Video Upload Mode) */}
      {feedMode === 'video_upload' && uploadedVideoUrl && (
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 space-y-3">
          {/* Main Action Toolbar (Always visible on all screen sizes) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="flex items-center gap-1.5 px-3 py-2 font-semibold text-xs text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 shadow-xs transition-colors"
              >
                {isVideoPlaying ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
                <span>{isVideoPlaying ? 'Pause Video' : 'Play Video'}</span>
              </button>

              <button
                type="button"
                onClick={() => void runFullVideoOnePassScan()}
                disabled={isAnalyzing || isFullScanning}
                className="flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs transition-colors disabled:opacity-50"
                title="Analyze the whole uploaded video in a single AI pass using motion-peak keyframes"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isFullScanning ? 'Scanning Whole Video...' : '1-Pass Full Video Scan'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVideoAutoPatrol(!isVideoAutoPatrol)}
                className={`flex items-center gap-2 px-3.5 py-2 font-bold text-xs rounded-xl shadow-xs transition-all ${
                  isVideoAutoPatrol
                    ? 'bg-rose-600 hover:bg-rose-500 text-white ring-2 ring-rose-500/50'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
                title="Continuously trigger AI scan whenever motion occurs during playback"
              >
                <span className={`w-2.5 h-2.5 rounded-full ${isVideoAutoPatrol ? 'bg-white animate-ping' : 'bg-indigo-200'}`} />
                <ShieldAlert className="w-4 h-4" />
                <span>{isVideoAutoPatrol ? 'Stop Auto-Patrol' : 'Auto-Patrol (Motion Trigger)'}</span>
              </button>

              <button
                type="button"
                onClick={triggerAiDetection}
                disabled={isAnalyzing}
                className="flex items-center gap-1.5 px-3 py-2 font-semibold text-xs text-indigo-200 bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-800/80 rounded-xl transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isAnalyzing ? 'Scanning...' : `Scan Current Frame (${formatSeconds(videoCurrentTime)})`}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIsLoopingVideo(!isLoopingVideo)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  isLoopingVideo
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
                title="Continuous video looping for patrol simulation"
              >
                Loop Footage: {isLoopingVideo ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                <span>Change Video</span>
              </button>
            </div>
          </div>

          {/* Scrubber Progress Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <div className="flex items-center gap-2">
                <span className="text-slate-200 font-semibold">{formatSeconds(videoCurrentTime)}</span>
                <span>/</span>
                <span>{formatSeconds(videoDuration)}</span>
                {isVideoAutoPatrol && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800 animate-pulse">
                    ● AUTO-PATROL ACTIVE · MOTION + 1-PASS AI
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                {videoTimelineEvents.length} Anomalies Flagged in Footage
              </span>
            </div>

            <div className="relative">
              <input
                type="range"
                aria-label="Video playback position"
                min={0}
                max={videoDuration || 100}
                step={0.1}
                value={videoCurrentTime}
                onChange={handleVideoSeek}
                className="w-full accent-indigo-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            {videoTimelineEvents.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300">
                  Flagged Incident Timestamps (click to jump):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {videoTimelineEvents.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => jumpToVideoTime(bm.timestampSeconds)}
                      className="px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-700 text-rose-200 font-mono text-[11px] flex items-center gap-1.5 transition-colors"
                    >
                      <span className="font-bold">{bm.formattedTime}</span>
                      <span className="capitalize">{bm.incidentType.replace(/_/g, ' ')}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live AI Detection Assessment Card */}
      {lastDetection && (
        <div aria-live="polite" className="p-4 border-t border-slate-800 bg-slate-950/70 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-200">AI Assessment Result:</span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                  lastDetection.incidentDetected
                    ? lastDetection.severity === 'critical'
                      ? 'bg-rose-950 text-rose-300 border border-rose-800'
                      : 'bg-amber-950 text-amber-300 border border-amber-800'
                    : lastDetection.rateLimited || lastDetection.analysisError
                    ? 'bg-amber-950 text-amber-300 border border-amber-700'
                    : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                }`}
              >
                {lastDetection.incidentDetected
                  ? `${lastDetection.incidentType?.replace(/_/g, ' ') || 'Incident'} detected`
                  : lastDetection.rateLimited
                  ? 'Rate Limit / Quota Reached'
                  : lastDetection.analysisError
                  ? 'Analysis Notice'
                  : 'No Anomaly / Nominal'}
              </span>
            </div>
            <div className="font-mono text-slate-400">
              Confidence: {Math.round((lastDetection.confidence || 0.9) * 100)}%
            </div>
          </div>

          <p className="text-slate-300">{lastDetection.summary}</p>
          <div className="text-slate-400 text-[11px] leading-relaxed">
            <strong className="text-slate-300">Visual Evidence:</strong> {lastDetection.details}
          </div>
          {lastDetection.suggestedAction && (
            <div className="text-indigo-300 text-[11px] font-medium bg-indigo-950/40 p-2 rounded border border-indigo-900/50">
              <strong>Suggested Protocol:</strong> {lastDetection.suggestedAction}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

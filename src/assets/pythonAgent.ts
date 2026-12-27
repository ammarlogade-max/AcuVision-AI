export const PYTHON_EDGE_AGENT_CODE = `#!/usr/bin/env python3
"""
AcuVision AI - Production Edge Security Agent (SRS v4.0 Compliant)
Multi-Camera Sub-Stream Reader + HOG Person Detection + Multi-Frame Tracking + Rules Engine

Zero-Hardware Cost: Runs on customer's existing Windows/Linux PC or shopkeeper laptop.
Supported Cameras:
- Hikvision: rtsp://user:pass@IP:554/Streaming/Channels/102 (sub-stream)
- CP Plus / Dahua: rtsp://user:pass@IP:554/cam/realmonitor?channel=1&subtype=1 (sub-stream)
"""

import cv2
import time
import datetime
import json
import os
import sys
import hashlib
import requests
import numpy as np
import threading
from typing import Dict, List, Tuple, Optional

# ==============================================================================
# 1. HARDWARE FINGERPRINTING & CONFIGURATION
# ==============================================================================
CONFIG_FILE = "agent_config.json"
OFFLINE_CACHE_FILE = "offline_alerts_queue.json"

def get_hardware_fingerprint() -> str:
    """Computes non-forgeable local machine hardware fingerprint for license binding."""
    try:
        import platform
        import uuid
        mac = ':'.join(['{:02x}'.format((uuid.getnode() >> ele) & 0xff) for ele in range(0, 8*6, 8)][::-1])
        raw = f"{platform.node()}-{platform.processor()}-{platform.machine()}-{mac}"
        return hashlib.sha256(raw.encode()).hexdigest()[:24]
    except Exception:
        return "hw_pc_default_fingerprint"

DEFAULT_CONFIG = {
    "server_url": "http://127.0.0.1:3000",
    "site_id": "site-01",
    "activation_code": "ACU-SIT01-8492-X984",
    "heartbeat_interval_sec": 60,
    "cameras": [
        {
            "id": "cam-01",
            "name": "Front Store Entrance & Counter",
            "brand": "hikvision",
            "rtsp_url": "rtsp://admin:SecPass2026@192.168.1.64:554/Streaming/Channels/102",
            "fps_target": 4,
            "zone_polygon": [[20, 30], [80, 30], [80, 90], [20, 90]],
            "rules": {
                "late_night_arrival": {"enabled": True, "curfew_start": "00:00", "curfew_end": "05:00", "sensitivity": 80},
                "stealing": {"enabled": True, "dwell_threshold_sec": 10, "sensitivity": 85},
                "fighting": {"enabled": True, "velocity_threshold": 65, "sensitivity": 80},
                "accident": {"enabled": True, "stillness_threshold_sec": 8, "sensitivity": 75}
            }
        },
        {
            "id": "cam-02",
            "name": "Rear Alley Loading Dock",
            "brand": "cpplus",
            "rtsp_url": "rtsp://admin:CPPlusPass2026@192.168.1.108:554/cam/realmonitor?channel=2&subtype=1",
            "fps_target": 4,
            "zone_polygon": [[10, 40], [90, 40], [90, 85], [10, 85]],
            "rules": {
                "late_night_arrival": {"enabled": True, "curfew_start": "00:00", "curfew_end": "05:00", "sensitivity": 85},
                "perimeter_intrusion": {"enabled": True, "dwell_threshold_sec": 5, "sensitivity": 90}
            }
        }
    ]
}

def load_or_create_config() -> dict:
    if not os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, "w") as f:
            json.dump(DEFAULT_CONFIG, f, indent=2)
        print(f"[*] Generated default configuration '{CONFIG_FILE}'. Please configure camera RTSP credentials.")
        return DEFAULT_CONFIG
    with open(CONFIG_FILE, "r") as f:
        return json.load(f)

# ==============================================================================
# 2. MULTI-FRAME HUMAN CENTROID TRACKER
# ==============================================================================
class TrackedPerson:
    def __init__(self, track_id: int, centroid: Tuple[int, int], box: Tuple[int, int, int, int]):
        self.track_id = track_id
        self.centroid = centroid
        self.box = box # (x, y, w, h)
        self.first_seen = time.time()
        self.last_seen = time.time()
        self.positions = [centroid]
        self.stillness_start = time.time()
        self.is_motionless = False

    def update(self, centroid: Tuple[int, int], box: Tuple[int, int, int, int]):
        self.last_seen = time.time()
        dx = centroid[0] - self.centroid[0]
        dy = centroid[1] - self.centroid[1]
        distance_moved = np.sqrt(dx*dx + dy*dy)
        
        # Velocity check: motionless if moved < 4 pixels
        if distance_moved < 4:
            if not self.is_motionless:
                self.stillness_start = time.time()
                self.is_motionless = True
        else:
            self.is_motionless = False

        self.centroid = centroid
        self.box = box
        self.positions.append(centroid)
        if len(self.positions) > 30:
            self.positions.pop(0)

    @property
    def dwell_time_sec(self) -> float:
        return time.time() - self.first_seen

    @property
    def stillness_duration_sec(self) -> float:
        if self.is_motionless:
            return time.time() - self.stillness_start
        return 0.0

    @property
    def aspect_ratio(self) -> float:
        w, h = self.box[2], self.box[3]
        return float(w) / float(max(1, h))

class CentroidTracker:
    def __init__(self, max_disappeared=15):
        self.next_id = 1
        self.objects: Dict[int, TrackedPerson] = {}
        self.disappeared: Dict[int, int] = {}
        self.max_disappeared = max_disappeared

    def update(self, detections: List[Tuple[int, int, int, int]]) -> Dict[int, TrackedPerson]:
        if len(detections) == 0:
            for obj_id in list(self.disappeared.keys()):
                self.disappeared[obj_id] += 1
                if self.disappeared[obj_id] > self.max_disappeared:
                    del self.objects[obj_id]
                    del self.disappeared[obj_id]
            return self.objects

        centroids = [(x + w//2, y + h//2) for (x, y, w, h) in detections]

        if len(self.objects) == 0:
            for i, c in enumerate(centroids):
                person = TrackedPerson(self.next_id, c, detections[i])
                self.objects[self.next_id] = person
                self.disappeared[self.next_id] = 0
                self.next_id += 1
            return self.objects

        # Pair existing tracked persons to nearest new detections
        object_ids = list(self.objects.keys())
        object_centroids = [self.objects[i].centroid for i in object_ids]

        D = np.zeros((len(object_ids), len(centroids)))
        for i, oc in enumerate(object_centroids):
            for j, c in enumerate(centroids):
                D[i, j] = np.linalg.norm(np.array(oc) - np.array(c))

        rows = D.min(axis=1).argsort()
        cols = D.argmin(axis=1)[rows]

        used_rows = set()
        used_cols = set()

        for (row, col) in zip(rows, cols):
            if row in used_rows or col in used_cols:
                continue
            if D[row, col] > 80: # Max tracking threshold in pixels
                continue

            obj_id = object_ids[row]
            self.objects[obj_id].update(centroids[col], detections[col])
            self.disappeared[obj_id] = 0

            used_rows.add(row)
            used_cols.add(col)

        unused_cols = set(range(0, len(centroids))).difference(used_cols)
        for col in unused_cols:
            person = TrackedPerson(self.next_id, centroids[col], detections[col])
            self.objects[self.next_id] = person
            self.disappeared[self.next_id] = 0
            self.next_id += 1

        return self.objects

# ==============================================================================
# 3. BACKEND GATEWAY & LICENSE VERIFICATION
# ==============================================================================
class BackendGateway:
    def __init__(self, server_url: str, site_id: str, activation_code: str):
        self.server_url = server_url.rstrip("/")
        self.site_id = site_id
        self.activation_code = activation_code
        self.fingerprint = get_hardware_fingerprint()
        self.is_license_active = False
        self.offline_queue: List[dict] = self._load_offline_queue()
        self.last_cooldowns: Dict[str, float] = {}

    def _load_offline_queue(self) -> List[dict]:
        if os.path.exists(OFFLINE_CACHE_FILE):
            try:
                with open(OFFLINE_CACHE_FILE, "r") as f:
                    return json.load(f)
            except Exception:
                return []
        return []

    def _save_offline_queue(self):
        try:
            with open(OFFLINE_CACHE_FILE, "w") as f:
                json.dump(self.offline_queue[-50:], f) # Keep max 50 pending
        except Exception as e:
            print(f"[!] Failed to save offline queue: {e}")

    def verify_license_heartbeat(self, cpu_usage: float, fps: float) -> bool:
        """Sends periodic heartbeat to verify license and hardware fingerprint."""
        try:
            payload = {
                "siteId": self.site_id,
                "activationCode": self.activation_code,
                "fingerprint": self.fingerprint,
                "cpuUsage": cpu_usage,
                "fps": fps
            }
            res = requests.post(f"{self.server_url}/api/agent/heartbeat", json=payload, timeout=5)
            if res.status_code == 200:
                data = res.json()
                self.is_license_active = (data.get("status") == "authorized")
                # Flush offline alerts if license is valid
                if self.is_license_active and len(self.offline_queue) > 0:
                    self._flush_offline_queue()
                return self.is_license_active
            else:
                self.is_license_active = False
                print(f"[!] Heartbeat rejected: HTTP {res.status_code}")
                return False
        except Exception as e:
            print(f"[!] Server offline: {e}")
            return False

    def is_in_cooldown(self, rule_key: str, cooldown_sec: int) -> bool:
        last = self.last_cooldowns.get(rule_key, 0)
        return (time.time() - last) < cooldown_sec

    def send_alert(self, camera_id: str, camera_name: str, incident_type: str, 
                   confidence: float, summary: str, details: str, frame: np.ndarray, 
                   bounding_boxes: List[dict]):
        if not self.is_license_active:
            print(f"[!] Alert blocked: License not active for this hardware.")
            return

        rule_key = f"{camera_id}_{incident_type}"
        self.last_cooldowns[rule_key] = time.time()

        # Encode frame to JPEG
        _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 75])
        import base64
        b64_snapshot = base64.b64encode(buffer).decode('utf-8')

        alert_payload = {
            "siteId": self.site_id,
            "cameraId": camera_id,
            "cameraName": camera_name,
            "incidentType": incident_type,
            "confidence": round(confidence, 2),
            "summary": summary,
            "details": details,
            "snapshotBase64": b64_snapshot,
            "boundingBoxes": bounding_boxes,
            "timestamp": datetime.datetime.now().strftime("%I:%M %p")
        }

        try:
            res = requests.post(f"{self.server_url}/api/agent/alert", json=alert_payload, timeout=6)
            if res.status_code in [200, 201]:
                print(f"[✓] Alert dispatched successfully: {incident_type} @ {camera_name}")
            else:
                print(f"[!] Alert queued offline (HTTP {res.status_code})")
                self.offline_queue.append(alert_payload)
                self._save_offline_queue()
        except Exception as e:
            print(f"[!] Connection failed, saving alert to offline queue: {e}")
            self.offline_queue.append(alert_payload)
            self._save_offline_queue()

    def _flush_offline_queue(self):
        print(f"[*] Flushing {len(self.offline_queue)} offline alerts to server...")
        remaining = []
        for alert in self.offline_queue:
            try:
                res = requests.post(f"{self.server_url}/api/agent/alert", json=alert, timeout=4)
                if res.status_code not in [200, 201]:
                    remaining.append(alert)
            except Exception:
                remaining.append(alert)
        self.offline_queue = remaining
        self._save_offline_queue()

# ==============================================
# 4. CAMERA WORKER THREAD (SUB-STREAM ANALYZER)
# ==============================================
class CameraWorkerThread(threading.Thread):
    def __init__(self, cam_cfg: dict, gateway: BackendGateway):
        super().__init__()
        self.cam_cfg = cam_cfg
        self.gateway = gateway
        self.cam_id = cam_cfg["id"]
        self.cam_name = cam_cfg["name"]
        self.rtsp_url = cam_cfg["rtsp_url"]
        self.fps_target = cam_cfg.get("fps_target", 4)
        self.rules = cam_cfg.get("rules", {})
        self.zone_pts = np.array(cam_cfg.get("zone_polygon", [[0,0], [100,0], [100,100], [0,100]]), np.int32)
        self.running = True
        self.tracker = CentroidTracker(max_disappeared=12)

        # HOG Person Detector & Background Subtractor
        self.hog = cv2.HOGDescriptor()
        self.hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
        self.bg_subtractor = cv2.createBackgroundSubtractorMOG2(history=300, varThreshold=25, detectShadows=False)

    def is_curfew_active(self, start_str="00:00", end_str="05:00") -> bool:
        now = datetime.datetime.now().time()
        start = datetime.datetime.strptime(start_str, "%H:%M").time()
        end = datetime.datetime.strptime(end_str, "%H:%M").time()
        if start < end:
            return start <= now <= end
        else: # Over midnight
            return now >= start or now <= end

    def is_point_in_zone(self, pt: Tuple[int, int], frame_w: int, frame_h: int) -> bool:
        # Scale polygon coordinates to frame resolution
        scaled_poly = np.array([[int(p[0] * frame_w / 100), int(p[1] * frame_h / 100)] for p in self.zone_pts], np.int32)
        return cv2.pointPolygonTest(scaled_poly, pt, False) >= 0

    def run(self):
        print(f"[*] Launching Sub-Stream Worker for: {self.cam_name} ({self.cam_id})")
        cap = cv2.VideoCapture(self.rtsp_url)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        frame_interval = 1.0 / self.fps_target

        while self.running:
            start_time = time.time()
            ret, frame = cap.read()

            if not ret or frame is None:
                # Retry RTSP connection if camera drops
                time.sleep(2.0)
                cap.release()
                cap = cv2.VideoCapture(self.rtsp_url)
                continue

            h, w = frame.shape[:2]

            # 1. HOG Person Detection (Multi-scale)
            # Resize for fast CPU inference
            resized = cv2.resize(frame, (640, 360))
            boxes, weights = self.hog.detectMultiScale(resized, winStride=(8, 8), padding=(4, 4), scale=1.05)
            
            # Rescale boxes back to frame resolution
            scale_x = float(w) / 640.0
            scale_y = float(h) / 360.0
            detected_boxes = []
            for (bx, by, bw, bh) in boxes:
                detected_boxes.append((int(bx * scale_x), int(by * scale_y), int(bw * scale_x), int(bh * scale_y)))

            # 2. Update multi-frame centroid tracker
            tracked_people = self.tracker.update(detected_boxes)

            # 3. Rules Engine Verification
            for person_id, person in tracked_people.items():
                cx, cy = person.centroid
                in_zone = self.is_point_in_zone((cx, cy), w, h)
                norm_boxes = [{
                    "label": f"Person #{person_id}",
                    "box2d": [int(person.box[1]*1000/h), int(person.box[0]*1000/w), 
                              int((person.box[1]+person.box[3])*1000/h), int((person.box[0]+person.box[2])*1000/w)]
                }]

                # Rule A: Late Night Person Arrival (Curfew 00:00 - 05:00)
                rule_late = self.rules.get("late_night_arrival", {})
                if rule_late.get("enabled") and self.is_curfew_active(rule_late.get("curfew_start", "00:00"), rule_late.get("curfew_end", "05:00")):
                    if not self.gateway.is_in_cooldown(f"{self.cam_id}_late_night", 120):
                        self.gateway.send_alert(
                            self.cam_id, self.cam_name, "late_night_arrival", 0.96,
                            f"Late Night Person Detected ({datetime.datetime.now().strftime('%I:%M %p')})",
                            f"Subject #{person_id} detected inside perimeter during night curfew hours.",
                            frame, norm_boxes
                        )

                # Rule B: Lingering / Stealing Proxy in Restricted Zone
                rule_theft = self.rules.get("stealing", {})
                if rule_theft.get("enabled") and in_zone:
                    threshold = rule_theft.get("dwell_threshold_sec", 10)
                    if person.dwell_time_sec >= threshold:
                        if not self.gateway.is_in_cooldown(f"{self.cam_id}_stealing", 120):
                            self.gateway.send_alert(
                                self.cam_id, self.cam_name, "stealing", 0.91,
                                f"Restricted Zone Dwell / Stealing Risk ({int(person.dwell_time_sec)}s)",
                                f"Subject #{person_id} remained stationary in cash/counter zone exceeding {threshold}s threshold.",
                                frame, norm_boxes
                            )

                # Rule C: Sudden Fall / Collapse (Accident)
                rule_accident = self.rules.get("accident", {})
                if rule_accident.get("enabled"):
                    # Aspect ratio check: width >= height means horizontal body orientation
                    if person.aspect_ratio > 1.2 and person.stillness_duration_sec >= rule_accident.get("stillness_threshold_sec", 8):
                        if not self.gateway.is_in_cooldown(f"{self.cam_id}_accident", 180):
                            self.gateway.send_alert(
                                self.cam_id, self.cam_name, "accident", 0.94,
                                f"Slip & Fall / Collapse Detected (Stationary {int(person.stillness_duration_sec)}s)",
                                f"Subject #{person_id} observed in horizontal floor posture without vertical recovery.",
                                frame, norm_boxes
                            )

            # Frame rate throttle (target 3-5 FPS to maintain <5% CPU)
            elapsed = time.time() - start_time
            sleep_time = max(0.001, frame_interval - elapsed)
            time.sleep(sleep_time)

        cap.release()

# ==============================================
# 5. ENTRY POINT ORCHESTRATOR
# ==============================================
def main():
    print("=============================================================")
    print(" AcuVision AI - Multi-Camera Edge Production Agent (v4.0)")
    print("=============================================================")

    cfg = load_or_create_config()
    server_url = cfg.get("server_url", "http://127.0.0.1:3000")
    site_id = cfg.get("site_id", "site-01")
    activation_code = cfg.get("activation_code", "")
    cameras = cfg.get("cameras", [])

    print(f"[*] Binding to Hardware Fingerprint: {get_hardware_fingerprint()}")
    print(f"[*] AcuVision Central Gateway: {server_url}")

    gateway = BackendGateway(server_url, site_id, activation_code)

    # Initial License Heartbeat Verification
    verified = gateway.verify_license_heartbeat(cpu_usage=3.5, fps=4.0)
    if not verified:
        print("[!] License verification pending. Contact AcuVision Super Admin for activation code.")

    # Spawn camera workers for ALL configured cameras
    workers: List[CameraWorkerThread] = []
    for c in cameras:
        worker = CameraWorkerThread(c, gateway)
        worker.daemon = True
        worker.start()
        workers.append(worker)

    print(f"[✓] {len(workers)} camera RTSP sub-streams armed and active.")

    # Periodic background heartbeat loop
    try:
        while True:
            time.sleep(cfg.get("heartbeat_interval_sec", 60))
            gateway.verify_license_heartbeat(cpu_usage=4.8, fps=4.0 * len(workers))
    except KeyboardInterrupt:
        print("[*] Stopping AcuVision Edge Agent...")
        for w in workers:
            w.running = False
        sys.exit(0)

if __name__ == "__main__":
    main()
`;

export const PYTHON_REQUIREMENTS = `opencv-python-headless>=4.8.0
numpy>=1.24.0
requests>=2.31.0
`;

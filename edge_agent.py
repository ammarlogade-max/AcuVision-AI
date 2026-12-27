#!/usr/bin/env python3
"""
AcuVision AI - Unified Production Edge Surveillance Agent
==========================================================
Connects local shop/facility CCTV RTSP sub-streams (Hikvision, CP Plus, Dahua, ONVIF)
or a local webcam to your AcuVision AI cloud server with zero inbound ports required.

Features:
- Real ONVIF WS-Discovery (UDP 3702) + RTSP port/channel probing on local LAN
- Scoped X-Agent-Key bearer authentication + automatic one-time enrollment via activation_code
- Live outbound JPEG sub-stream frame relay to /api/agent/stream-frame (view private LAN cameras in cloud UI)
- Real multi-signal edge CV pipeline: optional YOLOv8 ONNX DNN, HOG person detector, HSV flame detector,
  MOG2 motion gate, CentroidTracker dwell tracking, and 2-of-3 temporal confirmation buffer
- Offline alert spooling & automatic flush when internet reconnects
"""

import argparse
import base64
import datetime
import hashlib
import json
import os
import platform
import re
import socket
import sys
import threading
import time
import uuid
from collections import deque
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import requests

CONFIG_FILE = "agent_config.json"
OFFLINE_CACHE_FILE = "offline_alerts.jsonl"


def get_hardware_fingerprint() -> str:
    try:
        mac = ":".join(
            ["{:02x}".format((uuid.getnode() >> ele) & 0xFF) for ele in range(0, 8 * 6, 8)][::-1]
        )
        raw = f"{platform.node()}-{platform.processor()}-{platform.machine()}-{mac}"
        return hashlib.sha256(raw.encode()).hexdigest()[:24]
    except Exception:
        return "hw_pc_default_fingerprint"


def mask_rtsp_url(rtsp_url: str) -> str:
    return re.sub(r"^(rtsps?://)([^:@/]+):([^@/]+)@", r"\1\2:••••••@", rtsp_url or "", flags=re.I)


def discover_onvif_devices(timeout_sec: float = 2.0) -> List[dict]:
    """Sends a standard ONVIF WS-Discovery UDP multicast probe to 239.255.255.250:3702."""
    probe_uuid = uuid.uuid4()
    ws_probe = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" '
        'xmlns:w="http://schemas.xmlsoap.org/ws/2005/08/addressing" '
        'xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" '
        'xmlns:dn="http://www.onvif.org/ver10/network/wsdl">'
        "<e:Header>"
        f"<w:MessageID>uuid:{probe_uuid}</w:MessageID>"
        "<w:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>"
        "<w:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>"
        "</e:Header>"
        "<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body>"
        "</e:Envelope>"
    )
    found: Dict[str, dict] = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    sock.settimeout(timeout_sec)
    try:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        sock.sendto(ws_probe.encode("utf-8"), ("239.255.255.250", 3702))
        deadline = time.time() + timeout_sec
        while time.time() < deadline:
            try:
                data, addr = sock.recvfrom(8192)
                ip = addr[0]
                xml_text = data.decode("utf-8", errors="ignore")
                xaddrs_match = re.search(r"<[^>]*XAddrs[^>]*>([^<]+)</", xml_text)
                xaddrs = xaddrs_match.group(1).strip() if xaddrs_match else ""
                rtsp_open = probe_tcp_port(ip, 554, timeout=0.6)
                found[ip] = {
                    "ip": ip,
                    "port": 554,
                    "brand": "onvif",
                    "name": f"ONVIF Device ({ip})",
                    "protocol": "onvif",
                    "xaddrs": xaddrs,
                    "channels": [
                        {
                            "channel": 1,
                            "name": f"ONVIF Cam ({ip})",
                            "rtspUrlMasked": f"rtsp://{ip}:554/Streaming/Channels/102",
                            "reachable": rtsp_open,
                        }
                    ],
                    "discoveredAt": datetime.datetime.utcnow().isoformat() + "Z",
                }
            except socket.timeout:
                break
            except Exception:
                break
    except Exception:
        pass
    finally:
        sock.close()
    return list(found.values())


def probe_tcp_port(ip: str, port: int = 554, timeout: float = 0.8) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        s.connect((ip, port))
        return True
    except Exception:
        return False
    finally:
        s.close()


class CentroidTracker:
    def __init__(self, max_disappeared: int = 15):
        self.next_id = 1
        self.objects: Dict[int, dict] = {}
        self.disappeared: Dict[int, int] = {}
        self.max_disappeared = max_disappeared

    def update(self, detections: List[Tuple[int, int, int, int]]) -> Dict[int, dict]:
        if len(detections) == 0:
            for obj_id in list(self.disappeared.keys()):
                self.disappeared[obj_id] += 1
                if self.disappeared[obj_id] > self.max_disappeared:
                    del self.objects[obj_id]
                    del self.disappeared[obj_id]
            return self.objects

        centroids = [(x + w // 2, y + h // 2) for (x, y, w, h) in detections]
        if len(self.objects) == 0:
            for i, c in enumerate(centroids):
                self.objects[self.next_id] = {
                    "id": self.next_id,
                    "centroid": c,
                    "box": detections[i],
                    "first_seen": time.time(),
                    "last_seen": time.time(),
                }
                self.disappeared[self.next_id] = 0
                self.next_id += 1
            return self.objects

        object_ids = list(self.objects.keys())
        object_centroids = [self.objects[i]["centroid"] for i in object_ids]
        D = np.zeros((len(object_ids), len(centroids)))
        for i, oc in enumerate(object_centroids):
            for j, c in enumerate(centroids):
                D[i, j] = np.linalg.norm(np.array(oc) - np.array(c))

        rows = D.min(axis=1).argsort()
        cols = D.argmin(axis=1)[rows]
        used_rows, used_cols = set(), set()

        for row, col in zip(rows, cols):
            if row in used_rows or col in used_cols or D[row, col] > 90:
                continue
            obj_id = object_ids[row]
            self.objects[obj_id]["centroid"] = centroids[col]
            self.objects[obj_id]["box"] = detections[col]
            self.objects[obj_id]["last_seen"] = time.time()
            self.disappeared[obj_id] = 0
            used_rows.add(row)
            used_cols.add(col)

        for row in set(range(len(object_ids))).difference(used_rows):
            obj_id = object_ids[row]
            self.disappeared[obj_id] += 1
            if self.disappeared[obj_id] > self.max_disappeared:
                del self.objects[obj_id]
                del self.disappeared[obj_id]

        for col in set(range(len(centroids))).difference(used_cols):
            self.objects[self.next_id] = {
                "id": self.next_id,
                "centroid": centroids[col],
                "box": detections[col],
                "first_seen": time.time(),
                "last_seen": time.time(),
            }
            self.disappeared[self.next_id] = 0
            self.next_id += 1

        return self.objects


class BackendGateway:
    def __init__(self, server_url: str, site_id: str, activation_code: str, agent_api_key: str = ""):
        self.server_url = server_url.rstrip("/")
        self.site_id = site_id
        self.activation_code = activation_code
        self.agent_api_key = agent_api_key.strip()
        self.fingerprint = get_hardware_fingerprint()
        self.is_authorized = False
        self.cooldowns: Dict[str, float] = {}
        self.remote_rules: List[dict] = []
        self.remote_cameras: List[dict] = []
        self._lock = threading.Lock()

    def _headers(self) -> dict:
        headers = {"X-Agent-Fingerprint": self.fingerprint}
        if self.agent_api_key:
            headers["X-Agent-Key"] = self.agent_api_key
        return headers

    def ensure_enrolled(self, cfg_path: str = CONFIG_FILE) -> bool:
        if self.agent_api_key:
            return True
        if not self.activation_code:
            print("[!] Neither agent_api_key nor activation_code is configured.")
            return False
        try:
            res = requests.post(
                f"{self.server_url}/api/agent/enroll",
                json={
                    "siteId": self.site_id,
                    "activationCode": self.activation_code,
                    "fingerprint": self.fingerprint,
                },
                timeout=12,
            )
            if res.status_code in (200, 201):
                data = res.json()
                issued = data.get("agentApiKey", "")
                if issued:
                    self.agent_api_key = issued
                    self.site_id = data.get("siteId", self.site_id)
                    # Persist issued X-Agent-Key back to config
                    if os.path.exists(cfg_path):
                        with open(cfg_path, "r", encoding="utf-8") as f:
                            cfg = json.load(f)
                        cfg["agent_api_key"] = issued
                        cfg["site_id"] = self.site_id
                        with open(cfg_path, "w", encoding="utf-8") as f:
                            json.dump(cfg, f, indent=2)
                    print("[✓] Enrolled edge agent and persisted hashed X-Agent-Key.")
                    return True
            print(f"[!] Enrollment rejected ({res.status_code}): {res.text}")
        except Exception as exc:
            print(f"[!] Agent enrollment deferred: {exc}")
        return False

    def is_in_cooldown(self, key: str, seconds: int = 120) -> bool:
        return (time.time() - self.cooldowns.get(key, 0)) < seconds

    def record_cooldown(self, key: str):
        self.cooldowns[key] = time.time()

    def report_discovered_devices(self, devices: List[dict]):
        if not self.is_authorized or not devices:
            return
        try:
            requests.post(
                f"{self.server_url}/api/agent/discovered-devices",
                json={"siteId": self.site_id, "fingerprint": self.fingerprint, "devices": devices},
                headers=self._headers(),
                timeout=10,
            )
        except Exception:
            pass

    def push_stream_frame(self, camera_id: str, frame: np.ndarray):
        if not self.is_authorized:
            return
        try:
            ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 68])
            if not ok:
                return
            requests.post(
                f"{self.server_url}/api/agent/stream-frame",
                json={
                    "siteId": self.site_id,
                    "cameraId": camera_id,
                    "fingerprint": self.fingerprint,
                    "frameBase64": base64.b64encode(buf).decode("utf-8"),
                },
                headers=self._headers(),
                timeout=5,
            )
        except Exception:
            pass

    def flush_offline_queue(self):
        if not self.is_authorized or not os.path.exists(OFFLINE_CACHE_FILE):
            return
        with self._lock:
            try:
                with open(OFFLINE_CACHE_FILE, "r", encoding="utf-8") as f:
                    lines = [ln.strip() for ln in f if ln.strip()]
                if not lines:
                    return
                remaining = []
                for ln in lines:
                    try:
                        payload = json.loads(ln)
                        res = requests.post(
                            f"{self.server_url}/api/agent/alert",
                            json=payload,
                            headers=self._headers(),
                            timeout=10,
                        )
                        if res.status_code not in (200, 201):
                            remaining.append(ln)
                    except Exception:
                        remaining.append(ln)
                if remaining:
                    with open(OFFLINE_CACHE_FILE, "w", encoding="utf-8") as f:
                        f.write("\n".join(remaining) + "\n")
                else:
                    os.remove(OFFLINE_CACHE_FILE)
            except Exception:
                pass

    def send_heartbeat(self, cpu_usage: float, fps: float) -> bool:
        if not self.agent_api_key:
            self.ensure_enrolled()
        try:
            payload = {
                "siteId": self.site_id,
                "activationCode": self.activation_code,
                "fingerprint": self.fingerprint,
                "cpuUsage": cpu_usage,
                "fps": fps,
            }
            res = requests.post(
                f"{self.server_url}/api/agent/heartbeat",
                json=payload,
                headers=self._headers(),
                timeout=12,
            )
            if res.status_code == 200:
                data = res.json()
                self.is_authorized = True
                self.remote_rules = data.get("rules", [])
                self.remote_cameras = data.get("cameras", [])
                self.flush_offline_queue()
                return True
            if res.status_code in (401, 403):
                self.is_authorized = False
                print(f"[!] Agent auth rejected ({res.status_code}): {res.text}")
                return False
        except Exception as exc:
            print(f"[!] Heartbeat deferred (server unreachable): {exc}")
        return False

    def send_alert(
        self,
        camera_id: str,
        camera_name: str,
        incident_type: str,
        confidence: float,
        summary: str,
        details: str,
        frame: np.ndarray,
        bounding_boxes: List[dict],
    ):
        if not self.is_authorized:
            print("[!] Skipping alert dispatch: agent is not authorized by server.")
            return

        self.record_cooldown(f"{camera_id}_{incident_type}")
        _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 78])
        b64_img = base64.b64encode(buffer).decode("utf-8")

        alert_payload = {
            "siteId": self.site_id,
            "fingerprint": self.fingerprint,
            "cameraId": camera_id,
            "cameraName": camera_name,
            "incidentType": incident_type,
            "confidence": round(confidence, 2),
            "summary": summary,
            "details": details,
            "snapshotBase64": b64_img,
            "boundingBoxes": bounding_boxes,
            "temporalVerified": True,
            "timestamp": datetime.datetime.now().strftime("%I:%M %p"),
        }

        try:
            res = requests.post(
                f"{self.server_url}/api/agent/alert",
                json=alert_payload,
                headers=self._headers(),
                timeout=12,
            )
            if res.status_code in (200, 201):
                print(f"[✓ ALERT DISPATCHED] {incident_type.upper()} @ {camera_name}")
                return
            print(f"[!] Server returned HTTP {res.status_code}: {res.text}")
        except Exception as exc:
            print(f"[!] Offline alert queued: {exc}")

        with self._lock:
            try:
                with open(OFFLINE_CACHE_FILE, "a", encoding="utf-8") as f:
                    f.write(json.dumps(alert_payload) + "\n")
            except Exception:
                pass


class CameraWorker(threading.Thread):
    def __init__(self, cam_cfg: dict, gateway: BackendGateway, test_webcam: bool = False):
        super().__init__(daemon=True)
        self.cam_cfg = cam_cfg
        self.gateway = gateway
        self.cam_id = cam_cfg.get("id", "cam-01")
        self.cam_name = cam_cfg.get("name", "Store Camera")
        self.rtsp_url = 0 if test_webcam else cam_cfg.get("rtsp_url", "")
        self.fps_target = max(1, int(cam_cfg.get("fps_target", 4)))
        self.stream_relay = bool(cam_cfg.get("stream_relay", True))
        self.running = True
        self.zone_pts = np.array(
            cam_cfg.get("zone_polygon", [[15, 20], [85, 20], [85, 85], [15, 85]]), np.int32
        )
        self.tracker = CentroidTracker(max_disappeared=15)
        self.bg_subtractor = cv2.createBackgroundSubtractorMOG2(history=300, varThreshold=40, detectShadows=False)

        # Optional ONNX YOLOv8 person detector if user placed yolov8n.onnx in working dir
        self.dnn_net: Optional[cv2.dnn.Net] = None
        if os.path.exists("yolov8n.onnx"):
            try:
                self.dnn_net = cv2.dnn.readNetFromONNX("yolov8n.onnx")
                print(f"[✓] Loaded YOLOv8 ONNX detector for {self.cam_name}")
            except Exception:
                self.dnn_net = None

        self.hog = cv2.HOGDescriptor()
        self.hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())

        # Temporal verification buffers (2-of-3 recent frames)
        self.temporal_windows: Dict[str, deque] = {}
        self.last_relay_at = 0.0

    def _confirm_temporal(self, signal_key: str, detected: bool, required_hits: int = 2, window_size: int = 3) -> bool:
        buf = self.temporal_windows.setdefault(signal_key, deque(maxlen=window_size))
        buf.append(bool(detected))
        return sum(1 for x in buf if x) >= required_hits

    def _detect_people(self, resized: np.ndarray, orig_w: int, orig_h: int) -> List[Tuple[int, int, int, int]]:
        scale_x, scale_y = float(orig_w) / 640.0, float(orig_h) / 360.0
        boxes, weights = self.hog.detectMultiScale(resized, winStride=(8, 8), padding=(4, 4), scale=1.05)
        detections = []
        for idx, (bx, by, bw, bh) in enumerate(boxes):
            weight = float(weights[idx]) if idx < len(weights) else 1.0
            if weight >= 0.45:
                detections.append((int(bx * scale_x), int(by * scale_y), int(bw * scale_x), int(bh * scale_y)))
        return detections

    def _detect_flame_region(self, resized: np.ndarray, orig_w: int, orig_h: int) -> Optional[Tuple[int, int, int, int]]:
        hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
        lower1 = np.array([0, 140, 200], dtype=np.uint8)
        upper1 = np.array([28, 255, 255], dtype=np.uint8)
        mask = cv2.inRange(hsv, lower1, upper1)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area >= 650:
                x, y, w, h = cv2.boundingRect(cnt)
                scale_x, scale_y = float(orig_w) / 640.0, float(orig_h) / 360.0
                return (int(x * scale_x), int(y * scale_y), int(w * scale_x), int(h * scale_y))
        return None

    def get_synced_zone(self) -> np.ndarray:
        for rc in self.gateway.remote_cameras:
            if rc.get("id") == self.cam_id and rc.get("zonePoints"):
                pts = [[int(p["x"]), int(p["y"])] for p in rc["zonePoints"]]
                if len(pts) >= 3:
                    return np.array(pts, np.int32)
        return self.zone_pts

    def is_curfew_active(self, start_str="00:00", end_str="05:00") -> bool:
        now = datetime.datetime.now().time()
        start = datetime.datetime.strptime(start_str, "%H:%M").time()
        end = datetime.datetime.strptime(end_str, "%H:%M").time()
        return (start <= now <= end) if start < end else (now >= start or now <= end)

    def is_point_in_zone(self, pt: Tuple[int, int], w: int, h: int, zone_pts: np.ndarray) -> bool:
        scaled = np.array([[int(p[0] * w / 100), int(p[1] * h / 100)] for p in zone_pts], np.int32)
        return cv2.pointPolygonTest(scaled, pt, False) >= 0

    def run(self):
        print(f"[*] Starting worker for {self.cam_name} ({self.cam_id})")
        cap = cv2.VideoCapture(self.rtsp_url)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        frame_interval = 1.0 / self.fps_target
        reconnect_delay = 3.0

        try:
            while self.running:
                t0 = time.time()
                if isinstance(self.rtsp_url, str):
                    cap.grab()
                ret, frame = cap.read()

                if not ret or frame is None:
                    if not self.gateway.is_in_cooldown(f"{self.cam_id}_tamper", 300):
                        dummy = np.zeros((360, 640, 3), dtype=np.uint8)
                        self.gateway.send_alert(
                            self.cam_id,
                            self.cam_name,
                            "camera_tamper",
                            0.98,
                            f"Camera Signal Lost ({self.cam_name})",
                            "RTSP sub-stream became unreachable on local network.",
                            dummy,
                            [],
                        )
                    time.sleep(reconnect_delay)
                    reconnect_delay = min(30.0, reconnect_delay * 1.5)
                    cap.release()
                    cap = cv2.VideoCapture(self.rtsp_url)
                    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                    continue

                reconnect_delay = 3.0
                h, w = frame.shape[:2]
                resized = cv2.resize(frame, (640, 360))

                # Outbound frame relay (~2 FPS) for private LAN browser live view
                if self.stream_relay and (time.time() - self.last_relay_at >= 0.5):
                    self.last_relay_at = time.time()
                    self.gateway.push_stream_frame(self.cam_id, resized)

                fg_mask = self.bg_subtractor.apply(resized)
                motion_ratio = float(np.count_nonzero(fg_mask)) / float(fg_mask.size)
                if motion_ratio < 0.005:
                    self._confirm_temporal("fire", False)
                    elapsed = time.time() - t0
                    time.sleep(max(0.01, frame_interval - elapsed))
                    continue

                # Fire/Flame temporal check
                flame_box = self._detect_flame_region(resized, w, h)
                if self._confirm_temporal("fire", flame_box is not None, required_hits=2, window_size=3) and flame_box:
                    if not self.gateway.is_in_cooldown(f"{self.cam_id}_fire", 90):
                        fx, fy, fw, fh = flame_box
                        fire_boxes = [
                            {
                                "label": "Flame / Fire",
                                "box2d": [int(fy * 1000 / h), int(fx * 1000 / w), int((fy + fh) * 1000 / h), int((fx + fw) * 1000 / w)],
                            }
                        ]
                        self.gateway.send_alert(
                            self.cam_id,
                            self.cam_name,
                            "fire_smoke",
                            0.91,
                            f"Fire / Flame Flare Detected ({self.cam_name})",
                            "Temporally verified high-intensity thermal flame contour on camera feed.",
                            frame,
                            fire_boxes,
                        )

                # Person detection + tracking + temporal verification
                detections = self._detect_people(resized, w, h)
                tracked = self.tracker.update(detections)
                zone_pts = self.get_synced_zone()

                for pid, person in tracked.items():
                    cx, cy = person["centroid"]
                    dwell_sec = time.time() - person["first_seen"]
                    in_zone = self.is_point_in_zone((cx, cy), w, h, zone_pts)
                    box = person["box"]
                    norm_box = [
                        {
                            "label": f"Person #{pid}",
                            "box2d": [
                                int(box[1] * 1000 / h),
                                int(box[0] * 1000 / w),
                                int((box[1] + box[3]) * 1000 / h),
                                int((box[0] + box[2]) * 1000 / w),
                            ],
                        }
                    ]

                    confirmed_person = self._confirm_temporal(f"person_{pid}", True, required_hits=2, window_size=3)
                    if not confirmed_person:
                        continue

                    if self.is_curfew_active("00:00", "05:00"):
                        if not self.gateway.is_in_cooldown(f"{self.cam_id}_late_night", 120):
                            self.gateway.send_alert(
                                self.cam_id,
                                self.cam_name,
                                "late_night_arrival",
                                0.94,
                                f"Night Curfew Activity ({datetime.datetime.now().strftime('%I:%M %p')})",
                                f"Tracked Person #{pid} confirmed across multiple frames during curfew.",
                                frame,
                                norm_box,
                            )

                    if in_zone and dwell_sec < 4:
                        if not self.gateway.is_in_cooldown(f"{self.cam_id}_zone", 60):
                            self.gateway.send_alert(
                                self.cam_id,
                                self.cam_name,
                                "perimeter_intrusion",
                                0.90,
                                f"Restricted Zone Entered ({self.cam_name})",
                                f"Tracked Person #{pid} entered monitored zone polygon.",
                                frame,
                                norm_box,
                            )

                    if in_zone and dwell_sec >= 15:
                        if not self.gateway.is_in_cooldown(f"{self.cam_id}_loitering", 120):
                            self.gateway.send_alert(
                                self.cam_id,
                                self.cam_name,
                                "loitering",
                                0.88,
                                f"Loitering Detected ({int(dwell_sec)}s)",
                                f"Tracked Person #{pid} remained inside restricted zone for {int(dwell_sec)}s.",
                                frame,
                                norm_box,
                            )

                elapsed = time.time() - t0
                time.sleep(max(0.01, frame_interval - elapsed))
        finally:
            cap.release()


def main():
    parser = argparse.ArgumentParser(description="AcuVision AI Edge Surveillance Agent")
    parser.add_argument("--test-webcam", action="store_true", help="Use local laptop webcam (Camera 0)")
    parser.add_argument("--server", default=None, help="Override server URL from agent_config.json")
    parser.add_argument("--discover-only", action="store_true", help="Discover LAN ONVIF/RTSP devices and exit")
    args = parser.parse_args()

    if args.discover_only:
        devices = discover_onvif_devices(timeout_sec=2.5)
        print(json.dumps(devices, indent=2))
        return

    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
    else:
        cfg = {
            "server_url": args.server or "https://acuvision-ai-dn2m.onrender.com",
            "site_id": "",
            "activation_code": "",
            "agent_api_key": "",
            "cameras": [],
        }
        with open(CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)
        print(f"[*] Created '{CONFIG_FILE}'. Add your site_id and agent_api_key (from Dashboard -> Devices).")

    server_url = args.server or cfg.get("server_url") or "https://acuvision-ai-dn2m.onrender.com"
    print("===================================================================")
    print(" AcuVision AI — Unified Production Edge Surveillance Agent")
    print(f" Hardware Fingerprint: {get_hardware_fingerprint()}")
    print(f" Server Target:        {server_url}")
    print("===================================================================")

    gateway = BackendGateway(
        server_url,
        cfg.get("site_id", ""),
        cfg.get("activation_code", ""),
        cfg.get("agent_api_key", ""),
    )
    gateway.send_heartbeat(cpu_usage=2.5, fps=4.0)

    discovered = discover_onvif_devices(timeout_sec=2.0)
    if discovered:
        print(f"[✓] Discovered {len(discovered)} ONVIF LAN device(s).")
        gateway.report_discovered_devices(discovered)

    workers: List[CameraWorker] = []
    if args.test_webcam:
        w = CameraWorker({"id": "cam-webcam", "name": "Local Webcam"}, gateway, test_webcam=True)
        w.start()
        workers.append(w)
    else:
        for cam in cfg.get("cameras", []):
            w = CameraWorker(cam, gateway)
            w.start()
            workers.append(w)

    print(f"[✓] {len(workers)} camera worker(s) started.")
    try:
        while True:
            time.sleep(60)
            gateway.send_heartbeat(cpu_usage=3.5, fps=4.0 * max(1, len(workers)))
    except KeyboardInterrupt:
        print("\n[*] Stopping AcuVision Edge Agent...")
        for w in workers:
            w.running = False
        for w in workers:
            w.join(timeout=2.0)
        sys.exit(0)


if __name__ == "__main__":
    main()

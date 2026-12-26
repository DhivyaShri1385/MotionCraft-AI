from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import cv2
import imageio_ffmpeg
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision


MODEL = Path(__file__).resolve().parents[1] / "models" / "pose_landmarker_lite.task"
POSE_LINKS = (
    (11, 12), (11, 13), (13, 15), (12, 14), (14, 16),
    (11, 23), (12, 24), (23, 24), (23, 25), (25, 27),
    (24, 26), (26, 28), (27, 29), (27, 31), (28, 30), (28, 32),
)
LANDMARK_NAMES = (
    "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner", "right_eye",
    "right_eye_outer", "left_ear", "right_ear", "mouth_left", "mouth_right",
    "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist",
    "left_pinky", "right_pinky", "left_index", "right_index", "left_thumb", "right_thumb",
    "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle",
    "left_heel", "right_heel", "left_foot_index", "right_foot_index",
)


def main(source_arg: str, json_arg: str, preview_arg: str) -> int:
    source, json_path, preview_path = map(Path, (source_arg, json_arg, preview_arg))
    capture = cv2.VideoCapture(str(source))
    if not capture.isOpened():
        raise RuntimeError("OpenCV could not open the uploaded video.")

    fps = capture.get(cv2.CAP_PROP_FPS)
    source_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    source_width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
    source_height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
    if fps <= 0 or source_frames <= 0 or source_width <= 0 or source_height <= 0:
        capture.release()
        raise RuntimeError("The video has invalid dimensions, frame rate, or frame count.")

    target_fps = min(15.0, fps)
    frame_step = max(1, math.ceil(fps / target_fps))
    output_fps = fps / frame_step
    scale = min(1.0, 960 / max(source_width, source_height))
    width = max(2, int(source_width * scale) // 2 * 2)
    height = max(2, int(source_height * scale) // 2 * 2)
    source_preview_path = preview_path.with_name(f"{preview_path.stem}_source.mp4")
    writer = cv2.VideoWriter(str(source_preview_path), cv2.VideoWriter_fourcc(*"mp4v"), output_fps, (width, height))
    if not writer.isOpened():
        capture.release()
        raise RuntimeError("OpenCV could not create the preview video.")

    options = vision.PoseLandmarkerOptions(
        base_options=python.BaseOptions(model_asset_path=str(MODEL)),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.45,
        min_pose_presence_confidence=0.45,
        min_tracking_confidence=0.45,
    )
    frames = []
    previous = None
    frame_index = 0
    processed = 0
    try:
        with vision.PoseLandmarker.create_from_options(options) as landmarker:
            while True:
                ok, bgr = capture.read()
                if not ok:
                    break
                if frame_index % frame_step == 0:
                    if bgr.shape[1] != width or bgr.shape[0] != height:
                        bgr = cv2.resize(bgr, (width, height), interpolation=cv2.INTER_AREA)
                    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                    timestamp = round(frame_index * 1000 / fps)
                    result = landmarker.detect_for_video(image, timestamp)
                    detected = []
                    if result.pose_landmarks:
                        landmarks = result.pose_landmarks[0]
                        world = result.pose_world_landmarks[0] if result.pose_world_landmarks else []
                        for index, point in enumerate(landmarks):
                            confidence = float(point.visibility or 0.0)
                            world_point = world[index] if index < len(world) else None
                            coords = [float(point.x), float(point.y), float(point.z)]
                            if previous and index < len(previous) and confidence >= 0.35:
                                prior = previous[index]["normalized"]
                                coords = [0.65 * value + 0.35 * old for value, old in zip(coords, prior)]
                            item = {
                                "name": LANDMARK_NAMES[index],
                                "normalized": {"x": coords[0], "y": coords[1], "z": coords[2]},
                                "visibility": confidence,
                            }
                            if world_point is not None:
                                item["world"] = {
                                    "x": float(world_point.x), "y": float(world_point.y), "z": float(world_point.z)
                                }
                            detected.append(item)
                        previous = [
                            {"normalized": [item["normalized"][axis] for axis in ("x", "y", "z")]}
                            for item in detected
                        ]
                        for start, end in POSE_LINKS:
                            if detected[start]["visibility"] > 0.35 and detected[end]["visibility"] > 0.35:
                                a, b = detected[start]["normalized"], detected[end]["normalized"]
                                p1 = (int(a["x"] * width), int(a["y"] * height))
                                p2 = (int(b["x"] * width), int(b["y"] * height))
                                cv2.line(bgr, p1, p2, (198, 150, 255), 3, cv2.LINE_AA)
                        for item in detected:
                            if item["visibility"] > 0.35:
                                point = item["normalized"]
                                cv2.circle(bgr, (int(point["x"] * width), int(point["y"] * height)), 4, (80, 230, 190), -1, cv2.LINE_AA)
                    else:
                        previous = None
                    frames.append({
                        "frame_index": frame_index,
                        "timestamp_ms": timestamp,
                        "landmarks": detected,
                    })
                    writer.write(bgr)
                    processed += 1
                frame_index += 1
    finally:
        capture.release()
        writer.release()

    try:
        conversion = subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-v", "error",
                "-i", str(source_preview_path), "-an", "-c:v", "libx264",
                "-preset", "fast", "-crf", "23", "-pix_fmt", "yuv420p",
                "-movflags", "+faststart", str(preview_path),
            ],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
        if conversion.returncode != 0:
            raise RuntimeError(conversion.stderr.strip() or "H.264 preview conversion failed.")
    finally:
        source_preview_path.unlink(missing_ok=True)

    detected_count = sum(bool(frame["landmarks"]) for frame in frames)
    if detected_count == 0:
        preview_path.unlink(missing_ok=True)
        raise RuntimeError("No human pose was detected. Use a clip with a clearly visible person.")

    data = {
        "schema": "motioncraft.pose.v1",
        "source": source.name,
        "metadata": {
            "source_fps": fps,
            "sampled_fps": output_fps,
            "source_frame_count": source_frames,
            "processed_frame_count": processed,
            "detected_frame_count": detected_count,
            "source_width": source_width,
            "source_height": source_height,
            "preview_width": width,
            "preview_height": height,
            "landmark_count": 33,
            "model": "MediaPipe Pose Landmarker Lite",
        },
        "frames": frames,
    }
    json_path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(data["metadata"]))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main(*sys.argv[1:4]))
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1)

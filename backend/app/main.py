from __future__ import annotations

import mimetypes
import hashlib
import json
import subprocess
import uuid
from pathlib import Path
from typing import Iterator

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parents[1]
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 500 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024
EXPORT_DIR = BASE_DIR / "exports"
MODEL_PATH = BASE_DIR / "models" / "pose_landmarker_lite.task"
WORKER_PYTHON = BASE_DIR / ".venv" / "Scripts" / "python.exe"
EXPORT_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_TYPES = {
    ".mp4": {"video/mp4", "application/mp4", "application/octet-stream"},
    ".mov": {"video/quicktime", "video/mp4", "application/octet-stream"},
    ".avi": {"video/x-msvideo", "video/avi", "application/octet-stream"},
}

app = FastAPI(title="MotionCraft AI API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/")
def api_index() -> dict[str, str]:
    return {
        "service": "MotionCraft AI API",
        "status": "ok",
        "docs": "/docs",
        "frontend": "http://127.0.0.1:5173/",
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/motion/upload", status_code=201)
async def upload_video(video: UploadFile = File(...)) -> dict[str, object]:
    suffix = Path(video.filename or "").suffix.lower()
    if suffix not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Upload an MP4, MOV, or AVI video.")
    if video.content_type and video.content_type not in ALLOWED_TYPES[suffix]:
        raise HTTPException(status_code=415, detail="The uploaded media type does not match the file extension.")

    video_id = uuid.uuid4().hex
    destination = UPLOAD_DIR / f"{video_id}{suffix}"
    size = 0
    header = bytearray()
    try:
        with destination.open("wb") as output:
            while chunk := await video.read(CHUNK_SIZE):
                if len(header) < 16:
                    header.extend(chunk[: 16 - len(header)])
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="Video exceeds the 500 MB upload limit.")
                output.write(chunk)
        valid_container = (
            (suffix in {".mp4", ".mov"} and header[4:8] == b"ftyp")
            or (suffix == ".avi" and header[:4] == b"RIFF" and header[8:12] == b"AVI ")
        )
        if not valid_container:
            raise HTTPException(status_code=415, detail="The file does not contain a supported MP4/MOV/AVI video container.")
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    finally:
        await video.close()

    (UPLOAD_DIR / f"{video_id}.meta.json").write_text(
        json.dumps({"filename": Path(video.filename or f"video{suffix}").name, "size_bytes": size}),
        encoding="utf-8",
    )
    return {
        "id": video_id,
        "filename": Path(video.filename or f"video{suffix}").name,
        "size_bytes": size,
        "content_type": mimetypes.guess_type(destination.name)[0] or "application/octet-stream",
        "video_url": f"/api/motion/videos/{video_id}/content",
        "processing_available": WORKER_PYTHON.is_file() and MODEL_PATH.is_file(),
    }


def find_video(video_id: str) -> Path:
    if len(video_id) != 32 or any(char not in "0123456789abcdef" for char in video_id):
        raise HTTPException(status_code=404, detail="Video not found.")
    matches = [UPLOAD_DIR / f"{video_id}{suffix}" for suffix in ALLOWED_TYPES if (UPLOAD_DIR / f"{video_id}{suffix}").is_file()]
    if not matches or not matches[0].is_file():
        raise HTTPException(status_code=404, detail="Video not found.")
    return matches[0]


@app.get("/api/motion/recent")
def recent_session() -> dict[str, object]:
    videos = [path for suffix in ALLOWED_TYPES for path in UPLOAD_DIR.glob(f"*{suffix}") if path.is_file()]
    if not videos:
        return {"video": None, "motion_result": None}
    source = max(videos, key=lambda path: path.stat().st_mtime)
    video_id = source.stem
    try:
        metadata = json.loads((UPLOAD_DIR / f"{video_id}.meta.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        metadata = {"filename": source.name, "size_bytes": source.stat().st_size}
    video = {
        "id": video_id,
        "filename": metadata.get("filename", source.name),
        "size_bytes": source.stat().st_size,
        "content_type": mimetypes.guess_type(source.name)[0] or "application/octet-stream",
        "video_url": f"/api/motion/videos/{video_id}/content",
        "processing_available": WORKER_PYTHON.is_file() and MODEL_PATH.is_file(),
    }
    result_id = video_id
    motion_path = EXPORT_DIR / f"{result_id}_motion.json"
    preview_path = EXPORT_DIR / f"{result_id}_preview.mp4"
    if not motion_path.is_file() or not preview_path.is_file():
        digest = file_digest(source)
        for candidate in videos:
            candidate_id = candidate.stem
            candidate_motion = EXPORT_DIR / f"{candidate_id}_motion.json"
            candidate_preview = EXPORT_DIR / f"{candidate_id}_preview.mp4"
            if candidate_id == video_id or candidate.stat().st_size != source.stat().st_size:
                continue
            if candidate_motion.is_file() and candidate_preview.is_file() and file_digest(candidate) == digest:
                result_id, motion_path, preview_path = candidate_id, candidate_motion, candidate_preview
                break
    motion_result = None
    if motion_path.is_file() and preview_path.is_file():
        try:
            data = json.loads(motion_path.read_text(encoding="utf-8"))
            motion_result = {
                "video_id": result_id,
                "motion_url": f"/api/motion/results/{result_id}/motion.json",
                "preview_url": f"/api/motion/results/{result_id}/preview",
                "metadata": data["metadata"],
            }
        except (OSError, json.JSONDecodeError, KeyError):
            motion_result = None
    return {"video": video, "motion_result": motion_result}


def file_chunks(path: Path, start: int, length: int) -> Iterator[bytes]:
    with path.open("rb") as source:
        source.seek(start)
        remaining = length
        while remaining:
            chunk = source.read(min(CHUNK_SIZE, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def file_digest(path: Path) -> bytes:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while chunk := source.read(CHUNK_SIZE):
            digest.update(chunk)
    return digest.digest()


def stream_path(path: Path, request: Request) -> StreamingResponse:
    size = path.stat().st_size
    media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    range_header = request.headers.get("range")
    headers = {"Accept-Ranges": "bytes", "Content-Disposition": f'inline; filename="{path.name}"'}

    if not range_header:
        headers["Content-Length"] = str(size)
        return StreamingResponse(file_chunks(path, 0, size), media_type=media_type, headers=headers)

    try:
        unit, range_value = range_header.strip().split("=", 1)
        if unit != "bytes" or "," in range_value:
            raise ValueError
        start_text, end_text = range_value.split("-", 1)
        if start_text:
            start = int(start_text)
            end = int(end_text) if end_text else size - 1
        else:
            suffix_length = int(end_text)
            start, end = max(0, size - suffix_length), size - 1
        if start < 0 or end < start or start >= size:
            raise ValueError
        end = min(end, size - 1)
    except (ValueError, TypeError):
        raise HTTPException(status_code=416, detail="Invalid byte range.", headers={"Content-Range": f"bytes */{size}"})

    length = end - start + 1
    headers.update({"Content-Length": str(length), "Content-Range": f"bytes {start}-{end}/{size}"})
    return StreamingResponse(file_chunks(path, start, length), status_code=206, media_type=media_type, headers=headers)


@app.get("/api/motion/videos/{video_id}/content")
def stream_video(video_id: str, request: Request) -> StreamingResponse:
    return stream_path(find_video(video_id), request)


class ProcessRequest(BaseModel):
    video_id: str


@app.post("/api/motion/process")
def process_video(payload: ProcessRequest) -> dict[str, object]:
    source = find_video(payload.video_id)
    if not WORKER_PYTHON.is_file() or not MODEL_PATH.is_file():
        raise HTTPException(status_code=503, detail="Pose runtime is not installed. Install backend requirements and the pose model.")

    motion_path = EXPORT_DIR / f"{payload.video_id}_motion.json"
    preview_path = EXPORT_DIR / f"{payload.video_id}_preview.mp4"
    if not motion_path.is_file() or not preview_path.is_file():
        worker = BASE_DIR / "app" / "pose_worker.py"
        try:
            result = subprocess.run(
                [str(WORKER_PYTHON), str(worker), str(source), str(motion_path), str(preview_path)],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=600,
                check=False,
            )
        except subprocess.TimeoutExpired:
            motion_path.unlink(missing_ok=True)
            preview_path.unlink(missing_ok=True)
            raise HTTPException(status_code=504, detail="Pose processing exceeded the 10 minute limit.")
        if result.returncode != 0:
            motion_path.unlink(missing_ok=True)
            preview_path.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail=result.stderr.strip() or "Pose processing failed.")
        try:
            metadata = json.loads(result.stdout.strip().splitlines()[-1])
        except (json.JSONDecodeError, IndexError):
            raise HTTPException(status_code=500, detail="Pose worker returned invalid processing metadata.")
    else:
        try:
            data = json.loads(motion_path.read_text(encoding="utf-8"))
            metadata = data["metadata"]
        except (OSError, json.JSONDecodeError, KeyError):
            motion_path.unlink(missing_ok=True)
            preview_path.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail="Existing motion output is invalid and must be regenerated.")

    return {
        "video_id": payload.video_id,
        "motion_url": f"/api/motion/results/{payload.video_id}/motion.json",
        "preview_url": f"/api/motion/results/{payload.video_id}/preview",
        "metadata": metadata,
    }


@app.get("/api/motion/results/{video_id}/motion.json")
def get_motion_json(video_id: str) -> FileResponse:
    path = EXPORT_DIR / f"{video_id}_motion.json"
    if len(video_id) != 32 or not path.is_file():
        raise HTTPException(status_code=404, detail="Motion output not found.")
    return FileResponse(path, media_type="application/json", filename=f"{video_id}_motion.json")


@app.get("/api/motion/results/{video_id}/preview")
def get_motion_preview(video_id: str, request: Request) -> StreamingResponse:
    path = EXPORT_DIR / f"{video_id}_preview.mp4"
    if len(video_id) != 32 or not path.is_file():
        raise HTTPException(status_code=404, detail="Generated preview not found.")
    return stream_path(path, request)

# MotionCraft AI

MotionCraft is a React and FastAPI prototype for source video upload, browser playback, and inspection of the included Ch33 GLB character.

## Current capabilities

- Uploads MP4, MOV, and AVI files to the FastAPI service (500 MB limit).
- Serves uploaded videos from an API URL with HTTP byte range support for seeking.
- Loads the existing `frontend/public/models/Ch33_nonPBR.glb` asset in a Three.js viewport.
- Reports the model's actual skeleton and embedded clips, and plays the first embedded clip.
- Loads and inspects a user supplied JSON file without assuming an undocumented motion schema.

Pose extraction uses MediaPipe Pose Landmarker Lite on sampled frames and returns named landmarks, confidence values, world coordinates, and an annotated MP4 preview. Processing a video does not yet retarget those landmarks onto the Ch33 skeleton; the 3D studio reports this separately from embedded character clips.

## Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

The Vite frontend defaults to `http://127.0.0.1:8000` for the API. Set `VITE_API_BASE_URL` in the frontend environment to override it.

## Run the backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Health check: `http://127.0.0.1:8000/health`.

Motion API:

- `POST /api/motion/upload` — multipart field `video`; returns a safe API playback URL.
- `GET /api/motion/videos/{id}/content` — streams video with byte range support.
- `POST /api/motion/process` — runs MediaPipe and generates motion JSON plus an annotated preview.
- `GET /api/motion/results/{id}/motion.json` — returns the generated motion data.
- `GET /api/motion/results/{id}/preview` — streams the annotated MP4 preview with byte range support.

Uploaded videos are stored in `backend/uploads/`, with outputs in `backend/exports/`. Authentication and per-user authorization are not present in this starter checkout. The pose model is stored at `backend/models/pose_landmarker_lite.task`.

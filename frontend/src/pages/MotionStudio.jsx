import { useEffect, useRef, useState } from "react";
import { Activity, AlertCircle, ArrowRight, Box, CheckCircle2, Download, FileVideo2, LoaderCircle, UploadCloud, Video } from "lucide-react";
import { apiUrl, processVideo, uploadVideo } from "../services/api";

const MAX_BYTES = 500 * 1024 * 1024;
const ACCEPTED = new Set(["mp4", "mov", "avi"]);
const sizeLabel = (bytes) => bytes < 1024 ** 2 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

export default function MotionStudio({ onVideoReady, video, motionResult, onProcessed, setActivePage }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [localUrl, setLocalUrl] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const playerRef = useRef(null);

  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl); }, [localUrl]);

  const chooseFile = (candidate) => {
    if (!candidate) return;
    const extension = candidate.name.split(".").pop()?.toLowerCase();
    if (!ACCEPTED.has(extension)) { setError("Choose an MP4, MOV, or AVI video."); return; }
    if (candidate.size > MAX_BYTES) { setError("The maximum upload size is 500 MB."); return; }
    if (localUrl) URL.revokeObjectURL(localUrl);
    setFile(candidate);
    setUploadedFile(null);
    setLocalUrl(URL.createObjectURL(candidate));
    setMessage(""); setError(""); setProgress(0);
  };

  const handleUpload = async () => {
    if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const uploaded = await uploadVideo(file, setProgress);
      const ready = { ...uploaded, filename: uploaded.filename, sizeLabel: sizeLabel(uploaded.size_bytes), url: apiUrl(uploaded.video_url) };
      if (video?.id !== uploaded.id) onProcessed(null);
      onVideoReady(ready);
      setUploadedFile(file);
      setMessage("Video uploaded and ready. Select Process video to generate pose data and an annotated preview.");
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  };

  const handleProcess = async () => {
    if (!video?.id) return;
    setProcessing(true); setBusy(true); setError(""); setMessage("Pose estimation is running on sampled video frames.");
    try {
      const output = await processVideo(video.id);
      const ready = { ...output, motion_url: apiUrl(output.motion_url), preview_url: apiUrl(output.preview_url) };
      onProcessed(ready);
      setMessage(`Pose processing complete. Detected poses in ${output.metadata.detected_frame_count} of ${output.metadata.processed_frame_count} sampled frames.`);
    } catch (cause) { setError(cause.message); setMessage(""); }
    finally { setProcessing(false); setBusy(false); }
  };

  const uploadedSelection = video && (!file || uploadedFile === file);
  const displayedUrl = uploadedFile === file && video?.url ? video.url : localUrl || video?.url;
  return <div className="motion-page">
    <header className="page-heading"><div><span className="eyebrow">CAPTURE WORKSPACE</span><h1>Motion capture</h1><p>Upload a source video and preview the original clip.</p></div><span className="status-pill"><span/> API upload available</span></header>
    <div className="capture-grid">
      <section className="panel capture-upload">
        <div className={`dropzone ${dragging ? "is-dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files?.[0]); }}>
          <input ref={inputRef} type="file" accept="video/mp4,video/quicktime,video/x-msvideo,.mp4,.mov,.avi" hidden onChange={(event) => chooseFile(event.target.files?.[0])}/>
          <div className="drop-icon"><UploadCloud size={24}/></div><h2>Drop a video here</h2><p>MP4, MOV, or AVI · maximum 500 MB</p>
          <button className="secondary-button" onClick={() => inputRef.current?.click()}>Browse files</button>
        </div>
        {file && <div className="selected-file"><FileVideo2 size={20}/><div><strong>{file.name}</strong><span>{sizeLabel(file.size)}</span></div><button className="secondary-button" disabled={busy || uploadedFile === file} onClick={handleUpload}>{busy ? <><LoaderCircle className="spin" size={15}/> Uploading {progress}%</> : uploadedFile === file ? "Uploaded" : "Upload video"}</button></div>}
        {message && <p className="notice success"><CheckCircle2 size={16}/>{message}</p>}
        {error && <p className="notice error"><AlertCircle size={16}/>{error}</p>}
        {uploadedSelection && <div className="next-step-card"><div className="next-step-icon"><CheckCircle2 size={19}/></div><div><strong>{motionResult ? "Motion data generated" : "Video uploaded — next, process motion"}</strong><p>{motionResult ? "Pose landmarks and an annotated preview are ready. Load them in the 3D studio to inspect the output." : "Run pose estimation to extract real body landmarks and create a preview. Processing may take a few minutes for a large video."}</p></div><button className="primary-button" disabled={busy || Boolean(motionResult)} onClick={handleProcess}>{busy ? <><LoaderCircle className="spin" size={15}/> {processing ? "Processing video…" : `Uploading ${progress}%`}</> : motionResult ? <><CheckCircle2 size={16}/> Processed</> : <><Activity size={16}/> Process video</>}</button></div>}
        {motionResult && <div className="output-summary"><div><strong>Pose output</strong><span>{motionResult.metadata.detected_frame_count} / {motionResult.metadata.processed_frame_count} sampled frames · {motionResult.metadata.landmark_count} landmarks</span></div><a className="secondary-button" href={motionResult.motion_url} download><Download size={15}/> Download motion JSON</a><button className="secondary-button" onClick={() => setActivePage("3D Animation Studio")}><Box size={15}/> Open 3D studio <ArrowRight size={14}/></button></div>}
      </section>
      <section className="panel preview-panel"><div className="panel-heading"><div><h3>Original video</h3><p>{file?.name || video?.filename || "Preview appears after selecting a file"}</p></div><Video size={19}/></div>
        {displayedUrl ? <video ref={playerRef} key={displayedUrl} className="video-player" src={displayedUrl} controls playsInline preload="metadata" onError={() => setError("The browser could not play this video. Check its codec or connection.")}/> : <div className="video-empty"><Video size={28}/><span>Select a video to preview it</span></div>}
        <div className="video-caption">Uploaded source video</div>
        {motionResult?.preview_url && <><div className="panel-heading generated-heading"><div><h3>Generated pose preview</h3><p>Annotated sampled frames from the real pose estimator</p></div></div><video className="video-player" src={motionResult.preview_url} controls playsInline preload="metadata"/></>}
      </section>
    </div>
  </div>;
}

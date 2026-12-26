import { Activity, ArrowRight, CheckCircle2, FileJson2 } from "lucide-react";

export default function MotionAnalysisPage({ video, motionResult, setActivePage }) {
  const metadata = motionResult?.metadata;
  return <div className="dashboard">
    <header className="page-heading"><div><span className="eyebrow">MOTION INSIGHTS</span><h1>Motion analysis</h1><p>Pose detection results from the current uploaded video.</p></div></header>
    {motionResult ? <section className="content-grid">
      <article className="panel projects-panel"><div className="panel-heading"><div><h2>Analysis complete</h2><p>{video?.filename || "Current video"}</p></div><CheckCircle2 color="var(--success, #42b883)"/></div>
        <div className="stats-grid analysis-stats"><div><strong>{metadata.detected_frame_count}</strong><span>Frames with pose</span></div><div><strong>{metadata.processed_frame_count}</strong><span>Sampled frames</span></div><div><strong>{metadata.landmark_count}</strong><span>Landmarks per frame</span></div></div>
        <p>Pose landmarks were generated from this video and are available to inspect in the 3D studio.</p>
        <div className="panel-actions"><a className="secondary-button" href={motionResult.motion_url} download><FileJson2 size={16}/> Download motion JSON</a><button className="primary-button" onClick={() => setActivePage("3D Animation Studio")}>View 3D motion <ArrowRight size={16}/></button></div>
      </article>
      <article className="panel"><div className="panel-heading"><div><h2>Annotated pose preview</h2><p>Processed output from the pose estimator</p></div><Activity size={19}/></div><video className="video-player" src={motionResult.preview_url} controls playsInline preload="metadata"/></article>
    </section> : <section className="panel empty-analysis"><div className="video-empty"><Activity size={30}/><strong>{video ? "This video is ready for analysis" : "No video to analyze yet"}</strong><span>{video ? `Process ${video.filename} in Motion Capture to generate pose landmarks and a preview.` : "Upload a video, then process it to generate pose landmarks and a preview."}</span><button className="primary-button" onClick={() => setActivePage("Motion Capture")}>{video ? "Process current video" : "Upload a video"} <ArrowRight size={16}/></button></div></section>}
  </div>;
}

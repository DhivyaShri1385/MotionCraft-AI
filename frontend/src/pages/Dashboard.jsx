import { Activity, ArrowRight, Box, CircleHelp, Film, Plus, Sparkles, Video } from "lucide-react";
import StatCard from "../components/StatCard";

export default function Dashboard({ setActivePage, video, motionResult }) {
  return <div className="dashboard">
    <section className="welcome-row">
      <div><span className="eyebrow">MOTION WORKSPACE</span><h1>Build motion from video.</h1><p>Upload a clip, inspect it, and explore the available 3D character assets.</p></div>
      <button className="primary-button" onClick={() => setActivePage("Motion Capture")}><Plus size={17}/> Upload a video</button>
    </section>
    <section className="stats-grid">
      <StatCard title="Uploaded video" value={video ? "1" : "0"} detail={video ? "Current session" : "No video in this session"} icon={Video}/>
      <StatCard title="Motion outputs" value={motionResult ? "1" : "0"} detail={motionResult ? `${motionResult.metadata.detected_frame_count} frames with pose detected` : "No processed motion yet"} icon={Activity}/>
      <StatCard title="3D character" value="Ready" detail="Ch33 GLB asset" icon={Box}/>
      <StatCard title="Preview files" value={motionResult ? "1" : "0"} detail={motionResult ? "Annotated pose preview ready" : "No generated preview yet"} icon={Film}/>
    </section>
    <section className="content-grid">
      <article className="panel projects-panel">
        <div className="panel-heading"><div><h3>Current session</h3><p>Files available to this browser session</p></div><button className="text-button" onClick={() => setActivePage("Motion Capture")}>Open capture <ArrowRight size={15}/></button></div>
        {video ? <div className="project-row"><div className="project-icon"><Video size={19}/></div><div className="project-details"><strong>{video.filename}</strong><span>{video.sizeLabel} · {motionResult ? "pose processed" : "uploaded video"}</span></div><span className={`status ${motionResult ? "green" : "blue"}`}>{motionResult ? "Processed" : "Available"}</span></div> : <div className="empty-state"><Film size={24}/><strong>No uploaded video yet</strong><span>Choose an MP4, MOV, or AVI file to begin.</span></div>}
        <button className="new-project-button" onClick={() => setActivePage("Motion Capture")}><Plus size={16}/> Select a video</button>
      </article>
      <aside className="right-column">
        <article className="assistant-card"><div className="assistant-heading"><Sparkles size={21}/><span>PROJECT STATUS</span></div><h3>{motionResult ? "Motion processing complete" : video ? "Video is ready to process" : "Capture is ready"}</h3><p>{motionResult ? `${motionResult.metadata.detected_frame_count} frames contain detected pose data. Review the analysis or export the generated files.` : video ? "Run pose estimation on the current upload to create motion data and an annotated preview." : "Upload a video, then process it to generate pose data and a preview."}</p><button className="assistant-button" onClick={() => setActivePage(motionResult ? "Motion Analysis" : "Motion Capture")}>{motionResult ? "View motion analysis" : "Open capture"} <ArrowRight size={15}/></button></article>
        <article className="quick-panel"><h3>Quick actions</h3><button onClick={() => setActivePage("Motion Capture")}><Video size={17}/><span>Upload a source video</span><ArrowRight size={15}/></button><button onClick={() => setActivePage("3D Animation Studio")}><Box size={17}/><span>Open the 3D character</span><ArrowRight size={15}/></button><button onClick={() => setActivePage("AI Assistant")}><CircleHelp size={17}/><span>Check available features</span><ArrowRight size={15}/></button></article>
      </aside>
    </section>
  </div>;
}

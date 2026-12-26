import { ArrowRight, Download, FileJson2, FileVideo2 } from "lucide-react";

export default function ExportCenter({ video, motionResult, setActivePage }) {
  return <div className="dashboard">
    <header className="page-heading"><div><span className="eyebrow">OUTPUTS</span><h1>Export center</h1><p>Download files generated from the current video.</p></div></header>
    {motionResult ? <section className="panel projects-panel"><div className="panel-heading"><div><h2>Generated exports</h2><p>For {video?.filename || "the current video"}</p></div><Download size={19}/></div>
      <a className="project-row export-row" href={motionResult.motion_url} download><div className="project-icon"><FileJson2 size={19}/></div><div className="project-details"><strong>Motion data JSON</strong><span>Frame pose landmarks and capture metadata</span></div><span className="status green">Download <Download size={14}/></span></a>
      <a className="project-row export-row" href={motionResult.preview_url} download><div className="project-icon"><FileVideo2 size={19}/></div><div className="project-details"><strong>Annotated pose preview</strong><span>Processed video with detected pose overlay</span></div><span className="status green">Download <Download size={14}/></span></a>
      <div className="panel-actions"><button className="secondary-button" onClick={() => setActivePage("Motion Analysis")}>View analysis <ArrowRight size={15}/></button><button className="primary-button" onClick={() => setActivePage("3D Animation Studio")}>Open 3D studio <ArrowRight size={15}/></button></div>
    </section> : <section className="panel empty-analysis"><div className="video-empty"><Download size={30}/><strong>{video ? "No exports for this video yet" : "No exports yet"}</strong><span>{video ? "Process the uploaded video to create the motion JSON and annotated preview." : "Upload and process a video to create downloadable motion data and a pose preview."}</span><button className="primary-button" onClick={() => setActivePage("Motion Capture")}>{video ? "Process current video" : "Upload a video"} <ArrowRight size={16}/></button></div></section>}
  </div>;
}

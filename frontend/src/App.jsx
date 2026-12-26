import { lazy, Suspense, useEffect, useState } from "react";
import MainLayout from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import MotionStudio from "./pages/MotionStudio";
import AssistantPage from "./pages/AssistantPage";
import MotionAnalysisPage from "./pages/MotionAnalysisPage";
import ExportCenter from "./pages/ExportCenter";
import { apiUrl, getRecentSession } from "./services/api";

const AnimationStudio = lazy(() => import("./components/AnimationStudio"));

export default function App() {
  const [activePage, setActivePage] = useState("Overview");
  const [video, setVideo] = useState(null);
  const [motionResult, setMotionResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getRecentSession().then((session) => {
      if (cancelled) return;
      if (session.video) {
        const size = session.video.size_bytes;
        setVideo({ ...session.video, sizeLabel: size < 1024 ** 2 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 ** 2).toFixed(1)} MB`, url: apiUrl(session.video.video_url) });
      }
      if (session.motion_result) {
        setMotionResult({ ...session.motion_result, motion_url: apiUrl(session.motion_result.motion_url), preview_url: apiUrl(session.motion_result.preview_url) });
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  let page;
  if (activePage === "Overview") page = <Dashboard setActivePage={setActivePage} video={video} motionResult={motionResult} />;
  else if (activePage === "Motion Capture") page = <MotionStudio onVideoReady={setVideo} video={video} motionResult={motionResult} onProcessed={setMotionResult} setActivePage={setActivePage} />;
  else if (activePage === "3D Animation Studio") {
    page = <Suspense fallback={<div className="page-loading">Loading 3D studio…</div>}><AnimationStudio video={video} motionResult={motionResult} setActivePage={setActivePage} /></Suspense>;
  } else if (activePage === "Motion Analysis") page = <MotionAnalysisPage video={video} motionResult={motionResult} setActivePage={setActivePage} />;
  else if (activePage === "AI Assistant") page = <AssistantPage setActivePage={setActivePage} video={video} motionResult={motionResult} />;
  else if (activePage === "Export Center") page = <ExportCenter video={video} motionResult={motionResult} setActivePage={setActivePage} />;

  return <MainLayout activePage={activePage} setActivePage={setActivePage}>{page}</MainLayout>;
}

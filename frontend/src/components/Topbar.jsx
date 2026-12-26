import { CircleUserRound } from "lucide-react";

export default function Topbar({ activePage }) {
  return <header className="topbar">
    <div><span className="breadcrumb">MotionCraft / </span><strong>{activePage}</strong></div>
    <div className="topbar-actions"><span className="workspace-mode">LOCAL PROTOTYPE</span><div className="profile"><div className="avatar"><CircleUserRound size={16}/></div><div className="profile-info"><strong>Workspace</strong><span>Local session</span></div></div></div>
  </header>;
}

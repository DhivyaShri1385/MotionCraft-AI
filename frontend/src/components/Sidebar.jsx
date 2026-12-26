
import {
  LayoutDashboard, Video, Box, Activity,
  Bot, Download, Zap
} from "lucide-react";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Motion Capture", icon: Video },
  { label: "3D Animation Studio", icon: Box },
  { label: "Motion Analysis", icon: Activity },
  { label: "AI Assistant", icon: Bot },
  { label: "Export Center", icon: Download },
];

export default function Sidebar({ activePage, setActivePage }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon"><Zap size={23} /></div>
        <div>
          <h2>MotionCraft</h2>
          <span>INTELLIGENT STUDIO</span>
        </div>
      </div>

      <div className="workspace-label">WORKSPACE</div>

      <nav className="nav-list">
        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              className={`nav-item ${
                activePage === item.label ? "active" : ""
              }`}
              onClick={() => setActivePage(item.label)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <div className="plan-card">
          <div className="plan-icon"><Zap size={17}/></div>
          <strong>Prototype workspace</strong>
          <p>Frontend connected to the local API.</p>
        </div>
      </div>
    </aside>
  );
}

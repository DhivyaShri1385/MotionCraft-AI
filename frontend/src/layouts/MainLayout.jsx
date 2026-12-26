import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";

export default function MainLayout({ activePage, setActivePage, children }) {
  return <div className="app-shell">
    <Sidebar activePage={activePage} setActivePage={setActivePage} />
    <main className="main-area"><Topbar activePage={activePage} />{children}</main>
  </div>;
}

export default function StatCard({ title, value, detail, icon: Icon }) {
  return <article className="stat-card"><div className="stat-top"><span className="stat-icon"><Icon size={19}/></span><span className="stat-value">{value}</span></div><h2>{title}</h2><p>{detail}</p></article>;
}

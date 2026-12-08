import SubPageShell from '../components/SubPageShell';

export default function ComingSoon({ title, line }) {
  return (
    <SubPageShell title={title}>
      <div className="soon-card">
        <p className="soon-kicker">Battle Lobbies</p>
        <h2>{title}</h2>
        <p>{line}</p>
      </div>
    </SubPageShell>
  );
}

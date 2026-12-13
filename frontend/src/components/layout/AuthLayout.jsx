import Logo from '../common/Logo';

export default function AuthLayout({ children }) {
  return (
    <div className="auth">
      <section className="auth-side">
        <Logo to="/login" />
        <div>
          <h1>Quick fingers. Sharp minds.</h1>
          <p>Run live quiz competitions your class will talk about. Teachers build and host, students join with a code and race the clock.</p>
          <div className="buzz-tiles" aria-hidden="true">
            <div className="buzz-tile">A</div><div className="buzz-tile">B</div><div className="buzz-tile">C</div><div className="buzz-tile">D</div>
          </div>
        </div>
        <span className="small" style={{ color: '#9a96d4' }}>Works on any phone, tablet or laptop</span>
      </section>
      <section className="auth-main"><div className="auth-card">{children}</div></section>
    </div>
  );
}

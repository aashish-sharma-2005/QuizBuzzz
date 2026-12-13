import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Home, History, LogOut } from 'lucide-react';
import Logo from '../common/Logo';
import Avatar from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const link = ({ isActive }) => `nav-link ${isActive ? 'active' : ''}`;
  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <Logo to="/student" />
          <nav aria-label="Main">
            <NavLink end to="/student" className={link}><Home size={17} /> Home</NavLink>
            <NavLink to="/student/results" className={link}><History size={17} /> My results</NavLink>
          </nav>
          <div className="who"><Avatar name={user.name} size="sm" /><span>{user.name}</span></div>
          <button className="icon-btn" style={{ color: '#c9c6ee' }} onClick={async () => { await logout(); nav('/login'); }} aria-label="Log out" title="Log out"><LogOut size={18} /></button>
        </div>
      </header>
      <main className="student-main"><Outlet /></main>
    </>
  );
}

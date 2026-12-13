import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Trophy, PlusCircle, LogOut } from 'lucide-react';
import Logo from '../common/Logo';
import Avatar from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';

export default function TeacherLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const link = ({ isActive }) => `nav-link ${isActive ? 'active' : ''}`;
  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo to="/teacher" />
        <nav aria-label="Main">
          <NavLink end to="/teacher" className={link}><LayoutDashboard size={19} /> Dashboard</NavLink>
          <NavLink to="/teacher/competitions" className={link}><Trophy size={19} /> Competitions</NavLink>
          <NavLink to="/teacher/quizzes/new" className={link}><PlusCircle size={19} /> New quiz</NavLink>
        </nav>
        <div className="side-user">
          <Avatar name={user.name} />
          <div className="who"><b className="ellipsis">{user.name}</b><span>Teacher</span></div>
          <button className="icon-btn" onClick={async () => { await logout(); nav('/login'); }} aria-label="Log out" title="Log out"><LogOut size={18} /></button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}

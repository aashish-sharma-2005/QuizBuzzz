import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoading } from '../components/common/Spinner';
import TeacherLayout from '../components/layout/TeacherLayout';
import StudentLayout from '../components/layout/StudentLayout';
import Login from '../pages/Login';
import Register from '../pages/Register';

const TeacherDashboard = lazy(() => import('../pages/teacher/TeacherDashboard'));
const QuizBuilder = lazy(() => import('../pages/teacher/QuizBuilder'));
const Competitions = lazy(() => import('../pages/teacher/Competitions'));
const HostConsole = lazy(() => import('../pages/teacher/HostConsole'));
const CompetitionResults = lazy(() => import('../pages/teacher/CompetitionResults'));
const StudentDashboard = lazy(() => import('../pages/student/StudentDashboard'));
const JoinCompetition = lazy(() => import('../pages/student/JoinCompetition'));
const Play = lazy(() => import('../pages/student/Play'));
const MyResults = lazy(() => import('../pages/student/MyResults'));
const Results = lazy(() => import('../pages/student/Results'));

const home = (u) => (u ? (u.role === 'teacher' ? '/teacher' : '/student') : '/login');

function Guard({ role, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (user.role !== role) return <Navigate to={home(user)} replace />;
  return children;
}

function Public({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  return user ? <Navigate to={home(user)} replace /> : children;
}

function Root() {
  const { user, loading } = useAuth();
  return loading ? <PageLoading /> : <Navigate to={home(user)} replace />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<Root />} />
        <Route path="/login" element={<Public><Login /></Public>} />
        <Route path="/register" element={<Public><Register /></Public>} />

        <Route path="/teacher" element={<Guard role="teacher"><TeacherLayout /></Guard>}>
          <Route index element={<TeacherDashboard />} />
          <Route path="quizzes/new" element={<QuizBuilder />} />
          <Route path="quizzes/:id" element={<QuizBuilder />} />
          <Route path="competitions" element={<Competitions />} />
          <Route path="host/:id" element={<HostConsole />} />
          <Route path="competitions/:id/results" element={<CompetitionResults />} />
        </Route>

        {/* Short link teachers can share: /join/ABC123 */}
        <Route path="/join/:code" element={<Guard role="student"><StudentLayout /></Guard>}>
          <Route index element={<JoinCompetition />} />
        </Route>
        <Route path="/play/:id" element={<Guard role="student"><StudentLayout /></Guard>}>
          <Route index element={<Play />} />
        </Route>
        <Route path="/student" element={<Guard role="student"><StudentLayout /></Guard>}>
          <Route index element={<StudentDashboard />} />
          <Route path="join" element={<JoinCompetition />} />
          <Route path="results" element={<MyResults />} />
          <Route path="results/:id" element={<Results />} />
        </Route>

        <Route path="*" element={<Root />} />
      </Routes>
    </Suspense>
  );
}

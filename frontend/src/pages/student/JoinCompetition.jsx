import { useParams } from 'react-router-dom';
import JoinForm from './JoinForm';

export default function JoinCompetition() {
  const { code } = useParams();
  return (
    <div className="card card-pad stack" style={{ maxWidth: 460, margin: '40px auto' }}>
      <div className="center"><h1>Join a game</h1><p className="muted" style={{ marginTop: 6 }}>Type the code your teacher is showing on screen.</p></div>
      <JoinForm initial={code || ''} />
    </div>
  );
}

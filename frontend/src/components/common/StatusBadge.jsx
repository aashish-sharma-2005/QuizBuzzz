const LABEL = { draft: 'Draft', published: 'Published', waiting: 'Waiting for players', running: 'Live', completed: 'Completed', cancelled: 'Cancelled' };
export default function StatusBadge({ status }) {
  return <span className={`badge ${status}`}>{status === 'running' && <i className="dot" />}{LABEL[status] || status}</span>;
}

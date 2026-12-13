export const Spinner = () => <span className="spinner" role="status" aria-label="Loading" />;
export const PageLoading = () => <div className="page-loading"><Spinner /></div>;
export const Empty = ({ title, children, action }) => (
  <div className="empty"><h3>{title}</h3><p>{children}</p>{action}</div>
);

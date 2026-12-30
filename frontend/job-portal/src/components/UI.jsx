import { Link } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
export function QueryState({ query, children }) {
  if (query.isError)
    return (
      <div className="notice" role="alert">
        <p>{query.error.message}</p>
        <button className="btn secondary" onClick={() => query.refetch()}>
          <RotateCw /> Retry
        </button>
      </div>
    );
  if (query.currentData === undefined)
    return (
      <div className="notice" role="status">
        Loading…
      </div>
    );
  return children;
}
export function Empty({ title, detail, to, label }) {
  return (
    <div className="notice">
      <h2>{title}</h2>
      <p>{detail}</p>
      {to && (
        <Link className="btn" to={to}>
          {label}
        </Link>
      )}
    </div>
  );
}
export function Page({ title, subtitle, action, children, narrow = false }) {
  return (
    <div className={'wrap page ' + (narrow ? 'narrow' : '')}>
      <div className="spread heading">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
export function Status({ value }) {
  return <span className={'status ' + value}>{value}</span>;
}
export function FormError({ error }) {
  return error ? (
    <p className="error" role="alert">
      {error.message}
    </p>
  ) : null;
}

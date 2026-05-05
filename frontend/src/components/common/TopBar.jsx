import { useLocation } from 'react-router-dom';

const pageTitles = {
  '/': 'Dashboard',
  '/sessions': 'Sessions',
  '/logs': 'Keystroke Logs',
  '/alerts': 'Alert Rules',
  '/users': 'Users',
  '/settings': 'Settings',
};

export default function TopBar() {
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'Keystroke Auditor';

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-6">
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      <div className="flex items-center gap-4">
        <span className="text-sm text-gray-500">
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        </span>
        <div className="h-8 w-px bg-gray-200" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        </div>
      </div>
    </header>
  );
}
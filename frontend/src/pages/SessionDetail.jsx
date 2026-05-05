import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Clock, Monitor, Keyboard, Activity } from 'lucide-react';
import { dashboardAPI } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export default function SessionDetail() {
  const { id } = useParams();
  const [session, setSession] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 50;

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await dashboardAPI.getSessions();
        const found = (res.data.sessions || []).find((s) => s._id === id);
        setSession(found || null);

        const logsRes = await dashboardAPI.getSessionLogs(id, {
          limit: pageSize,
          skip: page * pageSize,
        });
        setLogs(logsRes.data.logs || []);
      } catch {
        setSession(null);
        setLogs([]);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [id, page]);

  if (loading) return <LoadingSpinner />;
  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-400">
        <Monitor className="h-16 w-16 mb-4" />
        <p className="text-lg font-medium">Session not found</p>
        <Link to="/sessions" className="text-indigo-600 hover:text-indigo-500 mt-2">
          Back to sessions
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/sessions"
          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            {session.hostname || 'Unknown Host'}
          </h2>
          <p className="text-sm text-gray-500 font-mono">Session ID: {id}</p>
        </div>
        <span
          className={`ml-auto ${
            session.status === 'active' ? 'badge-active' : 'badge-stopped'
          }`}
        >
          {session.status === 'active' && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse mr-1.5" />
          )}
          {session.status}
        </span>
      </div>

      {/* Info cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex items-center gap-3">
          <div className="rounded-lg bg-indigo-50 p-3">
            <Keyboard className="h-5 w-5 text-indigo-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Keystrokes</p>
            <p className="text-lg font-bold text-gray-900">
              {(session.keystroke_count || 0).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="rounded-lg bg-emerald-50 p-3">
            <Clock className="h-5 w-5 text-emerald-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Started</p>
            <p className="text-sm font-medium text-gray-900">
              {new Date(session.started_at).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="rounded-lg bg-amber-50 p-3">
            <Activity className="h-5 w-5 text-amber-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Platform</p>
            <p className="text-sm font-medium text-gray-900">
              {session.os_platform || 'Unknown'}
            </p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="rounded-lg bg-blue-50 p-3">
            <Monitor className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Agent ID</p>
            <p className="text-sm font-mono text-gray-900">
              {session.agent_id?.slice(0, 20)}…
            </p>
          </div>
        </div>
      </div>

      {/* Keystroke Log Table */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Keystroke Activity
        </h3>

        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <Keyboard className="h-12 w-12 mb-3" />
            <p className="text-sm">No keystrokes recorded yet</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto -mx-6">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Key', 'Window Title', 'Process', 'Timestamp'].map((h) => (
                      <th
                        key={h}
                        className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {logs.map((log, i) => (
                    <tr key={log._id || i} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-3">
                        <code className="rounded bg-gray-100 px-2 py-0.5 text-sm font-mono text-gray-800">
                          {log.key}
                        </code>
                      </td>
                      <td className="px-6 py-3 text-sm text-gray-600 max-w-xs truncate">
                        {log.window_title || '—'}
                      </td>
                      <td className="px-6 py-3 text-sm text-gray-500">
                        {log.process_name || '—'}
                      </td>
                      <td className="px-6 py-3 text-sm text-gray-500">
                        {new Date(log.captured_at).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
              <button
                className="btn-secondary text-sm"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span className="text-sm text-gray-500">Page {page + 1}</span>
              <button
                className="btn-secondary text-sm"
                disabled={logs.length < pageSize}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
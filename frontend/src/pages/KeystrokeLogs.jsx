import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Keyboard, Search, Download, Clock } from 'lucide-react';
import { dashboardAPI } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import DataTable from '../components/common/DataTable';

export default function KeystrokeLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [sessions, setSessions] = useState([]);
  const [page, setPage] = useState(0);
  const pageSize = 100;

  const fetchLogs = useCallback(async () => {
    try {
      const params = { limit: pageSize, skip: page * pageSize };
      if (sessionFilter) params.session_id = sessionFilter;
      const res = await dashboardAPI.getLogs(params);
      setLogs(res.data.logs || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [sessionFilter, page]);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 15000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  useEffect(() => {
    dashboardAPI.getSessions({ limit: 100 }).then((res) => {
      setSessions(res.data.sessions || []);
    }).catch(() => {});
  }, []);

  const filtered = logs.filter((l) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      l.key?.toLowerCase().includes(q) ||
      l.window_title?.toLowerCase().includes(q) ||
      l.process_name?.toLowerCase().includes(q)
    );
  });

  const columns = [
    {
      key: 'timestamp',
      label: 'Timestamp',
      render: (row) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          <Clock className="h-3.5 w-3.5" />
          {new Date(row.timestamp).toLocaleString()}
        </div>
      ),
    },
    {
      key: 'key',
      label: 'Key',
      render: (row) => (
        <kbd className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-800 border border-gray-300">
          {row.key}
        </kbd>
      ),
    },
    {
      key: 'window_title',
      label: 'Window',
      render: (row) => (
        <span className="text-sm text-gray-600 truncate max-w-xs block" title={row.window_title}>
          {row.window_title || '—'}
        </span>
      ),
    },
    {
      key: 'process_name',
      label: 'Process',
      render: (row) => (
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">
          {row.process_name || '—'}
        </span>
      ),
    },
    {
      key: 'session_id',
      label: 'Session',
      render: (row) => (
        <Link
          to={`/sessions/${row.session_id}`}
          className="text-xs text-indigo-600 hover:text-indigo-500"
        >
          {row.session_id?.slice(-8)}
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            className="input-field pl-9"
            placeholder="Search keys, windows, processes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input-field w-64"
          value={sessionFilter}
          onChange={(e) => { setSessionFilter(e.target.value); setPage(0); }}
        >
          <option value="">All Sessions</option>
          {sessions.map((s) => (
            <option key={s._id} value={s._id}>
              {s.hostname} ({s._id.slice(-8)}…)
            </option>
          ))}
        </select>
        <button className="btn-secondary text-sm" onClick={() => {}}>
          <Download className="h-4 w-4" />
          Export
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          emptyMessage="No keystroke logs found"
          emptyIcon={Keyboard}
        />
      )}
    </div>
  );
}
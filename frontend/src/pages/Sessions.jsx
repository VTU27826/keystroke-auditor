import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Monitor, Search, Clock, Filter } from 'lucide-react';
import { dashboardAPI } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import DataTable from '../components/common/DataTable';

export default function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    const fetch = async () => {
      try {
        const params = {};
        if (statusFilter) params.status = statusFilter;
        const res = await dashboardAPI.getSessions(params);
        setSessions(res.data.sessions || []);
      } catch {
        setSessions([]);
      } finally {
        setLoading(false);
      }
    };
    fetch();
    const interval = setInterval(fetch, 10000);
    return () => clearInterval(interval);
  }, [statusFilter]);

  const filtered = sessions.filter((s) =>
    s.hostname?.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: 'status',
      label: 'Status',
      render: (row) =>
        row.status === 'active' ? (
          <span className="badge-active flex items-center gap-1.5 w-fit">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Active
          </span>
        ) : (
          <span className="badge-stopped">Stopped</span>
        ),
    },
    {
      key: 'hostname',
      label: 'Hostname',
      render: (row) => (
        <Link
          to={`/sessions/${row._id}`}
          className="font-medium text-indigo-600 hover:text-indigo-500"
        >
          {row.hostname || 'Unknown'}
        </Link>
      ),
    },
    {
      key: 'agent_id',
      label: 'Agent ID',
      render: (row) => (
        <span className="text-sm text-gray-500 font-mono">
          {row.agent_id?.slice(0, 16)}…
        </span>
      ),
    },
    {
      key: 'keystroke_count',
      label: 'Keystrokes',
      render: (row) => (
        <span className="text-sm font-medium">
          {(row.keystroke_count || 0).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'started_at',
      label: 'Started',
      render: (row) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          <Clock className="h-3.5 w-3.5" />
          {new Date(row.started_at).toLocaleString()}
        </div>
      ),
    },
    {
      key: 'os_platform',
      label: 'Platform',
      render: (row) => <span className="text-sm text-gray-500">{row.os_platform || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            className="input-field pl-9"
            placeholder="Search by hostname..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-gray-400" />
          <select
            className="input-field w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="stopped">Stopped</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          emptyMessage="No sessions found"
          emptyIcon={Monitor}
        />
      )}
    </div>
  );
}
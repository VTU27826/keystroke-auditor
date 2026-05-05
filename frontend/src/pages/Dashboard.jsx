import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Monitor,
  Keyboard,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  Activity,
} from 'lucide-react';
import { dashboardAPI } from '../api/client';
import StatCard from '../components/common/StatCard';
import KeystrokeTimeline from '../components/charts/KeystrokeTimeline';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [activeSessions, setActiveSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, sessionsRes] = await Promise.all([
          dashboardAPI.getStats(),
          dashboardAPI.getActiveSessions(),
        ]);
        setStats(statsRes.data);
        setActiveSessions(sessionsRes.data);
      } catch (err) {
        // Stats endpoint doesn't exist yet - use fallback aggregations
        try {
          const sessionsRes = await dashboardAPI.getActiveSessions();
          setActiveSessions(sessionsRes.data);
          setStats({
            active_sessions: sessionsRes.data.length,
            total_sessions_today: sessionsRes.data.length,
            total_keystrokes_today: 0,
            active_alerts: 0,
          });
        } catch {
          // Offline gracefully
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Monitor}
          label="Active Sessions"
          value={stats?.active_sessions ?? 0}
          color="blue"
          link="/sessions"
        />
        <StatCard
          icon={Keyboard}
          label="Keystrokes Today"
          value={(stats?.total_keystrokes_today ?? 0).toLocaleString()}
          color="indigo"
          link="/logs"
        />
        <StatCard
          icon={Activity}
          label="Sessions Today"
          value={stats?.total_sessions_today ?? 0}
          color="emerald"
          link="/sessions"
        />
        <StatCard
          icon={AlertTriangle}
          label="Active Alerts"
          value={stats?.active_alerts ?? 0}
          color="amber"
          link="/alerts"
        />
      </div>

      {/* Active sessions */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">
            Currently Active Sessions
          </h2>
          <Link
            to="/sessions"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-500 flex items-center gap-1"
          >
            View all <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {activeSessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <Monitor className="h-12 w-12 mb-3" />
            <p className="text-sm">No active sessions</p>
            <p className="text-xs mt-1">
              Deploy the agent on endpoints to start monitoring
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {activeSessions.slice(0, 5).map((session) => (
              <Link
                key={session._id}
                to={`/sessions/${session._id}`}
                className="flex items-center justify-between py-3 hover:bg-gray-50 rounded-lg px-3 -mx-3 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {session.hostname}
                    </p>
                    <p className="text-xs text-gray-500">
                      Agent: {session.agent_id?.slice(0, 12)}…
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span>
                    {session.keystroke_count?.toLocaleString() || 0} strokes
                  </span>
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {new Date(session.started_at).toLocaleTimeString()}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Keystroke Timeline Chart */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Keystroke Activity (Last 24h)
        </h2>
        <KeystrokeTimeline />
      </div>
    </div>
  );
}
import { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { dashboardAPI } from '../../api/client';

export default function KeystrokeTimeline() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await dashboardAPI.getLogs({ limit: 5000 });
        const logs = res.data.logs || [];

        // Bucket by hour
        const buckets = {};
        const now = new Date();
        for (let i = 23; i >= 0; i--) {
          const d = new Date(now);
          d.setHours(d.getHours() - i);
          const key = d.toLocaleTimeString('en-US', { hour: '2-digit', hour12: false });
          buckets[key] = { hour: key, strokes: 0 };
        }

        logs.forEach((log) => {
          const d = new Date(log.captured_at);
          const key = d.toLocaleTimeString('en-US', { hour: '2-digit', hour12: false });
          if (buckets[key]) {
            buckets[key].strokes++;
          }
        });

        setData(Object.values(buckets));
      } catch {
        setData([]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) return <div className="h-64 flex items-center justify-center text-sm text-gray-400">Loading chart...</div>;
  if (data.length === 0) return <div className="h-64 flex items-center justify-center text-sm text-gray-400">No data available</div>;

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis
          dataKey="hour"
          tick={{ fontSize: 12, fill: '#9ca3af' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 12, fill: '#9ca3af' }}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
        />
        <Tooltip
          contentStyle={{
            borderRadius: '8px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
          }}
          formatter={(value) => [value.toLocaleString(), 'Keystrokes']}
        />
        <Bar dataKey="strokes" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  );
}
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

const colorMap = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-600', icon: 'text-blue-600' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600', icon: 'text-indigo-600' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', icon: 'text-emerald-600' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600', icon: 'text-amber-600' },
  red: { bg: 'bg-red-50', text: 'text-red-600', icon: 'text-red-600' },
};

export default function StatCard({ icon: Icon, label, value, color = 'blue', link }) {
  const c = colorMap[color] || colorMap.blue;

  return (
    <div className="card relative">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
        </div>
        <div className={`rounded-lg ${c.bg} p-3`}>
          <Icon className={`h-5 w-5 ${c.icon}`} />
        </div>
      </div>
      {link && (
        <Link
          to={link}
          className="mt-4 flex items-center gap-1 text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors"
        >
          View details <ArrowUpRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
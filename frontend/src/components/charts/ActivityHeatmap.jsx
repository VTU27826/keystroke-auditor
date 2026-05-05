import { useState, useMemo } from 'react';
import { format, subDays, startOfWeek, addDays, isSameDay, parseISO } from 'date-fns';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getIntensity(count) {
  if (!count || count === 0) return 'bg-gray-800';
  if (count < 50) return 'bg-emerald-900/40';
  if (count < 200) return 'bg-emerald-700/50';
  if (count < 500) return 'bg-emerald-600/60';
  if (count < 1000) return 'bg-emerald-500/70';
  return 'bg-emerald-400/80';
}

function getIntensityLabel(count) {
  if (!count || count === 0) return 'No activity';
  if (count < 50) return `${count} keystrokes`;
  if (count < 200) return `${count} keystrokes`;
  if (count < 500) return `${count} keystrokes`;
  if (count < 1000) return `${count} keystrokes`;
  return `${count} keystrokes`;
}

export default function ActivityHeatmap({ data = [], loading = false }) {
  const [tooltip, setTooltip] = useState(null);

  const yearAgo = subDays(new Date(), 365);

  // Build a lookup: "YYYY-MM-DD" -> count
  const countByDate = useMemo(() => {
    const map = {};
    data.forEach((item) => {
      const dateKey = item.date || item._id || item;
      map[dateKey] = item.count || item.value || 1;
    });
    return map;
  }, [data]);

  // Generate grid: weeks x days
  const weeks = useMemo(() => {
    const result = [];
    const start = startOfWeek(yearAgo, { weekStartsOn: 0 });

    for (let w = 0; w < 53; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const date = addDays(start, w * 7 + d);
        const dateKey = format(date, 'yyyy-MM-dd');
        week.push({
          date,
          dateKey,
          count: countByDate[dateKey] || 0,
          isFuture: date > new Date(),
        });
      }
      result.push(week);
    }
    return result;
  }, [countByDate]);

  if (loading) {
    return (
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-5 w-40 bg-gray-700 rounded" />
          <div className="flex gap-1">
            {Array.from({ length: 53 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1">
                {Array.from({ length: 7 }).map((_, j) => (
                  <div key={j} className="w-3.5 h-3.5 bg-gray-700 rounded-sm" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 relative">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-200">Activity Heatmap</h3>
        <div className="flex items-center gap-1.5 text-xs text-gray-400">
          <span>Less</span>
          <div className="w-3 h-3 rounded-sm bg-gray-800" />
          <div className="w-3 h-3 rounded-sm bg-emerald-900/40" />
          <div className="w-3 h-3 rounded-sm bg-emerald-700/50" />
          <div className="w-3 h-3 rounded-sm bg-emerald-600/60" />
          <div className="w-3 h-3 rounded-sm bg-emerald-500/70" />
          <div className="w-3 h-3 rounded-sm bg-emerald-400/80" />
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        {/* Month labels */}
        <div className="flex gap-0.5 ml-8 mb-1">
          {weeks.map((week, wi) => {
            const firstDay = week[0].date;
            const month = firstDay.getMonth();
            // Only show label if this week is the first occurrence of the month
            if (
              wi === 0 ||
              firstDay.getDate() <= 7 ||
              firstDay.getDate() > 21
            ) {
              return null;
            }
            const prevWeek = weeks[wi - 1][0].date;
            if (prevWeek.getMonth() === month) return null;

            return (
              <span
                key={wi}
                className="text-[10px] text-gray-500 w-3.5 text-center"
                style={{ marginLeft: wi > 0 ? `${(wi % 5) * 0.25}rem` : 0 }}
              >
                {MONTHS[month]}
              </span>
            );
          })}
        </div>

        <div className="flex gap-0.5">
          {/* Day labels */}
          <div className="flex flex-col gap-0.5 mr-1">
            {DAYS.map((day, i) => (
              <span key={day} className="text-[10px] text-gray-500 h-3.5 leading-3.5">
                {i % 2 === 0 ? day : ''}
              </span>
            ))}
          </div>

          {/* Heatmap grid */}
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-0.5">
              {week.map((day) => {
                if (day.isFuture) {
                  return (
                    <div
                      key={day.dateKey}
                      className="w-3.5 h-3.5 rounded-sm bg-gray-800/30"
                    />
                  );
                }
                return (
                  <div
                    key={day.dateKey}
                    className={`w-3.5 h-3.5 rounded-sm cursor-pointer ${getIntensity(day.count)} hover:ring-1 hover:ring-emerald-400/50 transition-all`}
                    onMouseEnter={(e) =>
                      setTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        date: format(day.date, 'MMM d, yyyy'),
                        count: day.count,
                        label: getIntensityLabel(day.count),
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 shadow-xl pointer-events-none text-xs"
          style={{
            left: tooltip.x + 12,
            top: tooltip.y - 40,
          }}
        >
          <p className="text-gray-200 font-medium">{tooltip.date}</p>
          <p className="text-gray-400">{tooltip.label}</p>
        </div>
      )}

      <p className="text-[10px] text-gray-600 mt-3 text-center">
        365-day view · Hover for details
      </p>
    </div>
  );
}	
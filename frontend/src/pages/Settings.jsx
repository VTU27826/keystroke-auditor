import { useState } from 'react';
import { Settings as SettingsIcon, Copy, Check, Key, Bell, Shield } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Settings() {
  const [copied, setCopied] = useState(false);
  const [emailPrefs, setEmailPrefs] = useState({
    daily_digest: true,
    weekly_report: true,
    alerts: true,
  });

  const sampleApiKey = 'ka_sk_' + 'x'.repeat(40);

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(sampleApiKey);
      setCopied(true);
      toast.success('API key copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      {/* API Keys */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="rounded-lg bg-indigo-50 p-2.5">
            <Key className="h-5 w-5 text-indigo-600" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">API Keys</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          API keys are used by agents to authenticate with the backend. Keep them secure.
        </p>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900">Default Agent Key</p>
              <code className="text-xs text-gray-500 font-mono truncate block">
                {sampleApiKey.slice(0, 12)}••••••••••••••••
              </code>
            </div>
            <button onClick={copyKey} className="btn-secondary text-sm p-2">
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          <button className="btn-secondary text-sm">
            <Plus className="h-4 w-4" />
            Generate New Key
          </button>
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="rounded-lg bg-amber-50 p-2.5">
            <Bell className="h-5 w-5 text-amber-600" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
        </div>

        <div className="space-y-4">
          {[
            { key: 'daily_digest', label: 'Daily Digest', desc: 'Receive a daily summary of keystroke activity across all sessions' },
            { key: 'weekly_report', label: 'Weekly Report', desc: 'Receive a weekly PDF report with statistics and trends' },
            { key: 'alerts', label: 'Alert Notifications', desc: 'Get notified when alert rules are triggered' },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-gray-900">{label}</p>
                <p className="text-xs text-gray-500">{desc}</p>
              </div>
              <label className="relative inline-flex cursor-pointer items-center">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={emailPrefs[key]}
                  onChange={() => setEmailPrefs({ ...emailPrefs, [key]: !emailPrefs[key] })}
                />
                <div className="h-6 w-11 rounded-full bg-gray-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-all peer-checked:bg-indigo-600 peer-checked:after:translate-x-full"></div>
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* Organization */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="rounded-lg bg-emerald-50 p-2.5">
            <Shield className="h-5 w-5 text-emerald-600" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Organization</h2>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Organization Name</label>
            <p className="text-sm font-medium text-gray-900">Acme Corp</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Slug</label>
            <p className="text-sm font-mono text-gray-900">acme</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Owner Email</label>
            <p className="text-sm text-gray-900">admin@acme.com</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Data Retention</label>
            <select className="input-field mt-1 w-48">
              <option>30 days</option>
              <option>90 days</option>
              <option>180 days</option>
              <option>365 days</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
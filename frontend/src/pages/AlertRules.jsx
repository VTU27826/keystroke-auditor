import { useState, useEffect } from 'react';
import { AlertTriangle, Plus, Trash2, Edit3 } from 'lucide-react';
import { dashboardAPI } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function AlertRules() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    conditions: '',
    severity: 'medium',
    enabled: true,
    notify_email: '',
  });

  const fetchRules = async () => {
    try {
      const res = await dashboardAPI.getAlertRules();
      setRules(res.data.alert_rules || []);
    } catch {
      setRules([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.conditions) {
      toast.error('Name and conditions are required');
      return;
    }
    try {
      if (editing) {
        await dashboardAPI.updateAlertRule(editing, form);
        toast.success('Alert rule updated');
      } else {
        await dashboardAPI.createAlertRule(form);
        toast.success('Alert rule created');
      }
      setShowForm(false);
      setEditing(null);
      setForm({ name: '', description: '', conditions: '', severity: 'medium', enabled: true, notify_email: '' });
      fetchRules();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save rule');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this alert rule?')) return;
    try {
      await dashboardAPI.deleteAlertRule(id);
      toast.success('Alert rule deleted');
      fetchRules();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleEdit = (rule) => {
    setEditing(rule._id);
    setForm({
      name: rule.name,
      description: rule.description || '',
      conditions: rule.conditions,
      severity: rule.severity,
      enabled: rule.enabled,
      notify_email: rule.notify_email || '',
    });
    setShowForm(true);
  };

  const severityColors = {
    low: 'badge bg-blue-50 text-blue-700 ring-1 ring-blue-600/20',
    medium: 'badge bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
    high: 'badge bg-red-50 text-red-700 ring-1 ring-red-600/20',
    critical: 'badge bg-red-100 text-red-800 ring-1 ring-red-600/30',
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Define conditions that trigger notifications when keystroke patterns match
        </p>
        <button className="btn-primary" onClick={() => { setShowForm(true); setEditing(null); setForm({ name: '', description: '', conditions: '', severity: 'medium', enabled: true, notify_email: '' }); }}>
          <Plus className="h-4 w-4" />
          New Alert Rule
        </button>
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowForm(false)}>
          <div className="card w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              {editing ? 'Edit Alert Rule' : 'Create Alert Rule'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rule Name</label>
                <input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Sensitive Keyword Detected" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description (optional)</label>
                <textarea className="input-field" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe what this rule monitors" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Conditions (regex or keyword)</label>
                <input className="input-field font-mono" value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} placeholder="password|secret|token|admin" />
                <p className="text-xs text-gray-400 mt-1">Comma-separated keywords or regex patterns</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                  <select className="input-field" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notify Email</label>
                  <input className="input-field" type="email" value={form.notify_email} onChange={(e) => setForm({ ...form, notify_email: e.target.value })} placeholder="admin@company.com" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="enabled" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                <label htmlFor="enabled" className="text-sm text-gray-700">Rule enabled</label>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn-primary">{editing ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rules List */}
      {rules.length === 0 ? (
        <div className="card flex flex-col items-center justify-center py-16 text-gray-400">
          <AlertTriangle className="h-16 w-16 mb-4" />
          <p className="text-lg font-medium">No alert rules configured</p>
          <p className="text-sm mt-1">Create rules to get notified when sensitive keystroke patterns are detected</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <div key={rule._id} className="card flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-1">
                  <h4 className="font-medium text-gray-900">{rule.name}</h4>
                  <span className={severityColors[rule.severity] || severityColors.medium}>
                    {rule.severity}
                  </span>
                  {rule.enabled ? (
                    <span className="badge-active">Enabled</span>
                  ) : (
                    <span className="badge-inactive">Disabled</span>
                  )}
                </div>
                {rule.description && (
                  <p className="text-sm text-gray-500 mb-1">{rule.description}</p>
                )}
                <code className="text-xs text-gray-500 font-mono bg-gray-50 px-2 py-0.5 rounded">
                  {rule.conditions}
                </code>
                {rule.notify_email && (
                  <p className="text-xs text-gray-400 mt-1">Notify: {rule.notify_email}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button className="btn-secondary p-2" onClick={() => handleEdit(rule)} title="Edit">
                  <Edit3 className="h-4 w-4" />
                </button>
                <button className="btn-danger p-2" onClick={() => handleDelete(rule._id)} title="Delete">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
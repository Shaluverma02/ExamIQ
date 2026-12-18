import React, { useContext, useEffect, useState } from 'react';
import { Building2, Save, Settings } from 'lucide-react';
import API, { getApiErrorMessage } from '../../services/api';
import { AuthContext } from '../../context/AuthContext';
import PageHeader from '../../components/common/PageHeader';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import { CollegePanel, CollegeError } from '../../components/college/CollegeUI';
import { toast } from 'react-toastify';

export default function CollegeSettings() {
  const { activeCollege, fetchMe } = useContext(AuthContext);
  const [college, setCollege] = useState(null), [form, setForm] = useState({}), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const res = await API.get('/colleges/current');
      setCollege(res.data.college);
      setForm({
        ...Object.fromEntries(['domain', 'logoUrl', 'address', 'contactEmail', 'contactPhone'].map(field => [field, res.data.college[field] || ''])),
        allowSelfRegistration: res.data.college.settings?.allowSelfRegistration !== false,
        requireInviteCode: res.data.college.settings?.requireInviteCode === true,
        inviteCode: res.data.college.settings?.inviteCode || '',
      });
    }
    catch (e) { setError(getApiErrorMessage(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [activeCollege?._id]);
  const save = async event => {
    event.preventDefault(); if (saving || !college) return;
    setSaving(true); setError('');
    try {
      const { allowSelfRegistration, requireInviteCode, inviteCode, ...details } = form;
      const response = await API.put('/colleges/' + college._id, {
        ...details,
        settings: { ...college.settings, allowSelfRegistration, requireInviteCode, inviteCode: String(inviteCode || '').trim().toUpperCase() },
      });
      setCollege(response.data.college);
      toast.success('College settings updated.');
      await fetchMe();
    } catch (e) { setError(getApiErrorMessage(e)); }
    finally { setSaving(false); }
  };

  return (
    <div className="workspace-page">
      <PageHeader
        icon={Settings}
        eyebrow="INSTITUTION SETTINGS"
        title="Your college, connected."
        description="Maintain contact details, branding and student self-registration."
      />
      {error && <CollegeError message={error} retry={load} />}
      {loading ? (
        <div className="ca-loading" role="status">Loading institution settings…</div>
      ) : college && (
        <CollegePanel title={college.name} description={`College code: ${college.code}`}>
          <form onSubmit={save}>
            {!college.isActive && (
              <div className="alert alert-warning" role="alert">
                This college is inactive, so it will not appear on the registration form. Ask the Super Admin to activate it.
              </div>
            )}
            <div className="row">
              {[
                ['domain', 'Website domain', 'text'],
                ['logoUrl', 'Logo URL', 'url'],
                ['contactEmail', 'Contact email', 'email'],
                ['contactPhone', 'Contact phone', 'tel'],
              ].map(([field, label, type]) => (
                <div key={field} className="col-12 col-md-6">
                  <Input
                    label={label}
                    type={type}
                    value={form[field] || ''}
                    disabled={saving}
                    onChange={(event) => setForm((previous) => ({ ...previous, [field]: event.target.value }))}
                  />
                </div>
              ))}
            </div>
            <Input
              label="Campus address"
              value={form.address || ''}
              disabled={saving}
              onChange={(event) => setForm((previous) => ({ ...previous, address: event.target.value }))}
            />
            <label className="form-check form-switch mb-3">
              <input
                type="checkbox"
                className="form-check-input"
                checked={Boolean(form.allowSelfRegistration)}
                disabled={saving}
                onChange={(event) => setForm((previous) => ({ ...previous, allowSelfRegistration: event.target.checked }))}
              />
              <span className="form-check-label">Allow student self-registration</span>
            </label>
            <label className="form-check form-switch mb-2">
              <input
                type="checkbox"
                className="form-check-input"
                checked={Boolean(form.requireInviteCode)}
                disabled={saving}
                onChange={(event) => setForm((previous) => ({ ...previous, requireInviteCode: event.target.checked }))}
              />
              <span className="form-check-label">Require an invite code</span>
            </label>
            {form.requireInviteCode && (
              <div className="mb-3">
                <Input
                  label="Invite code"
                  placeholder="e.g. RRIMT2026"
                  value={form.inviteCode || ''}
                  disabled={saving}
                  onChange={(event) => setForm((previous) => ({ ...previous, inviteCode: event.target.value.toUpperCase().replace(/\s/g, '') }))}
                />
              </div>
            )}
            <p className="form-text mb-4">
              When invite codes are enabled, students must enter the code set here before they can register.
            </p>
            <div className="d-flex justify-content-end">
              <Button type="submit" loading={saving}>
                <Save size={16} /> Save institution settings
              </Button>
            </div>
          </form>
        </CollegePanel>
      )}
      <div className="ca-note">
        <Building2 size={20} />
        <p>College identity and activation remain with Super Admin. Your changes apply only to your assigned institution.</p>
      </div>
    </div>
  );
}

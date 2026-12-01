'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import AppShell from '@/components/layout/AppShell';

interface StrategicFrameworkItem {
  id: string;
  financialYear: string;
  outcome: string;
  thematicPriorityArea: string;
  intermediateOutcome: string;
  mainFocusArea: string;
  outputNo?: string;
  pi?: string;
  notes?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export default function StrategicFrameworkPage() {
  const { data: session, status } = useSession();
  const user = session?.user as any;

  const [frameworks, setFrameworks] = useState<StrategicFrameworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState('2027');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState('');
  const [thematicPriorityArea, setThematicPriorityArea] = useState('');
  const [intermediateOutcome, setIntermediateOutcome] = useState('');
  const [mainFocusArea, setMainFocusArea] = useState('');
  const [outputNo, setOutputNo] = useState('');
  const [pi, setPi] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isPlanningOfficer = Boolean(
    user &&
      !user.isSuperAdmin &&
      user.adminLevel !== 0 &&
      user.roleId !== 'role-superadmin' &&
      (user.functionalCategory === 'Planning' ||
        user.username === 'planning.officer' ||
        user.username === 'planning' ||
        user.username === 'doe.planning' ||
        user.roleId === 'role-planning-officer' ||
        user.organizationId === 'org-moe-planning' ||
        user.organizationId === 'org-doe-planning' ||
        user.organizationName?.toLowerCase().includes('plan'))
  );

  const loadFrameworks = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/planning/strategic-framework?year=${encodeURIComponent(selectedYear)}`);
      const json = await res.json();
      if (json.success) {
        setFrameworks(json.frameworks || []);
      }
    } catch (err) {
      console.error('Failed to load strategic frameworks:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    if (status === 'loading') return;
    loadFrameworks();
  }, [status, loadFrameworks]);

  const resetForm = () => {
    setEditingId(null);
    setOutcome('');
    setThematicPriorityArea('');
    setIntermediateOutcome('');
    setMainFocusArea('');
    setOutputNo('');
    setPi('');
    setNotes('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcome.trim()) {
      setErrorMsg('Outcome is required.');
      return;
    }

    try {
      setSaving(true);
      setErrorMsg('');
      const res = await fetch('/api/planning/strategic-framework', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          financialYear: selectedYear,
          outcome: outcome.trim(),
          thematicPriorityArea: thematicPriorityArea.trim(),
          intermediateOutcome: intermediateOutcome.trim(),
          mainFocusArea: mainFocusArea.trim(),
          outputNo: outputNo.trim(),
          pi: pi.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || 'Failed to save strategic framework.');
        return;
      }

      setSuccessMsg(editingId ? 'Strategic Framework updated.' : 'Strategic Framework added.');
      setTimeout(() => setSuccessMsg(''), 3000);
      resetForm();
      await loadFrameworks();
    } catch (err) {
      console.error('Failed to save strategic framework:', err);
      setErrorMsg('Failed to save strategic framework.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: StrategicFrameworkItem) => {
    setEditingId(item.id);
    setOutcome(item.outcome || '');
    setThematicPriorityArea(item.thematicPriorityArea || '');
    setIntermediateOutcome(item.intermediateOutcome || '');
    setMainFocusArea(item.mainFocusArea || '');
    setOutputNo(item.outputNo || '');
    setPi(item.pi || '');
    setNotes(item.notes || '');
    setErrorMsg('');
  };

  const handleDelete = async (item: StrategicFrameworkItem) => {
    if (!window.confirm(`Remove Strategic Framework "${item.outcome}"?`)) return;
    try {
      const res = await fetch(`/api/planning/strategic-framework?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.error || 'Failed to remove strategic framework.');
        return;
      }
      setSuccessMsg('Strategic Framework removed.');
      setTimeout(() => setSuccessMsg(''), 3000);
      await loadFrameworks();
    } catch (err) {
      console.error('Failed to delete strategic framework:', err);
    }
  };

  const filteredFrameworks = useMemo(() => {
    if (!searchQuery.trim()) return frameworks;
    const q = searchQuery.toLowerCase();
    return frameworks.filter(
      (f) =>
        f.outcome.toLowerCase().includes(q) ||
        f.thematicPriorityArea.toLowerCase().includes(q) ||
        f.intermediateOutcome.toLowerCase().includes(q) ||
        f.mainFocusArea.toLowerCase().includes(q) ||
        (f.outputNo || '').toLowerCase().includes(q) ||
        (f.pi || '').toLowerCase().includes(q)
    );
  }, [frameworks, searchQuery]);

  return (
    <AppShell>
      <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto' }}>
        {status !== 'loading' && !isPlanningOfficer ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center', border: '1px solid #fecaca', background: '#fef2f2' }}>
            <h2 style={{ color: '#991b1b', margin: '0 0 0.5rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
              Restricted to Planning Division Officers
            </h2>
            <p style={{ color: '#7f1d1d', margin: 0, fontSize: '0.88rem' }}>
              The Strategic Framework module is accessible only to Planning Division Officer accounts.
            </p>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#7a1c2d', margin: 0 }}>
                  Strategic Framework ({selectedYear})
                </h1>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.84rem', color: '#475569' }}>
                  Planning Division Officer Console — Define Outcomes, Thematic Priority Areas, Intermediate Outcomes & Focus Areas
                </p>
              </div>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="form-input"
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem', fontWeight: 700 }}
              >
                <option value="2026">FY 2026</option>
                <option value="2027">FY 2027</option>
                <option value="2028">FY 2028</option>
              </select>
            </div>

            {successMsg && (
              <div style={{
                marginBottom: '1rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                background: '#dcfce7',
                border: '1px solid #86efac',
                color: '#166534',
                fontWeight: 700,
                fontSize: '0.82rem',
              }}>
                ✓ {successMsg}
              </div>
            )}

            {/* Add / Edit Strategic Framework Form */}
            <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem', border: '1.5px solid #cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#7a1c2d' }}>
                  {editingId ? '✏️ Edit Strategic Framework' : '➕ Add Strategic Framework'}
                </h3>
                {editingId && (
                  <button type="button" onClick={resetForm} className="btn btn-secondary btn-sm">
                    Cancel Edit
                  </button>
                )}
              </div>

              {errorMsg && (
                <div style={{ marginBottom: '0.85rem', padding: '0.55rem 0.85rem', borderRadius: '6px', background: '#fef2f2', color: '#dc2626', fontSize: '0.8rem', fontWeight: 600 }}>
                  ⚠️ {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Outcome *
                    </label>
                    <input
                      type="text"
                      required
                      className="form-input"
                      placeholder="e.g. Equitable & Quality General Education"
                      value={outcome}
                      onChange={(e) => setOutcome(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Thematic Priority Area
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Digital Transformation in Schools"
                      value={thematicPriorityArea}
                      onChange={(e) => setThematicPriorityArea(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Intermediate Outcome
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Improved ICT Infrastructure & Skills"
                      value={intermediateOutcome}
                      onChange={(e) => setIntermediateOutcome(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Main Focus Area
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Smart Classrooms & Teacher Training"
                      value={mainFocusArea}
                      onChange={(e) => setMainFocusArea(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Output
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. 1.1"
                      value={outputNo}
                      onChange={(e) => setOutputNo(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      PI (Performance Indicator)
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. % of schools equipped"
                      value={pi}
                      onChange={(e) => setPi(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ marginBottom: '1rem' }}>
                  <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Notes / Remarks
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Optional strategic alignment notes..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    {saving ? 'Saving...' : editingId ? '✓ Update Strategic Framework' : '✓ Save Strategic Framework'}
                  </button>
                </div>
              </form>
            </div>

            {/* Strategic Frameworks List */}
            <div className="card" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                  Registered Strategic Frameworks ({filteredFrameworks.length})
                </h3>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search strategic frameworks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ fontSize: '0.78rem', padding: '0.35rem 0.65rem', minWidth: '220px' }}
                />
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Output</th>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Outcome</th>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Thematic Priority Area</th>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Intermediate Outcome</th>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Main Focus Area</th>
                      <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>PI</th>
                      <th style={{ textAlign: 'center', padding: '0.6rem 0.75rem', fontSize: '0.75rem' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: '#64748b' }}>
                          Loading strategic frameworks...
                        </td>
                      </tr>
                    ) : filteredFrameworks.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: '#64748b' }}>
                          No strategic frameworks registered for {selectedYear} yet. Use the form above to add one.
                        </td>
                      </tr>
                    ) : (
                      filteredFrameworks.map((item) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.78rem', fontWeight: 700 }}>{item.outputNo || '-'}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>{item.outcome}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.76rem', color: '#334155' }}>{item.thematicPriorityArea || '-'}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.76rem', color: '#334155' }}>{item.intermediateOutcome || '-'}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.76rem', color: '#334155' }}>{item.mainFocusArea || '-'}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.76rem', color: '#475569' }}>{item.pi || '-'}</td>
                          <td style={{ padding: '0.6rem 0.75rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                              <button
                                type="button"
                                onClick={() => handleEdit(item)}
                                style={{
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  padding: '3px 9px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                ✏️ Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                style={{
                                  background: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  padding: '3px 9px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                🗑️ Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/layout/AppShell';
import AipActivityModal from '@/components/planning/AipActivityModal';
import { formatMillion, formatRupees, roundToCentInMn, parseAmountToMn } from '@/lib/financialFormat';

function BudgetEstimateDetailsContent() {
  const { data: session, status } = useSession();
  const user = session?.user as any;
  const searchParams = useSearchParams();

  const year = searchParams.get('year') || '2027';
  const groupBy = (searchParams.get('groupBy') || 'branch') as 'vote' | 'branch';
  const filterKey = searchParams.get('key') || '';
  const paramBranchId = searchParams.get('branchId') || '';

  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<any[]>([]);
  const [aipTemplate, setAipTemplate] = useState<any | null>(null);
  const [editingActivity, setEditingActivity] = useState<any | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');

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

  const loadActivities = useCallback(async () => {
    try {
      setLoading(true);
      const targetBranch = paramBranchId || 'all';
      const res = await fetch(
        `/api/annual-plan?year=${encodeURIComponent(year)}&branchId=${encodeURIComponent(targetBranch)}`
      );
      const json = await res.json();
      if (json.success) {
        setActivities(json.activities || []);
        setAipTemplate(json.aipTemplate || null);
      }
    } catch (err) {
      console.error('Failed to load budget estimate details:', err);
    } finally {
      setLoading(false);
    }
  }, [year, paramBranchId]);

  useEffect(() => {
    if (status === 'loading') return;
    loadActivities();
  }, [status, loadActivities]);

  const displayedActivities = useMemo(() => {
    if (!filterKey && !paramBranchId) return activities;
    return activities.filter((act) => {
      if (groupBy === 'vote') {
        return (act.voteNumber || 'Unassigned Vote') === filterKey;
      }
      if (paramBranchId) {
        return act.branchId === paramBranchId;
      }
      return (act.branchName || act.branchId || 'Branch') === filterKey;
    });
  }, [activities, filterKey, paramBranchId, groupBy]);

  const totalEstimateMn = useMemo(
    () => roundToCentInMn(displayedActivities.reduce((sum, a) => sum + parseAmountToMn(a.estimatedCost), 0)),
    [displayedActivities]
  );

  const handleEdit = (act: any) => {
    setEditingActivity(act);
    setIsEditModalOpen(true);
  };

  const handleDelete = async (act: any) => {
    if (!act?.id) return;
    const label = act.programme || act.activity || 'this activity';
    if (!window.confirm(`Are you sure you want to remove "${label}"?`)) return;

    try {
      setDeletingId(act.id);
      const res = await fetch(`/api/annual-plan/activities?id=${encodeURIComponent(act.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.error || 'Failed to remove activity.');
        return;
      }
      setFeedbackMsg(`Removed "${label}" successfully.`);
      setTimeout(() => setFeedbackMsg(''), 3000);
      await loadActivities();
    } catch (err) {
      console.error('Failed to delete activity:', err);
      alert('Failed to remove activity.');
    } finally {
      setDeletingId(null);
    }
  };

  const titleLabel = filterKey || paramBranchId || 'All Activities';

  return (
    <AppShell>
      <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto' }}>
        {status !== 'loading' && !isPlanningOfficer ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center', border: '1px solid #fecaca', background: '#fef2f2' }}>
            <h2 style={{ color: '#991b1b', margin: '0 0 0.5rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
              Restricted to Planning Division Officers
            </h2>
            <p style={{ color: '#7f1d1d', margin: 0, fontSize: '0.88rem' }}>
              This page is accessible only to Planning Division Officer accounts.
            </p>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <Link
                  href="/budget-estimate"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#00534E',
                    textDecoration: 'none',
                    marginBottom: '0.4rem',
                  }}
                >
                  <span>←</span> Back to Budget Estimate
                </Link>
                <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#7a1c2d', margin: 0 }}>
                  {titleLabel} — Activities ({year})
                </h1>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.84rem', color: '#475569' }}>
                  {displayedActivities.length} Planned Activities • Total Estimate: {formatMillion(totalEstimateMn)} ({formatRupees(totalEstimateMn)})
                </p>
              </div>
            </div>

            {feedbackMsg && (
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
                ✓ {feedbackMsg}
              </div>
            )}

            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Output</th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Programme / Key Activities</th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Sub Activities</th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Vote</th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Source</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Q1 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Q2 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Q3 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Q4 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Total (Mn)</th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Responsibility</th>
                    <th style={{ textAlign: 'center', padding: '0.7rem 0.85rem', fontSize: '0.76rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                        Loading activities...
                      </td>
                    </tr>
                  ) : displayedActivities.length === 0 ? (
                    <tr>
                      <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                        No activities found for {titleLabel} ({year}).
                      </td>
                    </tr>
                  ) : (
                    displayedActivities.map((act, idx) => {
                      const fm = Array.isArray(act.financialMonths) ? act.financialMonths : [];
                      const q1 = roundToCentInMn((Number(fm[0]) || 0) + (Number(fm[1]) || 0) + (Number(fm[2]) || 0));
                      const q2 = roundToCentInMn((Number(fm[3]) || 0) + (Number(fm[4]) || 0) + (Number(fm[5]) || 0));
                      const q3 = roundToCentInMn((Number(fm[6]) || 0) + (Number(fm[7]) || 0) + (Number(fm[8]) || 0));
                      const q4 = roundToCentInMn((Number(fm[9]) || 0) + (Number(fm[10]) || 0) + (Number(fm[11]) || 0));

                      return (
                        <tr key={act.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.78rem', fontWeight: 600 }}>{act.outputNo || '-'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
                            {act.programme || act.activity || '-'}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: '#475569' }}>
                            {act.subActivities || '-'}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.78rem' }}>{act.voteNumber || '-'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: '#475569' }}>{act.sourceOfFinance || '-'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem' }}>{q1.toFixed(2)}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem' }}>{q2.toFixed(2)}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem' }}>{q3.toFixed(2)}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem' }}>{q4.toFixed(2)}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', fontWeight: 800, color: '#7a1c2d' }}>
                            {parseAmountToMn(act.estimatedCost).toFixed(2)}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.76rem' }}>{act.responsibleOfficer || '-'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                              <button
                                type="button"
                                onClick={() => handleEdit(act)}
                                style={{
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  padding: '4px 10px',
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
                                disabled={deletingId === act.id}
                                onClick={() => handleDelete(act)}
                                style={{
                                  background: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: deletingId === act.id ? 'not-allowed' : 'pointer',
                                  opacity: deletingId === act.id ? 0.6 : 1,
                                }}
                              >
                                {deletingId === act.id ? 'Removing...' : '🗑️ Remove'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {editingActivity && (
              <AipActivityModal
                isOpen={isEditModalOpen}
                onClose={() => {
                  setIsEditModalOpen(false);
                  setEditingActivity(null);
                }}
                onSaved={() => {
                  setIsEditModalOpen(false);
                  setEditingActivity(null);
                  setFeedbackMsg('Activity updated successfully.');
                  setTimeout(() => setFeedbackMsg(''), 3000);
                  loadActivities();
                }}
                branchId={editingActivity.branchId || paramBranchId || 'org-moe-ict'}
                branchName={editingActivity.branchName || titleLabel}
                year={year}
                activityCount={displayedActivities.length}
                editingActivity={editingActivity}
                aipTemplate={aipTemplate}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function BudgetEstimateDetailsPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
            Loading budget estimate details...
          </div>
        </AppShell>
      }
    >
      <BudgetEstimateDetailsContent />
    </Suspense>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatMillion, formatRupees, parseAmountToMn, roundToCentInMn } from '@/lib/financialFormat';

interface DirectorBranchProgressPanelProps {
  branchId: string;
  branchName: string;
}

export default function DirectorBranchProgressPanel({
  branchId,
  branchName,
}: DirectorBranchProgressPanelProps) {
  const [selectedYear, setSelectedYear] = useState('2027');
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [processingAction, setProcessingAction] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const loadDirectorBranchData = useCallback(async () => {
    if (!branchId) return;
    try {
      setLoading(true);
      const res = await fetch(
        `/api/annual-plan?year=${encodeURIComponent(selectedYear)}&branchId=${encodeURIComponent(branchId)}`
      );
      const json = await res.json();
      if (json.success) {
        setPlan(json.plan || null);
        setActivities(json.activities || []);
      }
    } catch (err) {
      console.error('Failed to load Director branch progress:', err);
    } finally {
      setLoading(false);
    }
  }, [branchId, selectedYear]);

  useEffect(() => {
    loadDirectorBranchData();
  }, [loadDirectorBranchData]);

  const metrics = useMemo(() => {
    const aipValueMn = roundToCentInMn(
      activities.reduce((sum, a) => sum + parseAmountToMn(a.estimatedCost), 0)
    );
    const actualFinancialMn = roundToCentInMn(
      activities.reduce((sum, a) => sum + parseAmountToMn(a.financialProgress), 0)
    );
    const financialPerfPct =
      aipValueMn > 0 ? Math.round((actualFinancialMn / aipValueMn) * 1000) / 10 : 0;

    let physSum = 0;
    let physCount = 0;
    let completedCount = 0;
    for (const a of activities) {
      const raw = String(a.physicalProgressPct || '').replace('%', '').trim();
      const num = parseFloat(raw);
      if (!isNaN(num)) {
        physSum += num;
        physCount += 1;
        if (num >= 100) completedCount += 1;
      }
    }
    const physicalProgressPct =
      physCount > 0 ? Math.round((physSum / physCount) * 10) / 10 : 0;

    return {
      aipValueMn,
      actualFinancialMn,
      financialPerfPct,
      physicalProgressPct,
      completedCount,
      totalActivities: activities.length,
    };
  }, [activities]);

  const handleDirectorAction = async (action: 'DirectorApprove' | 'DirectorReturn') => {
    const isReturn = action === 'DirectorReturn';
    const msg = isReturn
      ? `Return the ${selectedYear} AIP for ${branchName} back to the Subject Officer for revision?`
      : `Approve the ${selectedYear} AIP for ${branchName} as Branch Director and forward to the Additional Secretary?`;
    if (!window.confirm(msg)) return;

    try {
      setProcessingAction(true);
      const res = await fetch('/api/annual-plan/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          year: selectedYear,
          amendmentNumber: 0,
          action,
          notes: '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || 'Failed to process approval.');
        return;
      }
      setActionMessage(json.message || 'Approval status updated.');
      setTimeout(() => setActionMessage(''), 4000);
      await loadDirectorBranchData();
    } catch (err) {
      console.error('Director approval action error:', err);
      alert('Error processing approval.');
    } finally {
      setProcessingAction(false);
    }
  };

  const planStatus = plan?.status || 'Draft';
  const canDirectorAct = planStatus === 'Pending Director Approval';

  const statusBadgeStyle = (() => {
    if (planStatus === 'Approved') return { bg: '#DCFCE7', color: '#166534', border: '#86EFAC' };
    if (planStatus === 'Pending Director Approval') return { bg: '#FEF3C7', color: '#92400E', border: '#FCD34D' };
    if (planStatus === 'Pending Additional Secretary Approval' || planStatus === 'Submitted')
      return { bg: '#E0F2FE', color: '#0369A1', border: '#7DD3FC' };
    return { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' };
  })();

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: '1.5px solid #E2E8F0',
        borderTop: '4px solid #7A1228',
        borderRadius: '14px',
        padding: '1.1rem 1.25rem',
        marginBottom: '0.75rem',
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)',
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '0.9rem',
          paddingBottom: '0.75rem',
          borderBottom: '1px solid #F1F5F9',
        }}
      >
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#7A1228', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Director Executive Console • Branch Progress &amp; Approval
          </div>
          <h2 style={{ margin: '0.15rem 0 0 0', fontSize: '1.12rem', fontWeight: 800, color: '#0F172A' }}>
            {branchName} ({selectedYear})
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            style={{
              padding: '0.35rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '0.78rem',
              fontWeight: 700,
              background: '#FFFFFF',
              cursor: 'pointer',
            }}
          >
            <option value="2026">FY 2026</option>
            <option value="2027">FY 2027</option>
            <option value="2028">FY 2028</option>
          </select>

          <Link
            href="/annual-plan"
            style={{
              padding: '0.38rem 0.8rem',
              borderRadius: '8px',
              background: '#00534E',
              color: '#FFFFFF',
              fontSize: '0.76rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            📋 Open Full AIP →
          </Link>
        </div>
      </div>

      {actionMessage && (
        <div
          style={{
            marginBottom: '0.85rem',
            padding: '0.55rem 0.9rem',
            borderRadius: '8px',
            background: '#DCFCE7',
            border: '1px solid #86EFAC',
            color: '#166534',
            fontSize: '0.8rem',
            fontWeight: 700,
          }}
        >
          ✓ {actionMessage}
        </div>
      )}

      {/* 4 Key Director KPI Cards: AIP Value | Performance & Actual | Physical Progress | Approval */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        {/* 1. AIP Value */}
        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderLeft: '4px solid #7A1228', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            AIP Value (Allocation)
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#7A1228', marginTop: '0.2rem' }}>
            {formatMillion(metrics.aipValueMn)}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '2px' }}>
            {formatRupees(metrics.aipValueMn)} • {metrics.totalActivities} Activities
          </div>
        </div>

        {/* 2. Performance & Actual Financial */}
        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderLeft: '4px solid #0284C7', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Actual &amp; Financial Performance
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0369A1', marginTop: '0.2rem' }}>
            {formatMillion(metrics.actualFinancialMn)}{' '}
            <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>({metrics.financialPerfPct}%)</span>
          </div>
          <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '2px' }}>
            Actual spent vs AIP allocation
          </div>
        </div>

        {/* 3. Physical Progress */}
        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderLeft: '4px solid #16A34A', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Physical Progress
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#15803D', marginTop: '0.2rem' }}>
            {metrics.physicalProgressPct}%
          </div>
          <div style={{ marginTop: '4px', height: '6px', background: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, Math.max(0, metrics.physicalProgressPct))}%`,
                height: '100%',
                background: '#16A34A',
                borderRadius: '999px',
              }}
            />
          </div>
          <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '3px' }}>
            {metrics.completedCount} / {metrics.totalActivities} Activities 100% completed
          </div>
        </div>

        {/* 4. Approval Status & Actions */}
        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderLeft: '4px solid #D97706', borderRadius: '10px', padding: '0.75rem 0.9rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Approval Status
            </div>
            <span
              style={{
                display: 'inline-block',
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: 700,
                background: statusBadgeStyle.bg,
                color: statusBadgeStyle.color,
                border: `1px solid ${statusBadgeStyle.border}`,
              }}
            >
              {planStatus}
            </span>
          </div>

          {canDirectorAct ? (
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.55rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={processingAction}
                onClick={() => handleDirectorAction('DirectorApprove')}
                style={{
                  flex: 1,
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: 'none',
                  background: '#15803D',
                  color: '#FFFFFF',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: processingAction ? 'not-allowed' : 'pointer',
                }}
              >
                ✓ Approve
              </button>
              <button
                type="button"
                disabled={processingAction}
                onClick={() => handleDirectorAction('DirectorReturn')}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid #FCA5A5',
                  background: '#FEF2F2',
                  color: '#DC2626',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: processingAction ? 'not-allowed' : 'pointer',
                }}
              >
                ↩ Return
              </button>
            </div>
          ) : (
            <div style={{ fontSize: '0.69rem', color: '#64748B', marginTop: '0.45rem' }}>
              {planStatus === 'Pending Additional Secretary Approval'
                ? 'Forwarded to Additional Secretary'
                : planStatus === 'Approved'
                  ? 'Finalized & Approved'
                  : 'Awaiting submission to Director'}
            </div>
          )}
        </div>
      </div>

      {/* Activity-Level Progress Breakdown */}
      <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
          <thead>
            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
              <th style={{ textAlign: 'left', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Output</th>
              <th style={{ textAlign: 'left', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Programme / Activity</th>
              <th style={{ textAlign: 'left', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Vote</th>
              <th style={{ textAlign: 'right', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>AIP Value (Mn)</th>
              <th style={{ textAlign: 'right', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Actual Financial (Mn)</th>
              <th style={{ textAlign: 'center', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Performance %</th>
              <th style={{ textAlign: 'center', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Physical Progress</th>
              <th style={{ textAlign: 'left', padding: '0.5rem 0.65rem', fontWeight: 700, color: '#334155' }}>Responsibility</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '1.25rem', color: '#64748B' }}>
                  Loading branch progress...
                </td>
              </tr>
            ) : activities.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '1.25rem', color: '#64748B' }}>
                  No AIP activities recorded for {branchName} ({selectedYear}).
                </td>
              </tr>
            ) : (
              activities.map((act, idx) => {
                const aipCost = parseAmountToMn(act.estimatedCost);
                const actualFin = parseAmountToMn(act.financialProgress);
                const finPct = aipCost > 0 ? Math.round((actualFin / aipCost) * 1000) / 10 : 0;
                const physLabel = act.physicalProgressPct || '-';

                return (
                  <tr key={act.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.5rem 0.65rem', fontWeight: 700 }}>{act.outputNo || '-'}</td>
                    <td style={{ padding: '0.5rem 0.65rem', fontWeight: 600, color: '#0F172A' }}>
                      {act.programme || act.activity || '-'}
                      {act.subActivities && (
                        <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 400 }}>{act.subActivities}</div>
                      )}
                    </td>
                    <td style={{ padding: '0.5rem 0.65rem' }}>{act.voteNumber || '-'}</td>
                    <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#7A1228' }}>
                      {aipCost.toFixed(2)}
                    </td>
                    <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#0369A1' }}>
                      {actualFin.toFixed(2)}
                    </td>
                    <td style={{ padding: '0.5rem 0.65rem', textAlign: 'center', fontWeight: 700 }}>
                      {finPct}%
                    </td>
                    <td style={{ padding: '0.5rem 0.65rem', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '10px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: physLabel === '100%' ? '#DCFCE7' : '#F1F5F9',
                          color: physLabel === '100%' ? '#166534' : '#334155',
                        }}
                      >
                        {physLabel}
                      </span>
                    </td>
                    <td style={{ padding: '0.5rem 0.65rem', color: '#475569' }}>{act.responsibleOfficer || '-'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

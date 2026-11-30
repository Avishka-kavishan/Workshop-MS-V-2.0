'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import AppShell from '@/components/layout/AppShell';
import { formatMillion, formatRupees, roundToCentInMn, parseAmountToMn } from '@/lib/financialFormat';
import { getVoteDetails } from '@/lib/sriLankanVotes';

export default function BudgetEstimatePage() {
  const { data: session, status } = useSession();
  const user = session?.user as any;

  const [selectedYear, setSelectedYear] = useState('2027');
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupBy, setGroupBy] = useState<'vote' | 'branch'>('branch');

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

  useEffect(() => {
    if (status === 'loading') return;
    let active = true;
    const loadEstimateData = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/annual-plan?year=${encodeURIComponent(selectedYear)}&branchId=all`);
        const json = await res.json();
        if (active && json.success) {
          setActivities(json.activities || []);
        }
      } catch (err) {
        console.error('Failed to load budget estimate data:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadEstimateData();
    return () => {
      active = false;
    };
  }, [selectedYear, status]);

  const filteredActivities = useMemo(() => {
    if (!searchQuery.trim()) return activities;
    const q = searchQuery.toLowerCase();
    return activities.filter(
      (a) =>
        (a.branchName || '').toLowerCase().includes(q) ||
        (a.voteNumber || '').toLowerCase().includes(q) ||
        (a.activity || '').toLowerCase().includes(q) ||
        (a.programme || '').toLowerCase().includes(q)
    );
  }, [activities, searchQuery]);

  const totalEstimateMn = useMemo(
    () => roundToCentInMn(filteredActivities.reduce((sum, a) => sum + parseAmountToMn(a.estimatedCost), 0)),
    [filteredActivities]
  );

  const groupedSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        branchId?: string;
        title: string;
        subtitle: string;
        activityCount: number;
        totalMn: number;
        q1Mn: number;
        q2Mn: number;
        q3Mn: number;
        q4Mn: number;
      }
    >();

    for (const act of filteredActivities) {
      const fm = Array.isArray(act.financialMonths) ? act.financialMonths : [];
      const q1 = roundToCentInMn((Number(fm[0]) || 0) + (Number(fm[1]) || 0) + (Number(fm[2]) || 0));
      const q2 = roundToCentInMn((Number(fm[3]) || 0) + (Number(fm[4]) || 0) + (Number(fm[5]) || 0));
      const q3 = roundToCentInMn((Number(fm[6]) || 0) + (Number(fm[7]) || 0) + (Number(fm[8]) || 0));
      const q4 = roundToCentInMn((Number(fm[9]) || 0) + (Number(fm[10]) || 0) + (Number(fm[11]) || 0));
      const cost = parseAmountToMn(act.estimatedCost);

      const key = groupBy === 'vote' ? (act.voteNumber || 'Unassigned Vote') : (act.branchName || act.branchId || 'Branch');
      const voteInfo = groupBy === 'vote' ? getVoteDetails(key) : null;
      const title = key;
      const subtitle =
        groupBy === 'vote'
          ? voteInfo?.description || 'Treasury Budgetary Vote Head'
          : `${act.sourceOfFinance || 'GOSL / Treasury'}`;

      const existing = map.get(key) || {
        key,
        branchId: groupBy === 'branch' ? act.branchId : undefined,
        title,
        subtitle,
        activityCount: 0,
        totalMn: 0,
        q1Mn: 0,
        q2Mn: 0,
        q3Mn: 0,
        q4Mn: 0,
      };
      existing.activityCount += 1;
      existing.totalMn = roundToCentInMn(existing.totalMn + cost);
      existing.q1Mn = roundToCentInMn(existing.q1Mn + q1);
      existing.q2Mn = roundToCentInMn(existing.q2Mn + q2);
      existing.q3Mn = roundToCentInMn(existing.q3Mn + q3);
      existing.q4Mn = roundToCentInMn(existing.q4Mn + q4);
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.totalMn - a.totalMn);
  }, [filteredActivities, groupBy]);

  const handleExportCsv = () => {
    const headers = [
      groupBy === 'vote' ? 'Vote Number' : 'Branch / Unit',
      'Description',
      'Activities',
      'Q1 Estimate (Rs. Mn)',
      'Q2 Estimate (Rs. Mn)',
      'Q3 Estimate (Rs. Mn)',
      'Q4 Estimate (Rs. Mn)',
      'Total Estimate (Rs. Mn)',
    ];
    const rows = groupedSummary.map((r) => [
      `"${r.title.replace(/"/g, '""')}"`,
      `"${r.subtitle.replace(/"/g, '""')}"`,
      r.activityCount,
      r.q1Mn,
      r.q2Mn,
      r.q3Mn,
      r.q4Mn,
      r.totalMn,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Budget_Estimate_${selectedYear}_by_${groupBy}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto' }}>
        {status !== 'loading' && !isPlanningOfficer ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center', border: '1px solid #fecaca', background: '#fef2f2' }}>
            <h2 style={{ color: '#991b1b', margin: '0 0 0.5rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
              Restricted to Planning Division Officers
            </h2>
            <p style={{ color: '#7f1d1d', margin: 0, fontSize: '0.88rem' }}>
              The Budget Estimate module is accessible only to Planning Division Officer accounts.
            </p>
          </div>
        ) : (
          <>
            <div style={{ marginBottom: '1.25rem' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#7a1c2d', margin: 0 }}>
                Budget Estimate ({selectedYear})
              </h1>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.84rem', color: '#475569' }}>
                Planning Division Officer Console — Consolidated Vote-wise & Branch-wise Budget Estimates
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
              <div className="card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid #7a1c2d' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  Total Budget Estimate
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#7a1c2d', marginTop: '0.2rem' }}>
                  {formatMillion(totalEstimateMn)}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Exact: {formatRupees(totalEstimateMn)}
                </div>
              </div>
              <div className="card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid #00534E' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  {groupBy === 'vote' ? 'Active Vote Heads' : 'Branches Included'}
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#00534E', marginTop: '0.2rem' }}>
                  {groupedSummary.length}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  {filteredActivities.length} planned activities
                </div>
              </div>
            </div>

            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>
                      {groupBy === 'vote' ? 'Vote Number' : 'Branch / Unit'}
                    </th>
                    <th style={{ textAlign: 'left', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Details</th>
                    <th style={{ textAlign: 'center', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Activities</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Q1 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Q2 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Q3 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Q4 (Mn)</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Total Estimate (Mn)</th>
                    <th style={{ textAlign: 'center', padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                        Loading budget estimates...
                      </td>
                    </tr>
                  ) : groupedSummary.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                        No budget estimate entries found for {selectedYear}.
                      </td>
                    </tr>
                  ) : (
                    groupedSummary.map((row) => (
                      <tr key={row.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.65rem 0.9rem', fontWeight: 700, color: '#0f172a', fontSize: '0.82rem' }}>{row.title}</td>
                        <td style={{ padding: '0.65rem 0.9rem', color: '#475569', fontSize: '0.78rem' }}>{row.subtitle}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', fontWeight: 600 }}>{row.activityCount}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>{row.q1Mn.toFixed(2)}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>{row.q2Mn.toFixed(2)}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>{row.q3Mn.toFixed(2)}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>{row.q4Mn.toFixed(2)}</td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right', fontWeight: 800, color: '#7a1c2d' }}>
                          {row.totalMn.toFixed(2)}
                        </td>
                        <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center' }}>
                          <Link
                            href={`/budget-estimate/details?year=${encodeURIComponent(selectedYear)}&groupBy=${encodeURIComponent(groupBy)}&key=${encodeURIComponent(row.key)}${row.branchId ? `&branchId=${encodeURIComponent(row.branchId)}` : ''}`}
                            style={{
                              background: '#00534E',
                              color: '#ffffff',
                              border: 'none',
                              padding: '5px 12px',
                              borderRadius: '6px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                            }}
                          >
                            <span>👁️</span> View
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

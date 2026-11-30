'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/layout/AppShell';
import AipActivityModal from '@/components/planning/AipActivityModal';
import { formatMillion, formatRupees, roundToCentInMn, parseAmountToMn } from '@/lib/financialFormat';
import { getVoteDetails } from '@/lib/sriLankanVotes';

function formatThousands(mnVal: number): string {
  const k = Math.round(mnVal * 1000 * 100) / 100;
  return k.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(k) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function parseVoteSegments(act: any) {
  const voteStr = String(act.voteNumber || '').trim();
  const details = getVoteDetails(voteStr);
  const parts = voteStr.split('-').map((s) => s.trim()).filter(Boolean);
  const isHead126 = parts[0] === '126';
  const offset = isHead126 ? 1 : 0;

  const programme = details?.programmeCode || parts[offset] || '-';
  const project = details?.projectCode || parts[offset + 1] || '-';
  const subProject = parts.length >= offset + 4 && parts[offset + 2]?.length <= 2 ? parts[offset + 2] : '0';
  const objectCode = details?.objectCode || (parts.find((p) => /^\d{4}$/.test(p)) || '-');
  const item = parts.length >= offset + 5 ? parts[offset + 4] : '';
  const financeCode = act.customFields?.financeCode || '';
  const projectTitle =
    details?.projectName ||
    act.programme ||
    act.activity ||
    'Development Programme';
  const objectTitle =
    details?.objectDescription ||
    act.subActivities ||
    act.activity ||
    act.programme ||
    '-';
  const category: 'Capital' | 'Recurrent' =
    details?.category ||
    (String(objectCode).startsWith('2') ? 'Capital' : 'Recurrent');

  return {
    programme,
    project,
    subProject,
    objectCode,
    item,
    financeCode,
    projectTitle,
    objectTitle,
    category,
  };
}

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
  const [showFinalizedReport, setShowFinalizedReport] = useState(false);
  const [isSubmittingBranch, setIsSubmittingBranch] = useState(false);
  const [submittedToBranchMsg, setSubmittedToBranchMsg] = useState('');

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

  const reportSections = useMemo(() => {
    type DetailRow = {
      id: string;
      objectCode: string;
      item: string;
      financeCode: string;
      title: string;
      estimateMn: number;
      responsibility: string;
      remarks: string;
    };
    type ProjectGroup = {
      key: string;
      programme: string;
      project: string;
      subProject: string;
      projectTitle: string;
      totalMn: number;
      rows: DetailRow[];
    };

    const buildCategoryGroups = (cat: 'Capital' | 'Recurrent') => {
      const groupMap = new Map<string, ProjectGroup>();
      for (const act of displayedActivities) {
        const seg = parseVoteSegments(act);
        if (seg.category !== cat) continue;
        const gKey = `${seg.programme}-${seg.project}-${seg.subProject}-${seg.projectTitle}`;
        const existing: ProjectGroup = groupMap.get(gKey) || {
          key: gKey,
          programme: seg.programme,
          project: seg.project,
          subProject: seg.subProject,
          projectTitle: seg.projectTitle,
          totalMn: 0,
          rows: [],
        };
        const costMn = parseAmountToMn(act.estimatedCost);
        existing.totalMn = roundToCentInMn(existing.totalMn + costMn);
        existing.rows.push({
          id: act.id,
          objectCode: seg.objectCode,
          item: seg.item,
          financeCode: seg.financeCode,
          title: seg.objectTitle,
          estimateMn: costMn,
          responsibility: act.responsibleOfficer || '-',
          remarks: act.remarks || '',
        });
        groupMap.set(gKey, existing);
      }
      const groups = Array.from(groupMap.values());
      const categoryTotalMn = roundToCentInMn(groups.reduce((s, g) => s + g.totalMn, 0));
      return { category: cat, groups, categoryTotalMn };
    };

    const capital = buildCategoryGroups('Capital');
    const recurrent = buildCategoryGroups('Recurrent');
    const sections = [capital, recurrent].filter((s) => s.groups.length > 0);
    return sections;
  }, [displayedActivities]);

  const handleSubmitReportToBranch = async () => {
    const targetBranchIds = Array.from(
      new Set(
        displayedActivities
          .map((a) => a.branchId)
          .filter(Boolean)
      )
    );
    const branchToSubmit = paramBranchId || targetBranchIds[0];
    if (!branchToSubmit) {
      alert('No target branch found for submission.');
      return;
    }

    try {
      setIsSubmittingBranch(true);
      const targets = paramBranchId ? [paramBranchId] : targetBranchIds;
      for (const bId of targets) {
        const res = await fetch('/api/annual-plan/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            branchId: bId,
            year,
            amendmentNumber: 0,
            dispatchNotes: `Finalized Budget Estimates - ${year} Report submitted by Planning Division (${formatThousands(totalEstimateMn)} Rs. '000').`,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          alert(json.error || `Failed to submit report to branch ${bId}.`);
          return;
        }
      }
      setSubmittedToBranchMsg(
        `Budget Estimates - ${year} report finalized and submitted to ${titleLabel} (${targets.length} branch${targets.length > 1 ? 'es' : ''}).`
      );
    } catch (err) {
      console.error('Failed to submit budget estimate report:', err);
      alert('Failed to submit report to branch.');
    } finally {
      setIsSubmittingBranch(false);
    }
  };

  const handleExportReportCsv = () => {
    const headers = [
      'Category',
      'Programme',
      'Project',
      'Sub projects',
      'Object Code',
      'Item',
      'Finance Code',
      'Category / Object Title',
      `${year} Estimate Rs. '000'`,
      'Responsibility',
      'Remarks',
    ];
    const rows: string[][] = [];
    for (const sec of reportSections) {
      rows.push([`"${sec.category} Expenditure"`, '', '', '', '', '', '', `"${sec.category} Expenditure"`, formatThousands(sec.categoryTotalMn), '', '']);
      for (const grp of sec.groups) {
        rows.push([sec.category, grp.programme, grp.project, grp.subProject, '', '', '', `"${grp.projectTitle.replace(/"/g, '""')}"`, formatThousands(grp.totalMn), '', '']);
        for (const r of grp.rows) {
          rows.push([
            sec.category,
            '',
            '',
            '',
            r.objectCode,
            r.item,
            r.financeCode,
            `"${r.title.replace(/"/g, '""')}"`,
            formatThousands(r.estimateMn),
            `"${r.responsibility.replace(/"/g, '""')}"`,
            `"${r.remarks.replace(/"/g, '""')}"`,
          ]);
        }
      }
    }
    rows.push(['Total', '', '', '', '', '', '', '"Total Expenditure"', formatThousands(totalEstimateMn), '', '']);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Budget_Estimates_${year}_${titleLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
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
              <div className="no-print" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={displayedActivities.length === 0}
                  onClick={() => setShowFinalizedReport((prev) => !prev)}
                  style={{
                    background: showFinalizedReport ? '#334155' : '#00534E',
                    color: '#ffffff',
                    border: 'none',
                    padding: '0.55rem 1.1rem',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: displayedActivities.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: displayedActivities.length === 0 ? 0.55 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <span>📋</span> {showFinalizedReport ? 'Hide Finalized Report' : 'Finalize & Generate Report'}
                </button>
              </div>
            </div>

            {submittedToBranchMsg && (
              <div className="no-print" style={{
                marginBottom: '1rem',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#ecfdf5',
                border: '1px solid #6ee7b7',
                color: '#065f46',
                fontWeight: 700,
                fontSize: '0.84rem',
              }}>
                ✅ {submittedToBranchMsg}
              </div>
            )}

            {showFinalizedReport && (
              <div
                className="card"
                style={{
                  padding: '1.5rem',
                  marginBottom: '1.5rem',
                  border: '2px solid #0f172a',
                  background: '#ffffff',
                }}
              >
                <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                    Official Budget Estimates Report Preview ({year})
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleExportReportCsv}
                      style={{
                        background: '#f8fafc',
                        color: '#0f172a',
                        border: '1px solid #cbd5e1',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      📥 Export Report CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      style={{
                        background: '#1e293b',
                        color: '#ffffff',
                        border: 'none',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      🖨️ Print / Save PDF
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingBranch}
                      onClick={handleSubmitReportToBranch}
                      style={{
                        background: '#7a1c2d',
                        color: '#ffffff',
                        border: 'none',
                        padding: '6px 14px',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: isSubmittingBranch ? 'not-allowed' : 'pointer',
                        opacity: isSubmittingBranch ? 0.65 : 1,
                      }}
                    >
                      {isSubmittingBranch ? 'Submitting...' : '📤 Submit to Related Branch'}
                    </button>
                  </div>
                </div>

                {/* Official Sri Lankan Treasury Budget Estimates Report Format */}
                <div style={{ fontFamily: 'serif', color: '#000000' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.35rem' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>4.2</div>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{ fontSize: '1rem', fontWeight: 700 }}>Budget Estimates - {year}</div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '2px' }}>
                        126: Ministry of Education, Higher Education and Vocational Education
                      </div>
                    </div>
                    <div style={{ width: '32px' }} />
                  </div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                    Subject: {titleLabel}
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', border: '1px solid #334155' }}>
                      <thead>
                        <tr style={{ background: '#cbd5e1', color: '#000000' }}>
                          {['Programme', 'Project', 'Sub projects', 'Object Code', 'Item', 'Finance Code'].map((col) => (
                            <th
                              key={col}
                              style={{
                                border: '1px solid #475569',
                                padding: '0.4rem 0.25rem',
                                writingMode: 'vertical-rl',
                                transform: 'rotate(180deg)',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                fontWeight: 700,
                                height: '82px',
                                width: '28px',
                              }}
                            >
                              {col}
                            </th>
                          ))}
                          <th style={{ border: '1px solid #475569', padding: '0.45rem 0.6rem', textAlign: 'center', fontWeight: 700 }}>
                            Category / Object Title
                          </th>
                          <th style={{ border: '1px solid #475569', padding: '0.45rem 0.6rem', textAlign: 'center', fontWeight: 700, width: '130px' }}>
                            {year} Estimate Rs. &apos;000&apos;
                          </th>
                          <th style={{ border: '1px solid #475569', padding: '0.45rem 0.6rem', textAlign: 'center', fontWeight: 700, width: '210px' }}>
                            Responsibility
                          </th>
                          <th style={{ border: '1px solid #475569', padding: '0.45rem 0.6rem', textAlign: 'center', fontWeight: 700, width: '165px' }}>
                            Remarks
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportSections.map((sec) => (
                          <React.Fragment key={sec.category}>
                            <tr style={{ background: '#cbd5e1', fontWeight: 700 }}>
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem 0.55rem' }}>{sec.category} Expenditure</td>
                              <td style={{ border: '1px solid #475569', padding: '0.35rem 0.55rem', textAlign: 'right' }}>
                                {formatThousands(sec.categoryTotalMn)}
                              </td>
                              <td style={{ border: '1px solid #475569', padding: '0.35rem', background: '#94a3b8' }} />
                              <td style={{ border: '1px solid #475569', padding: '0.35rem', background: '#94a3b8' }} />
                            </tr>

                            {sec.groups.map((grp) => (
                              <React.Fragment key={grp.key}>
                                <tr style={{ background: '#e2e8f0', fontWeight: 700 }}>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{grp.programme}</td>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{grp.project}</td>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{grp.subProject}</td>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem' }}>{grp.projectTitle}</td>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem', textAlign: 'right' }}>
                                    {formatThousands(grp.totalMn)}
                                  </td>
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                  <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                </tr>

                                {grp.rows.map((r) => (
                                  <tr key={r.id}>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem' }} />
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{r.objectCode}</td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{r.item}</td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem', textAlign: 'center' }}>{r.financeCode}</td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem' }}>{r.title}</td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem', textAlign: 'right' }}>
                                      {formatThousands(r.estimateMn)}
                                    </td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem', fontSize: '0.73rem' }}>
                                      {r.responsibility}
                                    </td>
                                    <td style={{ border: '1px solid #475569', padding: '0.32rem 0.55rem', fontSize: '0.73rem' }}>
                                      {r.remarks}
                                    </td>
                                  </tr>
                                ))}
                              </React.Fragment>
                            ))}
                          </React.Fragment>
                        ))}
                        <tr style={{ background: '#cbd5e1', fontWeight: 700 }}>
                          <td colSpan={7} style={{ border: '1px solid #475569', padding: '0.4rem 0.6rem', textAlign: 'center' }}>
                            Total Expenditure
                          </td>
                          <td style={{ border: '1px solid #475569', padding: '0.4rem 0.55rem', textAlign: 'right' }}>
                            {formatThousands(totalEstimateMn)}
                          </td>
                          <td style={{ border: '1px solid #475569', padding: '0.4rem', background: '#94a3b8' }} />
                          <td style={{ border: '1px solid #475569', padding: '0.4rem', background: '#94a3b8' }} />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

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
                hideTimeFrameAndQuarterly={true}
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

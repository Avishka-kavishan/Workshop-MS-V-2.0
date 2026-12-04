'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import AppShell from '@/components/layout/AppShell';
import DirectorBranchProgressPanel from '@/components/dashboard/DirectorBranchProgressPanel';
import { OFFICIAL_MOE_DIVISIONS_DATA } from '@/lib/hierarchyData';

export default function BranchProgressPage() {
  const { data: session, status } = useSession();
  const user = session?.user as any;

  const isDirector = Boolean(
    user?.isDirector ||
      user?.roleId === 'role-director' ||
      user?.roleName === 'Director'
  );
  const isAdditionalSecretary = Boolean(
    user?.isAdditionalSecretary ||
      user?.roleId === 'role-additional-secretary' ||
      user?.roleName?.includes('Additional Secretary')
  );

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [branchOptions, setBranchOptions] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    if (!user?.organizationId) return;
    const matchedDiv = OFFICIAL_MOE_DIVISIONS_DATA.find(
      (d) => d.id === user.organizationId || d.branches.some((b) => b.id === user.organizationId)
    );
    if (isAdditionalSecretary && matchedDiv) {
      const opts = matchedDiv.branches.map((b) => ({ id: b.id, name: b.name }));
      setBranchOptions(opts);
      setSelectedBranchId((prev) => prev || user.organizationId || opts[0]?.id || '');
    } else {
      setBranchOptions([{ id: user.organizationId, name: user.organizationName || 'Assigned Branch' }]);
      setSelectedBranchId(user.organizationId);
    }
  }, [user?.organizationId, user?.organizationName, isAdditionalSecretary]);

  const activeBranch = branchOptions.find((b) => b.id === selectedBranchId) || {
    id: selectedBranchId || user?.organizationId || '',
    name: user?.organizationName || 'Assigned Branch',
  };

  return (
    <AppShell>
      <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto' }}>
        {status !== 'loading' && !isDirector && !isAdditionalSecretary && !user?.isSuperAdmin ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center', border: '1px solid #fecaca', background: '#fef2f2' }}>
            <h2 style={{ color: '#991b1b', margin: '0 0 0.5rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
              Restricted to Director &amp; Additional Secretary
            </h2>
            <p style={{ color: '#7f1d1d', margin: 0, fontSize: '0.88rem' }}>
              Branch Progress is accessible only to Branch Director and Additional Secretary accounts.
            </p>
          </div>
        ) : (
          <>
            {isAdditionalSecretary && branchOptions.length > 1 && (
              <div className="card" style={{ padding: '0.85rem 1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                  Select Branch / Unit:
                </label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="form-input"
                  style={{ minWidth: '280px', fontSize: '0.82rem', fontWeight: 600 }}
                >
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeBranch.id && (
              <DirectorBranchProgressPanel
                branchId={activeBranch.id}
                branchName={activeBranch.name}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

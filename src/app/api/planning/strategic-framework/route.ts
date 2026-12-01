import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb, updateDb, StrategicFrameworkItem } from '@/lib/db';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

function isPlanningAuthorized(user: any): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || user.adminLevel === 0 || user.roleId === 'role-superadmin') return true;
  return Boolean(
    user.functionalCategory === 'Planning' ||
      user.username === 'planning.officer' ||
      user.username === 'planning' ||
      user.username === 'doe.planning' ||
      user.roleId === 'role-planning-officer' ||
      user.organizationId === 'org-moe-planning' ||
      user.organizationId === 'org-doe-planning' ||
      user.organizationName?.toLowerCase().includes('plan')
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year = searchParams.get('year');
    const data = await getDb();
    let frameworks = data.strategicFrameworks || [];
    if (year && year !== 'all') {
      frameworks = frameworks.filter((f) => f.financialYear === year || f.financialYear === '2026–2033');
    }
    return NextResponse.json({ success: true, frameworks });
  } catch (err) {
    console.error('Failed to fetch strategic frameworks:', err);
    return NextResponse.json({ error: 'Failed to load strategic frameworks' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isPlanningAuthorized(user)) {
      return NextResponse.json({ error: 'Unauthorized: Planning Division Officer access required.' }, { status: 403 });
    }

    const body = await req.json();
    const outcome = String(body.outcome || '').trim();
    const thematicPriorityArea = String(body.thematicPriorityArea || '').trim();
    const intermediateOutcome = String(body.intermediateOutcome || '').trim();
    const mainFocusArea = String(body.mainFocusArea || '').trim();
    const financialYear = String(body.financialYear || '2027').trim();

    if (!outcome) {
      return NextResponse.json({ error: 'Outcome is required.' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const item: StrategicFrameworkItem = {
      id: `sf-${randomUUID().slice(0, 8)}`,
      financialYear,
      outcome,
      thematicPriorityArea,
      intermediateOutcome,
      mainFocusArea,
      outputNo: String(body.outputNo || '').trim(),
      pi: String(body.pi || '').trim(),
      notes: String(body.notes || '').trim(),
      createdBy: user?.name || user?.username || 'Planning Officer',
      createdAt: now,
      updatedAt: now,
    };

    await updateDb((draft) => {
      if (!draft.strategicFrameworks) draft.strategicFrameworks = [];
      draft.strategicFrameworks.unshift(item);
    });

    return NextResponse.json({ success: true, framework: item }, { status: 201 });
  } catch (err) {
    console.error('Failed to create strategic framework:', err);
    return NextResponse.json({ error: 'Failed to create strategic framework' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isPlanningAuthorized(user)) {
      return NextResponse.json({ error: 'Unauthorized: Planning Division Officer access required.' }, { status: 403 });
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Framework ID is required.' }, { status: 400 });
    }

    let updated: StrategicFrameworkItem | null = null;
    await updateDb((draft) => {
      if (!draft.strategicFrameworks) draft.strategicFrameworks = [];
      const idx = draft.strategicFrameworks.findIndex((f) => f.id === id);
      if (idx !== -1) {
        draft.strategicFrameworks[idx] = {
          ...draft.strategicFrameworks[idx],
          financialYear: String(body.financialYear ?? draft.strategicFrameworks[idx].financialYear).trim(),
          outcome: String(body.outcome ?? draft.strategicFrameworks[idx].outcome).trim(),
          thematicPriorityArea: String(body.thematicPriorityArea ?? draft.strategicFrameworks[idx].thematicPriorityArea).trim(),
          intermediateOutcome: String(body.intermediateOutcome ?? draft.strategicFrameworks[idx].intermediateOutcome).trim(),
          mainFocusArea: String(body.mainFocusArea ?? draft.strategicFrameworks[idx].mainFocusArea).trim(),
          outputNo: String(body.outputNo ?? draft.strategicFrameworks[idx].outputNo ?? '').trim(),
          pi: String(body.pi ?? draft.strategicFrameworks[idx].pi ?? '').trim(),
          notes: String(body.notes ?? draft.strategicFrameworks[idx].notes ?? '').trim(),
          updatedAt: new Date().toISOString(),
        };
        updated = draft.strategicFrameworks[idx];
      }
    });

    if (!updated) {
      return NextResponse.json({ error: 'Strategic framework not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, framework: updated });
  } catch (err) {
    console.error('Failed to update strategic framework:', err);
    return NextResponse.json({ error: 'Failed to update strategic framework' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isPlanningAuthorized(user)) {
      return NextResponse.json({ error: 'Unauthorized: Planning Division Officer access required.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Framework ID is required.' }, { status: 400 });
    }

    let deleted = false;
    await updateDb((draft) => {
      if (!draft.strategicFrameworks) return;
      const before = draft.strategicFrameworks.length;
      draft.strategicFrameworks = draft.strategicFrameworks.filter((f) => f.id !== id);
      deleted = draft.strategicFrameworks.length < before;
    });

    if (!deleted) {
      return NextResponse.json({ error: 'Strategic framework not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to delete strategic framework:', err);
    return NextResponse.json({ error: 'Failed to delete strategic framework' }, { status: 500 });
  }
}

import { requireWorkspace, type OrgParams } from '@/lib/workspace';
import { motionIndex } from '@/lib/motion';
import { MotionLibrary } from '@/components/MotionLibrary';

export default async function MotionPage({ params }: OrgParams) {
  const { org } = await params;
  const member = await requireWorkspace(org, '/explore/motion');
  return <MotionLibrary org={org} canCreate={member.role !== 'reviewer'} index={await motionIndex()} />;
}

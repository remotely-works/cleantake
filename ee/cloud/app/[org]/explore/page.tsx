import { requireWorkspace, type OrgParams } from '@/lib/workspace';
import { LaunchLibrary } from '@/components/LaunchLibrary';

export default async function Explore({ params }: OrgParams) {
  const { org } = await params;
  const member = await requireWorkspace(org, '/explore');
  return <LaunchLibrary org={org} canCreate={member.role !== 'reviewer'} />;
}

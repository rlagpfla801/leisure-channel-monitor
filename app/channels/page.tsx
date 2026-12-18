import ChannelsView from '@/components/views/ChannelsView';
import { loadAll } from '@/lib/server-data';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const d = await loadAll();
  return <ChannelsView {...d} />;
}

import HistoryView from '@/components/views/HistoryView';
import { loadAll } from '@/lib/server-data';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const d = await loadAll();
  return <HistoryView {...d} />;
}

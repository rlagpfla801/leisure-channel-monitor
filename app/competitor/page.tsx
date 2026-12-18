import CompetitorView from '@/components/views/CompetitorView';
import { loadAll } from '@/lib/server-data';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const d = await loadAll();
  return <CompetitorView {...d} />;
}

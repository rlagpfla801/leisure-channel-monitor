import SettingsView from '@/components/views/SettingsView';
import { loadAll } from '@/lib/server-data';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const d = await loadAll();
  return <SettingsView {...d} />;
}

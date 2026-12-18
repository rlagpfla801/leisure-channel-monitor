import { Suspense } from 'react';
import OwnView from '@/components/views/OwnView';
import { loadAll } from '@/lib/server-data';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const d = await loadAll();
  return <Suspense><OwnView {...d} /></Suspense>;
}

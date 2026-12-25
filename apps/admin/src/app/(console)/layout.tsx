import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { getServerAdminSession } from '@/lib/auth-cookies';

export const dynamic = 'force-dynamic';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const admin = await getServerAdminSession();
  if (!admin) {
    redirect('/login');
  }
  return <AdminShell admin={admin}>{children}</AdminShell>;
}

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from '@/lib/admin-api';
import type { AdminSessionUser } from '@/lib/types';

interface AdminSessionContextValue {
  admin: AdminSessionUser;
  updateAdmin: (patch: Partial<AdminSessionUser>) => void;
  refreshAdmin: () => Promise<AdminSessionUser | null>;
}

const AdminSessionContext = createContext<AdminSessionContextValue | null>(null);

export function AdminSessionProvider({
  admin: initialAdmin,
  children,
}: {
  admin: AdminSessionUser;
  children: ReactNode;
}) {
  const [admin, setAdmin] = useState<AdminSessionUser>(initialAdmin);

  useEffect(() => {
    setAdmin(initialAdmin);
  }, [initialAdmin]);

  const updateAdmin = useCallback((patch: Partial<AdminSessionUser>) => {
    setAdmin((prev) => ({ ...prev, ...patch }));
  }, []);

  const refreshAdmin = useCallback(async (): Promise<AdminSessionUser | null> => {
    try {
      const res = await apiRequest<{ admin: AdminSessionUser }>('/api/auth/me');
      if (res.admin) {
        setAdmin(res.admin);
        return res.admin;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<AdminSessionContextValue>(
    () => ({ admin, updateAdmin, refreshAdmin }),
    [admin, updateAdmin, refreshAdmin]
  );

  return (
    <AdminSessionContext.Provider value={value}>{children}</AdminSessionContext.Provider>
  );
}

export function useAdminSession(): AdminSessionUser {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) {
    throw new Error('useAdminSession must be used inside AdminSessionProvider');
  }
  return ctx.admin;
}

export function useAdminSessionControl(): AdminSessionContextValue {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) {
    throw new Error('useAdminSessionControl must be used inside AdminSessionProvider');
  }
  return ctx;
}

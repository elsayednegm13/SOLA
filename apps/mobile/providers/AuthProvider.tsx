import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthApi } from '@/services/api/auth.api';
import { ProfileApi, type MeResponse } from '@/services/api/profile.api';
import { setUnauthorizedHandler } from '@/services/api-client';
import { QueryKeys } from '@/services/query-keys';
import { disconnectSolaSocket } from '@/services/socket';
import { TokenStorage } from '@/services/token-storage';

interface AuthContextValue {
  isReady: boolean;
  isAuthenticated: boolean;
  accessToken: string | null;
  me: MeResponse | null;
  isLoadingMe: boolean;
  setSessionTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
  clearLocalSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [isReady, setIsReady] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const clearLocalSession = useCallback(async () => {
    disconnectSolaSocket();
    await TokenStorage.clearTokens();
    setAccessToken(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let mounted = true;
    TokenStorage.getAccessToken()
      .then((token) => {
        if (mounted) {
          setAccessToken(token);
          setIsReady(true);
        }
      })
      .catch(() => {
        if (mounted) setIsReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearLocalSession().then(() => {
        router.replace('/welcome');
      });
    });
    return () => setUnauthorizedHandler(null);
  }, [clearLocalSession]);

  const meQuery = useQuery({
    queryKey: QueryKeys.me,
    queryFn: () => ProfileApi.getMe(),
    enabled: Boolean(accessToken),
    retry: 1,
    staleTime: 30_000,
  });

  const setSessionTokens = useCallback(
    async (nextAccess: string, nextRefresh: string) => {
      await TokenStorage.setTokens(nextAccess, nextRefresh);
      setAccessToken(nextAccess);
      await queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    [queryClient]
  );

  const refreshMe = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: QueryKeys.me });
  }, [queryClient]);

  const signOut = useCallback(async () => {
    disconnectSolaSocket();
    await AuthApi.logout();
    setAccessToken(null);
    queryClient.clear();
    router.replace('/welcome');
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isReady,
      isAuthenticated: Boolean(accessToken),
      accessToken,
      me: meQuery.data ?? null,
      isLoadingMe: Boolean(accessToken) && meQuery.isLoading,
      setSessionTokens,
      refreshMe,
      signOut,
      clearLocalSession,
    }),
    [
      isReady,
      accessToken,
      meQuery.data,
      meQuery.isLoading,
      setSessionTokens,
      refreshMe,
      signOut,
      clearLocalSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

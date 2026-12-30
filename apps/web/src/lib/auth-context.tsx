import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ZameduApiClient } from '@zamedu/api-client';
import type { AuthTokensResponse, AuthUserSummary } from '@zamedu/types';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'zamedu_access_token',
  REFRESH_TOKEN: 'zamedu_refresh_token',
  TENANT_ID: 'zamedu_tenant_id',
  INSTITUTION_ID: 'zamedu_institution_id',
  LAST_INSTITUTION_SLUG: 'zamedu_last_institution_slug',
};

interface AuthContextValue {
  user: AuthUserSummary | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  activeTenantId: string | null;
  activeInstitutionId: string | null;
  api: ZameduApiClient;
  login: (
    email: string,
    password: string,
    mfaCode?: string,
    institutionSlug?: string,
  ) => Promise<AuthTokensResponse>;
  verifyMfa: (
    mfaChallengeToken: string,
    code: string,
    institutionSlug?: string,
  ) => Promise<AuthTokensResponse>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setActiveTenant: (tenantId: string | null, institutionId?: string | null) => void;
  switchContext: (tenantId: string, institutionId?: string | null, campusId?: string | null) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTenantId, setActiveTenantIdState] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.TENANT_ID),
  );
  const [activeInstitutionId, setActiveInstitutionIdState] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.INSTITUTION_ID),
  );

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.TENANT_ID);
    localStorage.removeItem(STORAGE_KEYS.INSTITUTION_ID);
    setActiveTenantIdState(null);
    setActiveInstitutionIdState(null);
    setUser(null);
  }, []);

  const setActiveTenant = useCallback(
    (tenantId: string | null, institutionId: string | null = null) => {
      if (tenantId) {
        localStorage.setItem(STORAGE_KEYS.TENANT_ID, tenantId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.TENANT_ID);
      }
      if (institutionId) {
        localStorage.setItem(STORAGE_KEYS.INSTITUTION_ID, institutionId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.INSTITUTION_ID);
      }
      setActiveTenantIdState(tenantId);
      setActiveInstitutionIdState(institutionId);
    },
    [],
  );

  const api = useMemo(
    () =>
      new ZameduApiClient({
        baseUrl: API_BASE_URL,
        getAccessToken: () => localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN),
        getRefreshToken: () => localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN),
        getTenantId: () => localStorage.getItem(STORAGE_KEYS.TENANT_ID),
        getInstitutionId: () => localStorage.getItem(STORAGE_KEYS.INSTITUTION_ID),
        onTokensRefreshed: ({ accessToken, refreshToken }) => {
          localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
          localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
        },
        onAuthFailure: clearSession,
      }),
    [clearSession],
  );

  const switchContext = useCallback(
    async (tenantId: string, institutionId: string | null = null, campusId: string | null = null) => {
      const verified = await api.switchContext({ tenantId, institutionId, campusId });
      setActiveTenant(verified.tenantId, verified.institutionId);
    },
    [api, setActiveTenant],
  );

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const profile = await api.me();
      setUser(profile);
      if (!profile.isPlatformAdmin && profile.memberships.length > 0) {
        const storedTenant = localStorage.getItem(STORAGE_KEYS.TENANT_ID);
        const validMembership = profile.memberships.find((m) => m.tenantId === storedTenant);
        if (!validMembership) {
          const first = profile.memberships[0];
          setActiveTenant(first.tenantId, first.institutionId);
        }
      }
    } catch {
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [api, clearSession, setActiveTenant]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const root = document.documentElement;
    if (!user || user.isPlatformAdmin) {
      root.style.setProperty('--brand-primary', '#173B65');
      root.style.setProperty('--brand-secondary', '#0D9488');
      return;
    }
    const matched =
      user.memberships.find(
        (m) =>
          m.tenantId === activeTenantId &&
          (m.institutionId === activeInstitutionId || m.institutionId === null),
      ) ??
      user.memberships.find((m) => m.tenantId === activeTenantId) ??
      user.memberships[0];

    root.style.setProperty('--brand-primary', matched?.primaryColor || '#173B65');
    root.style.setProperty('--brand-secondary', matched?.secondaryColor || '#0D9488');
  }, [user, activeTenantId, activeInstitutionId]);

  const applyLoginResponse = useCallback(
    (res: AuthTokensResponse) => {
      if (res.mfaRequired) {
        return;
      }
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, res.accessToken);
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, res.refreshToken);
      if (res.user) {
        setUser(res.user);
        if (res.activeTenantId) {
          setActiveTenant(res.activeTenantId, res.activeInstitutionId ?? null);
          const matched =
            res.user.memberships.find(
              (m) =>
                m.tenantId === res.activeTenantId &&
                (m.institutionId === res.activeInstitutionId || m.institutionId === null),
            ) ?? res.user.memberships.find((m) => m.tenantId === res.activeTenantId);
          const slug = matched?.institutionSlug || matched?.tenantSlug || '';
          if (slug) {
            localStorage.setItem(STORAGE_KEYS.LAST_INSTITUTION_SLUG, slug);
          }
        } else if (res.user.isPlatformAdmin) {
          localStorage.removeItem(STORAGE_KEYS.LAST_INSTITUTION_SLUG);
          setActiveTenant(null, null);
        } else if (res.user.memberships.length > 0) {
          const first = res.user.memberships[0];
          const slug = first.institutionSlug || first.tenantSlug || '';
          if (slug) {
            localStorage.setItem(STORAGE_KEYS.LAST_INSTITUTION_SLUG, slug);
          }
          setActiveTenant(first.tenantId, first.institutionId);
        }
      }
    },
    [setActiveTenant],
  );

  const login = useCallback(
    async (email: string, password: string, mfaCode?: string, institutionSlug?: string) => {
      const res = await api.login({ email, password, mfaCode, institutionSlug });
      applyLoginResponse(res);
      return res;
    },
    [api, applyLoginResponse],
  );

  const verifyMfa = useCallback(
    async (mfaChallengeToken: string, code: string, institutionSlug?: string) => {
      const res = await api.verifyMfa({ mfaChallengeToken, code, institutionSlug });
      applyLoginResponse(res);
      return res;
    },
    [api, applyLoginResponse],
  );

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN) ?? undefined;
    try {
      await api.logout(refreshToken);
    } catch {
      // Clear local session regardless
    } finally {
      clearSession();
    }
  }, [api, clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        activeTenantId,
        activeInstitutionId,
        api,
        login,
        verifyMfa,
        logout,
        refreshProfile,
        setActiveTenant,
        switchContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

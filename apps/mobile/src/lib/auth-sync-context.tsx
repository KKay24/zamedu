import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { ZameduApiClient } from '@zamedu/api-client';
import type {
  AuthTokensResponse,
  AuthUserSummary,
  MobileSyncBootstrapDto,
} from '@zamedu/types';
import { ExpoSqliteOfflineStore, type ConflictRow, type OutboxRow } from '../db/sqlite-store';
import { MobileSyncEngine } from '../db/sync-engine';
import { requestExpoPushToken } from './push-notifications';
import {
  SECURE_KEYS,
  getOrCreateDeviceId,
  secureDelete,
  secureGet,
  secureSet,
} from './secure-storage';

interface AuthSyncContextValue {
  user: AuthUserSummary | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  activeTenantId: string | null;
  activeInstitutionId: string | null;
  deviceId: string | null;
  pushToken: string | null;
  bootstrap: MobileSyncBootstrapDto | null;
  isOffline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  outbox: OutboxRow[];
  conflicts: ConflictRow[];
  apiBaseUrl: string;
  api: ZameduApiClient;
  login: (email: string, password: string, mfaCode?: string) => Promise<AuthTokensResponse>;
  verifyMfa: (mfaChallengeToken: string, code: string) => Promise<AuthTokensResponse>;
  logout: () => Promise<void>;
  switchMembership: (tenantId: string, institutionId: string | null) => Promise<void>;
  syncNow: () => Promise<{ pushedCount: number; conflictCount: number }>;
  queueAttendanceOffline: (payload: {
    sessionId: string;
    studentId: string;
    status: string;
    remarks?: string;
    baseUpdatedAt?: string | null;
  }) => Promise<void>;
  queueMarkNotificationRead: (notificationId: string) => Promise<void>;
  queueRegistrationDraft: (payload: {
    registrationId: string;
    formResponses: Record<string, unknown>;
  }) => Promise<void>;
  resolveConflictKeepServer: (conflictId: string) => Promise<void>;
}

const AuthSyncContext = createContext<AuthSyncContextValue | null>(null);

const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
  'http://localhost:4000/api/v1';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

export function AuthSyncProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [activeInstitutionId, setActiveInstitutionId] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<MobileSyncBootstrapDto | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRow[]>([]);

  // In-memory refs allow synchronous header getters required by ZameduApiClient
  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);
  const tenantIdRef = useRef<string | null>(null);
  const institutionIdRef = useRef<string | null>(null);

  const syncEngine = useMemo(() => new MobileSyncEngine(new ExpoSqliteOfflineStore()), []);

  const clearSession = useCallback(async () => {
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    tenantIdRef.current = null;
    institutionIdRef.current = null;
    await Promise.all([
      secureDelete(SECURE_KEYS.ACCESS_TOKEN),
      secureDelete(SECURE_KEYS.REFRESH_TOKEN),
      secureDelete(SECURE_KEYS.TENANT_ID),
      secureDelete(SECURE_KEYS.INSTITUTION_ID),
      secureDelete(SECURE_KEYS.USER_PROFILE),
    ]);
    setUser(null);
    setActiveTenantId(null);
    setActiveInstitutionId(null);
    setBootstrap(null);
    setOutbox([]);
    setConflicts([]);
  }, []);

  const api = useMemo(
    () =>
      new ZameduApiClient({
        baseUrl: API_BASE_URL,
        getAccessToken: () => accessTokenRef.current,
        getRefreshToken: () => refreshTokenRef.current,
        getTenantId: () => tenantIdRef.current,
        getInstitutionId: () => institutionIdRef.current,
        onTokensRefreshed: ({ accessToken, refreshToken }) => {
          accessTokenRef.current = accessToken;
          refreshTokenRef.current = refreshToken;
          void secureSet(SECURE_KEYS.ACCESS_TOKEN, accessToken);
          void secureSet(SECURE_KEYS.REFRESH_TOKEN, refreshToken);
        },
        onAuthFailure: () => {
          void clearSession();
        },
      }),
    [clearSession],
  );

  const refreshLocalQueues = useCallback(
    async (tenantId: string | null, userId: string | null) => {
      if (!tenantId || !userId) {
        setOutbox([]);
        setConflicts([]);
        return;
      }
      const [pending, cfls] = await Promise.all([
        syncEngine.listOutbox(tenantId, userId),
        syncEngine.listConflicts(tenantId, userId),
      ]);
      setOutbox(pending);
      setConflicts(cfls);
    },
    [syncEngine],
  );

  const runSync = useCallback(
    async (
      targetUser: AuthUserSummary | null,
      targetTenantId: string | null,
      targetDeviceId: string | null,
    ) => {
      if (!targetUser || !targetTenantId || !targetDeviceId) {
        return { pushedCount: 0, conflictCount: 0 };
      }

      setIsSyncing(true);
      let pushedCount = 0;
      let conflictCount = 0;

      try {
        await syncEngine.init();

        // 1. Flush queued offline mutations first (idempotent + conflict-aware)
        const pushRes = await syncEngine.flushOutbox({
          tenantId: targetTenantId,
          userId: targetUser.id,
          deviceId: targetDeviceId,
          appVersion: APP_VERSION,
          transport: api,
        });
        pushedCount = pushRes.pushedCount;
        conflictCount = pushRes.conflictCount;

        // 2. Pull fresh role-scoped snapshot and store in SQLite offline cache
        const fresh = await api.getMobileBootstrap({
          deviceId: targetDeviceId,
          appVersion: APP_VERSION,
        });
        await syncEngine.saveBootstrapSnapshot(targetTenantId, targetUser.id, fresh);
        setBootstrap(fresh);
        setLastSyncedAt(fresh.syncedAt);
        setIsOffline(false);
      } catch {
        // Offline fallback: serve last verified SQLite snapshot
        setIsOffline(true);
        const cached = await syncEngine.loadBootstrapSnapshot(targetTenantId, targetUser.id);
        if (cached) {
          setBootstrap(cached.snapshot);
          setLastSyncedAt(cached.cachedAt);
        }
      } finally {
        await refreshLocalQueues(targetTenantId, targetUser.id);
        setIsSyncing(false);
      }

      return { pushedCount, conflictCount };
    },
    [api, refreshLocalQueues, syncEngine],
  );

  const registerDevicePush = useCallback(
    async (devId: string, institutionId: string | null) => {
      try {
        const reg = await requestExpoPushToken();
        if (!reg) return;
        setPushToken(reg.expoPushToken);
        await api.registerMobilePushToken({
          deviceId: devId,
          platform: reg.platform,
          expoPushToken: reg.expoPushToken,
          institutionId: institutionId ?? undefined,
          appVersion: APP_VERSION,
        });
      } catch {
        // Best-effort push token registration when offline
      }
    },
    [api],
  );

  // Restore session + SQLite snapshot on app launch
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await syncEngine.init();
        const [devId, savedAccess, savedRefresh, savedTenant, savedInst, savedProfileJson] =
          await Promise.all([
            getOrCreateDeviceId(),
            secureGet(SECURE_KEYS.ACCESS_TOKEN),
            secureGet(SECURE_KEYS.REFRESH_TOKEN),
            secureGet(SECURE_KEYS.TENANT_ID),
            secureGet(SECURE_KEYS.INSTITUTION_ID),
            secureGet(SECURE_KEYS.USER_PROFILE),
          ]);

        if (!mounted) return;
        setDeviceId(devId);

        if (!savedAccess) {
          setIsLoading(false);
          return;
        }

        accessTokenRef.current = savedAccess;
        refreshTokenRef.current = savedRefresh;
        tenantIdRef.current = savedTenant;
        institutionIdRef.current = savedInst;
        setActiveTenantId(savedTenant);
        setActiveInstitutionId(savedInst);

        let restoredUser: AuthUserSummary | null = null;
        try {
          restoredUser = await api.me();
          await secureSet(SECURE_KEYS.USER_PROFILE, JSON.stringify(restoredUser));
        } catch {
          // Offline launch: restore cached profile safely
          if (savedProfileJson) {
            restoredUser = JSON.parse(savedProfileJson) as AuthUserSummary;
            setIsOffline(true);
          }
        }

        if (!mounted) return;
        if (!restoredUser) {
          await clearSession();
          setIsLoading(false);
          return;
        }

        setUser(restoredUser);
        let effTenant = savedTenant;
        let effInst = savedInst;
        if (!effTenant && restoredUser.memberships.length > 0) {
          effTenant = restoredUser.memberships[0].tenantId;
          effInst = restoredUser.memberships[0].institutionId;
          tenantIdRef.current = effTenant;
          institutionIdRef.current = effInst;
          setActiveTenantId(effTenant);
          setActiveInstitutionId(effInst);
        }

        if (effTenant) {
          const cached = await syncEngine.loadBootstrapSnapshot(effTenant, restoredUser.id);
          if (cached && mounted) {
            setBootstrap(cached.snapshot);
            setLastSyncedAt(cached.cachedAt);
          }
          await runSync(restoredUser, effTenant, devId);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [api, clearSession, runSync, syncEngine]);

  const applyLogin = useCallback(
    async (res: AuthTokensResponse) => {
      if (res.mfaRequired || !res.user) return;
      accessTokenRef.current = res.accessToken;
      refreshTokenRef.current = res.refreshToken;

      const firstMembership = res.user.memberships[0] ?? null;
      const nextTenant = firstMembership?.tenantId ?? null;
      const nextInst = firstMembership?.institutionId ?? null;
      tenantIdRef.current = nextTenant;
      institutionIdRef.current = nextInst;

      await Promise.all([
        secureSet(SECURE_KEYS.ACCESS_TOKEN, res.accessToken),
        secureSet(SECURE_KEYS.REFRESH_TOKEN, res.refreshToken),
        secureSet(SECURE_KEYS.USER_PROFILE, JSON.stringify(res.user)),
        nextTenant ? secureSet(SECURE_KEYS.TENANT_ID, nextTenant) : secureDelete(SECURE_KEYS.TENANT_ID),
        nextInst
          ? secureSet(SECURE_KEYS.INSTITUTION_ID, nextInst)
          : secureDelete(SECURE_KEYS.INSTITUTION_ID),
      ]);

      setUser(res.user);
      setActiveTenantId(nextTenant);
      setActiveInstitutionId(nextInst);

      const devId = deviceId ?? (await getOrCreateDeviceId());
      setDeviceId(devId);
      if (nextTenant) {
        await registerDevicePush(devId, nextInst);
        await runSync(res.user, nextTenant, devId);
      }
    },
    [deviceId, registerDevicePush, runSync],
  );

  const login = useCallback(
    async (email: string, password: string, mfaCode?: string) => {
      const res = await api.login({ email, password, mfaCode });
      await applyLogin(res);
      return res;
    },
    [api, applyLogin],
  );

  const verifyMfa = useCallback(
    async (mfaChallengeToken: string, code: string) => {
      const res = await api.verifyMfa({ mfaChallengeToken, code });
      await applyLogin(res);
      return res;
    },
    [api, applyLogin],
  );

  const logout = useCallback(async () => {
    try {
      if (deviceId && activeTenantId) {
        await api.unregisterMobilePushToken(deviceId);
      }
      await api.logout(refreshTokenRef.current ?? undefined);
    } catch {
      // Proceed with local cleanup even if offline
    } finally {
      await clearSession();
    }
  }, [activeTenantId, api, clearSession, deviceId]);

  const switchMembership = useCallback(
    async (tenantId: string, institutionId: string | null) => {
      tenantIdRef.current = tenantId;
      institutionIdRef.current = institutionId;
      setActiveTenantId(tenantId);
      setActiveInstitutionId(institutionId);
      await secureSet(SECURE_KEYS.TENANT_ID, tenantId);
      if (institutionId) {
        await secureSet(SECURE_KEYS.INSTITUTION_ID, institutionId);
      } else {
        await secureDelete(SECURE_KEYS.INSTITUTION_ID);
      }
      if (user && deviceId) {
        await registerDevicePush(deviceId, institutionId);
        await runSync(user, tenantId, deviceId);
      }
    },
    [deviceId, registerDevicePush, runSync, user],
  );

  const syncNow = useCallback(
    () => runSync(user, activeTenantId, deviceId),
    [activeTenantId, deviceId, runSync, user],
  );

  const queueAttendanceOffline = useCallback(
    async (payload: {
      sessionId: string;
      studentId: string;
      status: string;
      remarks?: string;
      baseUpdatedAt?: string | null;
    }) => {
      if (!user || !activeTenantId) return;
      await syncEngine.enqueueOfflineMutation({
        tenantId: activeTenantId,
        userId: user.id,
        entityType: 'AttendanceRecord',
        operationType: 'ATTENDANCE_RECORD_UPSERT',
        payload: {
          sessionId: payload.sessionId,
          studentId: payload.studentId,
          status: payload.status,
          remarks: payload.remarks ?? '',
        },
        baseUpdatedAt: payload.baseUpdatedAt ?? null,
      });
      await refreshLocalQueues(activeTenantId, user.id);
    },
    [activeTenantId, refreshLocalQueues, syncEngine, user],
  );

  const queueMarkNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!user || !activeTenantId) return;
      await syncEngine.enqueueOfflineMutation({
        tenantId: activeTenantId,
        userId: user.id,
        entityType: 'Notification',
        operationType: 'NOTIFICATION_MARK_READ',
        payload: { notificationId },
      });
      await refreshLocalQueues(activeTenantId, user.id);
    },
    [activeTenantId, refreshLocalQueues, syncEngine, user],
  );

  const queueRegistrationDraft = useCallback(
    async (payload: { registrationId: string; formResponses: Record<string, unknown> }) => {
      if (!user || !activeTenantId) return;
      await syncEngine.enqueueOfflineMutation({
        tenantId: activeTenantId,
        userId: user.id,
        entityType: 'StudentRegistration',
        operationType: 'REGISTRATION_DRAFT_UPSERT',
        payload,
      });
      await refreshLocalQueues(activeTenantId, user.id);
    },
    [activeTenantId, refreshLocalQueues, syncEngine, user],
  );

  const resolveConflictKeepServer = useCallback(
    async (conflictId: string) => {
      await syncEngine.resolveConflictKeepServer(conflictId);
      await refreshLocalQueues(activeTenantId, user?.id ?? null);
    },
    [activeTenantId, refreshLocalQueues, syncEngine, user?.id],
  );

  return (
    <AuthSyncContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        activeTenantId,
        activeInstitutionId,
        deviceId,
        pushToken,
        bootstrap,
        isOffline,
        isSyncing,
        lastSyncedAt,
        outbox,
        conflicts,
        apiBaseUrl: API_BASE_URL,
        api,
        login,
        verifyMfa,
        logout,
        switchMembership,
        syncNow,
        queueAttendanceOffline,
        queueMarkNotificationRead,
        queueRegistrationDraft,
        resolveConflictKeepServer,
      }}
    >
      {children}
    </AuthSyncContext.Provider>
  );
}

export function useAuthSync() {
  const ctx = useContext(AuthSyncContext);
  if (!ctx) throw new Error('useAuthSync must be used inside AuthSyncProvider');
  return ctx;
}

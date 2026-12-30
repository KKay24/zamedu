import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, ShieldCheck } from 'lucide-react';
import { PERMISSIONS, RoleScope, type RoleDto } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import { buildUserAccessProfile } from '@/lib/navigation-access';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';
import { cn } from '@/lib/cn';

export function AccessControlPage() {
  const { api, user, activeTenantId, activeInstitutionId } = useAuth();
  const queryClient = useQueryClient();
  const access = buildUserAccessProfile(user, activeTenantId, activeInstitutionId);
  const canManageRoles = access.hasAnyPermission(PERMISSIONS.ROLE_MANAGE);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [draftPermissions, setDraftPermissions] = useState<Set<string> | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState(false);

  // Create custom role state
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleScope, setRoleScope] = useState<RoleScope>(RoleScope.INSTITUTION);
  const [createError, setCreateError] = useState<string | null>(null);

  const rolesQuery = useQuery({
    queryKey: ['rbac-roles'],
    queryFn: () => api.listRoles(),
  });

  const permissionsQuery = useQuery({
    queryKey: ['rbac-permissions'],
    queryFn: () => api.listPermissions(),
  });

  const selectedRole: RoleDto | null = useMemo(() => {
    const roles = rolesQuery.data ?? [];
    if (roles.length === 0) return null;
    return roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  }, [rolesQuery.data, selectedRoleId]);

  const activePermissionSet = useMemo(() => {
    if (draftPermissions) return draftPermissions;
    return new Set((selectedRole?.permissions ?? []).map((p) => p.code));
  }, [draftPermissions, selectedRole]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, typeof permissionsQuery.data>();
    const platformOnly = new Set<string>([
      PERMISSIONS.INSTITUTION_CREATE,
      PERMISSIONS.INSTITUTION_ONBOARD,
      PERMISSIONS.CAMPUS_CREATE,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.SUBSCRIPTIONS_MANAGE,
      PERMISSIONS.INTEGRATIONS_MANAGE,
    ]);
    for (const perm of permissionsQuery.data ?? []) {
      if (
        !user?.isPlatformAdmin &&
        (perm.code.startsWith('platform.') ||
          perm.module === 'saas' ||
          perm.module === 'integrations' ||
          platformOnly.has(perm.code))
      ) {
        continue;
      }
      const existing = groups.get(perm.module) ?? [];
      existing.push(perm);
      groups.set(perm.module, existing);
    }
    return Array.from(groups.entries());
  }, [permissionsQuery.data, user?.isPlatformAdmin]);

  const savePermissionsMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error('No role selected');
      return api.updateRolePermissions(selectedRole.id, Array.from(activePermissionSet));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac-roles'] });
      setDraftPermissions(null);
      setSaveNotice({ type: 'success', msg: 'Role permissions updated and logged to audit trail.' });
    },
    onError: (err) => {
      setSaveNotice({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to update role permissions',
      });
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: () =>
      api.createRole({
        code: roleCode.trim().toUpperCase(),
        name: roleName.trim(),
        description: roleDescription.trim() || undefined,
        scope: roleScope,
        permissionCodes: [],
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['rbac-roles'] });
      setSelectedRoleId(created.id);
      setDraftPermissions(null);
      setCreateOpen(false);
      setRoleCode('');
      setRoleName('');
      setRoleDescription('');
      setCreateError(null);
      setSaveNotice({
        type: 'success',
        msg: `Custom role "${created.name}" created. Select permissions below and click Save Matrix.`,
      });
    },
    onError: (err) => {
      setCreateError(err instanceof Error ? err.message : 'Unable to create role');
    },
  });

  function togglePermission(code: string) {
    const next = new Set(activePermissionSet);
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    setDraftPermissions(next);
    setSaveNotice(null);
  }

  function selectRole(role: RoleDto) {
    setSelectedRoleId(role.id);
    setDraftPermissions(null);
    setSaveNotice(null);
  }

  function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    createRoleMutation.mutate();
  }

  if (rolesQuery.isLoading || permissionsQuery.isLoading) {
    return <LoadingState label="Loading roles and permission matrix..." />;
  }

  if (rolesQuery.isError || permissionsQuery.isError) {
    return (
      <Alert variant="error">
        Unable to load roles and permissions. Please ensure you have permission to view Access
        Control and refresh the page.
      </Alert>
    );
  }

  const canEditSelected =
    canManageRoles &&
    selectedRole &&
    (!selectedRole.isSystem || Boolean(user?.isPlatformAdmin));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Roles & Permissions Management
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Database-backed RBAC — every API endpoint enforces granular permission codes rather than
            hardcoded role names.
          </p>
        </div>
        {canManageRoles && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Custom Role
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Role List */}
        <Card className="lg:col-span-4">
          <CardHeader
            title={`Roles (${rolesQuery.data?.length ?? 0})`}
            description="Select a role to inspect or configure permissions"
          />
          <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto">
            {(rolesQuery.data ?? []).map((role) => {
              const isSelected = selectedRole?.id === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => selectRole(role)}
                  className={cn(
                    'flex w-full items-start justify-between px-5 py-3.5 text-left transition-colors',
                    isSelected ? 'bg-[#173B65]/5' : 'hover:bg-slate-50',
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <p
                      className={cn(
                        'text-sm font-semibold',
                        isSelected ? 'text-[#173B65]' : 'text-[#172033]',
                      )}
                    >
                      {role.name}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">{role.code}</p>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      {role.permissions.length} permission(s)
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={role.scope === 'PLATFORM' ? 'navy' : 'info'}>
                      {role.scope}
                    </Badge>
                    {role.isSystem && <Badge variant="default">System</Badge>}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Permission Matrix */}
        <Card className="lg:col-span-8">
          <CardHeader
            title={selectedRole ? `${selectedRole.name} — Permissions` : 'Permissions'}
            description={
              selectedRole?.description ??
              'Toggle granular permissions granted to memberships holding this role.'
            }
            action={
              canEditSelected && (
                <Button
                  size="sm"
                  variant="teal"
                  disabled={!draftPermissions}
                  isLoading={savePermissionsMutation.isPending}
                  onClick={() => savePermissionsMutation.mutate()}
                >
                  <Save className="h-4 w-4" />
                  Save Matrix
                </Button>
              )
            }
          />
          <div className="space-y-5 p-6">
            {saveNotice && (
              <Alert variant={saveNotice.type === 'success' ? 'success' : 'error'}>
                {saveNotice.msg}
              </Alert>
            )}

            {!canEditSelected && selectedRole?.isSystem && (
              <Alert variant="info">
                System templates are read-only for tenant users. Create a custom role to tailor
                permissions for your organisation.
              </Alert>
            )}

            {groupedPermissions.map(([moduleName, perms]) => (
              <div key={moduleName} className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#173B65]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                  {moduleName}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(perms ?? []).map((perm) => {
                    const checked = activePermissionSet.has(perm.code);
                    return (
                      <label
                        key={perm.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                          checked
                            ? 'border-[#173B65]/40 bg-[#173B65]/5'
                            : 'border-slate-200 bg-white hover:bg-slate-50',
                          !canEditSelected && 'cursor-not-allowed opacity-75',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canEditSelected}
                          onChange={() => togglePermission(perm.code)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#173B65]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#172033]">{perm.name}</p>
                          <p className="font-mono text-[10px] text-[#64748B]">{perm.code}</p>
                          {perm.description && (
                            <p className="mt-0.5 text-[11px] text-[#64748B]">{perm.description}</p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Create Custom Role Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Role"
        description="Define a configurable role and assign permissions in the matrix."
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          {createError && <Alert variant="error">{createError}</Alert>}
          <Input
            label="Role Name *"
            placeholder="e.g. Academic Quality Auditor"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            required
          />
          <Input
            label="Role Code (UPPERCASE_SNAKE_CASE) *"
            placeholder="e.g. ACADEMIC_AUDITOR"
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
            required
          />
          <Select
            label="Scope"
            value={roleScope}
            onChange={(e) => setRoleScope(e.target.value as RoleScope)}
          >
            <option value={RoleScope.INSTITUTION}>Institution Scope</option>
            <option value={RoleScope.TENANT}>Tenant Scope</option>
            {user?.isPlatformAdmin && <option value={RoleScope.PLATFORM}>Platform Scope</option>}
          </Select>
          <Input
            label="Description"
            placeholder="Brief description of responsibilities"
            value={roleDescription}
            onChange={(e) => setRoleDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createRoleMutation.isPending}>
              Create Role
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

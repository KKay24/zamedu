import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, Search } from 'lucide-react';
import { formatDateTime } from '@zamedu/utils';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
} from '@/components/ui/primitives';

export function AuditLogsPage() {
  const { api } = useAuth();
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);

  const logsQuery = useQuery({
    queryKey: ['audit-logs', actionFilter, page],
    queryFn: () =>
      api.listAuditLogs({
        action: actionFilter || undefined,
        page,
        limit: 20,
      }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#172033]">Security Audit Logs</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Tamper-evident record of authentication events, blocked cross-tenant attempts, tenant
          provisioning, and RBAC changes.
        </p>
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Filter by action (e.g. AUTH, TENANT, SECURITY, ROLE)..."
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>
      </Card>

      {logsQuery.isLoading ? (
        <LoadingState label="Loading audit trail..." />
      ) : logsQuery.isError ? (
        <Alert variant="error">
          {logsQuery.error instanceof Error ? logsQuery.error.message : 'Unable to load audit logs'}
        </Alert>
      ) : logsQuery.data && logsQuery.data.data.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No matching audit events"
          description="Try clearing the action filter to view all security and governance events."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Action</th>
                  <th className="px-6 py-3 font-medium">Actor</th>
                  <th className="px-6 py-3 font-medium">Resource</th>
                  <th className="px-6 py-3 font-medium">IP Address</th>
                  <th className="px-6 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logsQuery.data?.data.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <Badge
                        variant={
                          log.action.includes('BLOCKED') ||
                          log.action.includes('FAILED') ||
                          log.action.includes('REUSE') ||
                          log.action.includes('LOCKED')
                            ? 'danger'
                            : 'navy'
                        }
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-[#172033]">
                      {log.actorEmail ?? 'System'}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-[#64748B]">
                      {log.resourceType}
                      {log.resourceId ? (
                        <span className="ml-1 font-mono text-[10px] text-slate-400">
                          ({log.resourceId.slice(0, 8)}...)
                        </span>
                      ) : null}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-[#64748B]">
                      {log.ipAddress ?? '—'}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-[#64748B]">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {logsQuery.data && logsQuery.data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-xs text-[#64748B]">
              <span>
                Page {logsQuery.data.meta.page} of {logsQuery.data.meta.totalPages} (
                {logsQuery.data.meta.total} events)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= logsQuery.data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

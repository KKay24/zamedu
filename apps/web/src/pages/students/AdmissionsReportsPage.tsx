import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/lib/auth-context';
import { Button, Card, LoadingState, Select } from '@/components/ui/primitives';

export function AdmissionsReportsPage() {
  const { api } = useAuth();
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');

  const institutionsQuery = useQuery({
    queryKey: ['institutions-picker'],
    queryFn: () => api.listInstitutions({ limit: 100 }),
  });
  const institutions = institutionsQuery.data?.data ?? [];
  useEffect(() => {
    if (!selectedInstitutionId && institutions.length > 0) {
      setSelectedInstitutionId(institutions[0].id);
    }
  }, [institutions, selectedInstitutionId]);

  const reportQuery = useQuery({
    queryKey: ['admissions-reg-report', selectedInstitutionId],
    queryFn: () => api.getAdmissionsRegistrationReport(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });

  async function handleExportCsv() {
    const blob = await api.downloadAdmissionsReportCsv(selectedInstitutionId || undefined);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zamedu-admissions-registration-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const report = reportQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Admissions & Registration Reports
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Live pipeline, registration clearance, enrolment distribution, course uptake, and
            movement analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-60">
            <Select
              aria-label="Institution"
              value={selectedInstitutionId}
              onChange={(e) => setSelectedInstitutionId(e.target.value)}
            >
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {reportQuery.isLoading || !report ? (
        <LoadingState label="Generating admissions & registration metrics..." />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Applications Received', value: report.totals.applicationsReceived },
              { label: 'Approved / Offers', value: report.totals.applicationsApproved },
              { label: 'New Registrations', value: report.totals.newRegistrations },
              { label: 'Returning Reg.', value: report.totals.returningRegistrations },
              { label: 'Active Enrolments', value: report.totals.activeEnrolments },
              { label: 'Pending Applications', value: report.totals.applicationsPending },
              { label: 'Rejected', value: report.totals.applicationsRejected },
              { label: 'Incomplete Docs', value: report.totals.incompleteDocuments },
              { label: 'Outstanding Fees', value: report.totals.outstandingRegistrationFees },
              { label: 'Transfers / Withdrawals', value: report.totals.transfersAndWithdrawals },
            ].map((kpi) => (
              <Card key={kpi.label} className="p-4">
                <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold text-[#172033]">{kpi.value}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="mb-4 text-sm font-semibold text-[#172033]">Applications by Status</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.applicationsByStatus}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#173B65" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="p-6">
              <h3 className="mb-4 text-sm font-semibold text-[#172033]">
                Enrolments by Grade / Year Level
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.enrolmentsByGradeLevel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="gradeLevel" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

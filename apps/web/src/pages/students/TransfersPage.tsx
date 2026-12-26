import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { TransferType } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  Select,
} from '@/components/ui/primitives';

export function TransfersPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [form, setForm] = useState({
    studentId: '',
    transferType: TransferType.CAMPUS_CHANGE,
    toCampusId: '',
    toGradeLevelId: '',
    toProgramId: '',
    externalInstitutionName: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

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
  const activeInst = institutions.find((i) => i.id === selectedInstitutionId) ?? null;

  const transfersQuery = useQuery({
    queryKey: ['transfers', selectedInstitutionId],
    queryFn: () => api.listTransfers({ institutionId: selectedInstitutionId || undefined }),
    enabled: Boolean(selectedInstitutionId),
  });
  const studentsQuery = useQuery({
    queryKey: ['students-picker', selectedInstitutionId],
    queryFn: () => api.listStudents({ institutionId: selectedInstitutionId, limit: 100 }),
    enabled: Boolean(selectedInstitutionId) && open,
  });
  const levelsQuery = useQuery({
    queryKey: ['education-levels', selectedInstitutionId],
    queryFn: () => api.listEducationLevels(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });
  const programsQuery = useQuery({
    queryKey: ['programs', selectedInstitutionId],
    queryFn: () => api.listPrograms(selectedInstitutionId || undefined),
    enabled: Boolean(selectedInstitutionId),
  });
  const allGrades = (levelsQuery.data ?? []).flatMap((l) => l.gradeLevels ?? []);

  const createMut = useMutation({
    mutationFn: () =>
      api.createStudentTransfer(form.studentId, {
        transferType: form.transferType,
        toCampusId: form.toCampusId || undefined,
        toGradeLevelId: form.toGradeLevelId || undefined,
        toProgramId: form.toProgramId || undefined,
        externalInstitutionName: form.externalInstitutionName || undefined,
        effectiveDate: form.effectiveDate,
        reason: form.reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      setOpen(false);
      setBanner({ type: 'success', msg: 'Transfer request submitted for approval.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const decideMut = useMutation({
    mutationFn: (p: { studentId: string; transferId: string; approve: boolean }) =>
      api.approveStudentTransfer(p.studentId, p.transferId, { approve: p.approve }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      setBanner({ type: 'success', msg: 'Transfer decision recorded. Student number preserved.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const rows = transfersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Student Transfers & Movement
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Audit-logged campus, class, grade, programme, external transfers, withdrawals, and
            readmissions while preserving permanent student numbers and history.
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
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            New Transfer
          </Button>
        </div>
      </div>

      {banner && <Alert variant={banner.type}>{banner.msg}</Alert>}

      {transfersQuery.isLoading ? (
        <LoadingState label="Loading transfers..." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No transfer records yet"
          description="Submit a transfer, programme change, withdrawal, or readmission request."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Student</th>
                  <th className="px-6 py-3 font-medium">Type</th>
                  <th className="px-6 py-3 font-medium">Destination / Details</th>
                  <th className="px-6 py-3 font-medium">Effective</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#172033]">
                        {t.student ? `${t.student.firstName} ${t.student.lastName}` : 'Student'}
                      </p>
                      <p className="font-mono text-xs text-[#64748B]">
                        {t.student?.admissionNumber}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs">{t.transferType.replace(/_/g, ' ')}</td>
                    <td className="px-6 py-4 text-xs text-[#172033]">
                      {t.toCampus?.name || t.toProgram?.name || t.toGradeLevel?.name || t.externalInstitutionName || '—'}
                      <div className="text-[#64748B]">{t.reason}</div>
                    </td>
                    <td className="px-6 py-4 text-xs">{t.effectiveDate.slice(0, 10)}</td>
                    <td className="px-6 py-4">
                      <Badge
                        variant={
                          t.status === 'APPROVED' ? 'success' : t.status === 'REJECTED' ? 'danger' : 'warning'
                        }
                      >
                        {t.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      {t.status === 'PENDING' && (
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="teal"
                            onClick={() => decideMut.mutate({ studentId: t.studentId, transferId: t.id, approve: true })}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => decideMut.mutate({ studentId: t.studentId, transferId: t.id, approve: false })}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Transfer / Movement Request">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Student *"
            value={form.studentId}
            onChange={(e) => setForm({ ...form, studentId: e.target.value })}
            required
          >
            <option value="">Choose student...</option>
            {(studentsQuery.data?.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName} ({s.admissionNumber})
              </option>
            ))}
          </Select>
          <Select
            label="Movement Type"
            value={form.transferType}
            onChange={(e) => setForm({ ...form, transferType: e.target.value as TransferType })}
          >
            {Object.values(TransferType).map((tt) => (
              <option key={tt} value={tt}>
                {tt.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Target Campus"
              value={form.toCampusId}
              onChange={(e) => setForm({ ...form, toCampusId: e.target.value })}
            >
              <option value="">Unchanged</option>
              {(activeInst?.campuses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Target Grade"
              value={form.toGradeLevelId}
              onChange={(e) => setForm({ ...form, toGradeLevelId: e.target.value })}
            >
              <option value="">Unchanged</option>
              {allGrades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
          {(programsQuery.data?.length ?? 0) > 0 && (
            <Select
              label="Target Programme"
              value={form.toProgramId}
              onChange={(e) => setForm({ ...form, toProgramId: e.target.value })}
            >
              <option value="">Unchanged</option>
              {programsQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="External Institution (if Transfer In/Out)"
            value={form.externalInstitutionName}
            onChange={(e) => setForm({ ...form, externalInstitutionName: e.target.value })}
          />
          <Input
            label="Effective Date *"
            type="date"
            value={form.effectiveDate}
            onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
            required
          />
          <Input
            label="Reason *"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createMut.isPending}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

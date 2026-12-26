import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Hash, Plus, Settings2 } from 'lucide-react';
import { PaymentPolicyMode } from '@zamedu/types';
import { useAuth } from '@/lib/auth-context';
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  LoadingState,
  Select,
} from '@/components/ui/primitives';

export function RegistrationConfigPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [numFormat, setNumFormat] = useState('{INST}-{YEAR}-{SEQ:4}');
  const [numPadding, setNumPadding] = useState(4);

  const [formDef, setFormDef] = useState({
    educationLevelCode: 'COLLEGE',
    name: 'Standard Admission Form',
    docLabel: 'National ID / Birth Certificate',
  });

  const [regCfg, setRegCfg] = useState({
    educationLevelCode: 'COLLEGE',
    name: 'Standard Registration Policy',
    paymentPolicy: PaymentPolicyMode.PARTIAL_ALLOWED,
    minimumDepositAmount: '1000.00',
    allowFeeOverride: true,
    requireReturningDocRecheck: false,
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

  const numberingQuery = useQuery({
    queryKey: ['numbering-config', selectedInstitutionId],
    queryFn: () => api.getStudentNumberingConfig(selectedInstitutionId),
    enabled: Boolean(selectedInstitutionId),
  });

  useEffect(() => {
    if (numberingQuery.data) {
      setNumFormat(numberingQuery.data.format);
      setNumPadding(numberingQuery.data.padding);
    }
  }, [numberingQuery.data]);

  const formsQuery = useQuery({
    queryKey: ['admission-form-versions', selectedInstitutionId],
    queryFn: () => api.listAdmissionFormVersions({ institutionId: selectedInstitutionId }),
    enabled: Boolean(selectedInstitutionId),
  });

  const configsQuery = useQuery({
    queryKey: ['registration-configs', selectedInstitutionId],
    queryFn: () => api.listRegistrationConfigs({ institutionId: selectedInstitutionId }),
    enabled: Boolean(selectedInstitutionId),
  });

  const saveNumberingMut = useMutation({
    mutationFn: () =>
      api.updateStudentNumberingConfig(selectedInstitutionId, {
        format: numFormat,
        padding: numPadding,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['numbering-config', selectedInstitutionId] });
      setBanner({ type: 'success', msg: `Student numbering updated. Preview: ${res.preview}` });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const createFormMut = useMutation({
    mutationFn: () =>
      api.createAdmissionFormVersion({
        institutionId: selectedInstitutionId,
        educationLevelCode: formDef.educationLevelCode,
        name: formDef.name,
        requirements: [
          {
            code: 'IDENTITY_DOC',
            label: formDef.docLabel,
            category: 'DOCUMENT',
            isRequired: true,
          },
        ],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-form-versions'] });
      setBanner({ type: 'success', msg: 'New admission form version created (draft).' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const publishFormMut = useMutation({
    mutationFn: (id: string) => api.publishAdmissionFormVersion(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-form-versions'] });
      setBanner({ type: 'success', msg: 'Form version published. Existing applications retain their pinned version.' });
    },
  });

  const createRegCfgMut = useMutation({
    mutationFn: () =>
      api.createRegistrationConfig({
        institutionId: selectedInstitutionId,
        educationLevelCode: regCfg.educationLevelCode,
        name: regCfg.name,
        paymentPolicy: regCfg.paymentPolicy,
        minimumDepositAmount:
          regCfg.paymentPolicy === PaymentPolicyMode.MINIMUM_DEPOSIT
            ? regCfg.minimumDepositAmount
            : undefined,
        allowFeeOverride: regCfg.allowFeeOverride,
        requireReturningDocRecheck: regCfg.requireReturningDocRecheck,
        studentNumberFormat: numFormat,
        studentNumberPadding: numPadding,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registration-configs'] });
      setBanner({ type: 'success', msg: 'New registration configuration version created.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: e instanceof Error ? e.message : 'Failed' }),
  });

  const publishRegCfgMut = useMutation({
    mutationFn: (id: string) => api.publishRegistrationConfig(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registration-configs'] });
      setBanner({ type: 'success', msg: 'Registration configuration published.' });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">
            Admissions & Registration Configuration
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Configure versioned admission forms, required documents, payment clearance policies,
            approval stages, and automatic student numbering formats without modifying source code.
          </p>
        </div>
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
      </div>

      {banner && <Alert variant={banner.type}>{banner.msg}</Alert>}

      {/* Student Numbering Config */}
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <Hash className="h-5 w-5 text-[#173B65]" />
          <h2 className="text-base font-semibold text-[#172033]">
            Student Numbering Format (Concurrency-Safe Sequence)
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Format Template"
            placeholder="{INST}-{CAMPUS}-{YEAR}-{SEQ:4}"
            value={numFormat}
            onChange={(e) => setNumFormat(e.target.value)}
          />
          <Input
            label="Sequence Padding"
            type="number"
            min={2}
            max={8}
            value={String(numPadding)}
            onChange={(e) => setNumPadding(Number(e.target.value) || 4)}
          />
          <div className="flex flex-col justify-end">
            <Button onClick={() => saveNumberingMut.mutate()} isLoading={saveNumberingMut.isPending}>
              Save Numbering Format
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs text-[#64748B]">
          Tokens: <code>{'{INST}'}</code>, <code>{'{CAMPUS}'}</code>, <code>{'{YEAR}'}</code>,{' '}
          <code>{'{SEQ:4}'}</code> · Next preview:{' '}
          <strong className="font-mono text-[#173B65]">{numberingQuery.data?.preview ?? '—'}</strong>
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Versioned Admission Forms */}
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-[#0D9488]" />
            <h2 className="text-base font-semibold text-[#172033]">
              Versioned Admission Forms
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Education Level"
              value={formDef.educationLevelCode}
              onChange={(e) => setFormDef({ ...formDef, educationLevelCode: e.target.value })}
            >
              <option value="ECE">Early Childhood (ECE)</option>
              <option value="PRIMARY">Primary</option>
              <option value="SECONDARY">Secondary</option>
              <option value="COLLEGE">College / Tertiary</option>
              <option value="UNIVERSITY">University</option>
              <option value="VOCATIONAL">Vocational / TVET</option>
              <option value="ALL">All Levels</option>
            </Select>
            <Input
              label="Form Name"
              value={formDef.name}
              onChange={(e) => setFormDef({ ...formDef, name: e.target.value })}
            />
          </div>
          <Input
            label="Primary Required Document"
            value={formDef.docLabel}
            onChange={(e) => setFormDef({ ...formDef, docLabel: e.target.value })}
          />
          <Button size="sm" onClick={() => createFormMut.mutate()} isLoading={createFormMut.isPending}>
            <Plus className="h-4 w-4" />
            Create Form Version
          </Button>
          {formsQuery.isLoading ? (
            <LoadingState label="Loading forms..." />
          ) : (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(formsQuery.data ?? []).map((fv) => (
                <div
                  key={fv.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {fv.name} <span className="text-[#64748B]">v{fv.versionNumber}</span>
                    </p>
                    <p className="text-[#64748B]">
                      {fv.educationLevelCode} · {fv.requirements?.length ?? 0} requirement(s)
                    </p>
                  </div>
                  {fv.isPublished ? (
                    <Badge variant="success">Published</Badge>
                  ) : (
                    <Button size="sm" variant="teal" onClick={() => publishFormMut.mutate(fv.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Publish
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Versioned Registration Policies */}
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-[#2563EB]" />
            <h2 className="text-base font-semibold text-[#172033]">
              Registration & Payment Policies
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Education Level"
              value={regCfg.educationLevelCode}
              onChange={(e) => setRegCfg({ ...regCfg, educationLevelCode: e.target.value })}
            >
              <option value="ECE">Early Childhood (ECE)</option>
              <option value="PRIMARY">Primary</option>
              <option value="SECONDARY">Secondary</option>
              <option value="COLLEGE">College / Tertiary</option>
              <option value="UNIVERSITY">University</option>
              <option value="VOCATIONAL">Vocational / TVET</option>
              <option value="ALL">All Levels</option>
            </Select>
            <Select
              label="Payment Policy"
              value={regCfg.paymentPolicy}
              onChange={(e) =>
                setRegCfg({ ...regCfg, paymentPolicy: e.target.value as PaymentPolicyMode })
              }
            >
              <option value={PaymentPolicyMode.NOT_REQUIRED}>Not Required Before Reg.</option>
              <option value={PaymentPolicyMode.PARTIAL_ALLOWED}>Partial Payment Allowed</option>
              <option value={PaymentPolicyMode.MINIMUM_DEPOSIT}>Minimum Deposit Required</option>
              <option value={PaymentPolicyMode.FULL_REQUIRED}>Full Payment Required</option>
              <option value={PaymentPolicyMode.OVERRIDE_ALLOWED}>Override Allowed</option>
            </Select>
          </div>
          <Input
            label="Policy Name"
            value={regCfg.name}
            onChange={(e) => setRegCfg({ ...regCfg, name: e.target.value })}
          />
          {regCfg.paymentPolicy === PaymentPolicyMode.MINIMUM_DEPOSIT && (
            <Input
              label="Minimum Deposit Amount"
              value={regCfg.minimumDepositAmount}
              onChange={(e) => setRegCfg({ ...regCfg, minimumDepositAmount: e.target.value })}
            />
          )}
          <div className="flex flex-wrap gap-4 text-xs text-[#172033]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={regCfg.allowFeeOverride}
                onChange={(e) => setRegCfg({ ...regCfg, allowFeeOverride: e.target.checked })}
              />
              Allow authorised fee override
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={regCfg.requireReturningDocRecheck}
                onChange={(e) =>
                  setRegCfg({ ...regCfg, requireReturningDocRecheck: e.target.checked })
                }
              />
              Recheck docs for returning students
            </label>
          </div>
          <Button size="sm" onClick={() => createRegCfgMut.mutate()} isLoading={createRegCfgMut.isPending}>
            <Plus className="h-4 w-4" />
            Create Policy Version
          </Button>
          {configsQuery.isLoading ? (
            <LoadingState label="Loading policies..." />
          ) : (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(configsQuery.data ?? []).map((cfg) => (
                <div
                  key={cfg.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {cfg.name} <span className="text-[#64748B]">v{cfg.versionNumber}</span>
                    </p>
                    <p className="text-[#64748B]">
                      {cfg.educationLevelCode} · {cfg.paymentPolicy.replace(/_/g, ' ')}
                    </p>
                  </div>
                  {cfg.isPublished ? (
                    <Badge variant="success">Published</Badge>
                  ) : (
                    <Button size="sm" variant="teal" onClick={() => publishRegCfgMut.mutate(cfg.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Publish
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

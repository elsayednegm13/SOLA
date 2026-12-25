'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTableSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveSegmentedControl,
} from '@/components/FormControls';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
} from '@/components/UiPrimitives';
import { adminApi, formatDateAr } from '@/lib/admin-api';
import type {
  ContentFilterCategory,
  ContentFilterMatchType,
  ContentFilterSeverity,
  FilterRuleItem,
  FlaggedLogsResponse,
} from '@/lib/types';

const CATEGORY_LABELS: Record<ContentFilterCategory, string> = {
  profanity: 'ألفاظ غير لائقة',
  solicitation: 'تعارف غير جاد',
  contact_leak: 'تسريب أرقام/تواصل',
  external_app: 'تطبيقات خارجية',
};

const SOURCE_LABELS: Record<string, string> = {
  bio: 'النبذة الشخصية',
  intro: 'طلب التعارف',
  icebreaker: 'خزنة سؤال البداية',
  chat: 'المحادثة',
};

export default function ContentFilterPage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'rules' | 'flagged'>('rules');

  const [rules, setRules] = useState<FilterRuleItem[]>([]);
  const [flagged, setFlagged] = useState<FlaggedLogsResponse | null>(null);
  const [sourceFilter, setSourceFilter] = useState('');
  const [flaggedPage, setFlaggedPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FilterRuleItem | null>(null);
  const [form, setForm] = useState<{
    pattern: string;
    matchType: ContentFilterMatchType;
    category: ContentFilterCategory;
    severity: ContentFilterSeverity;
    isActive: boolean;
  }>({
    pattern: '',
    matchType: 'word',
    category: 'profanity',
    severity: 'block',
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FilterRuleItem | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (tab === 'rules') {
          const res = await adminApi<{ rules: FilterRuleItem[] }>('/content-filter/rules');
          setRules(res.rules);
        } else {
          const qs = new URLSearchParams({ page: String(flaggedPage), limit: '20' });
          if (sourceFilter) qs.set('source', sourceFilter);
          const res = await adminApi<FlaggedLogsResponse>(
            `/content-filter/flagged?${qs.toString()}`
          );
          setFlagged(res);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل بيانات سياسات المحتوى.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab, sourceFilter, flaggedPage]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      pattern: '',
      matchType: 'word',
      category: 'profanity',
      severity: 'block',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (rule: FilterRuleItem) => {
    setEditing(rule);
    setForm({
      pattern: rule.pattern,
      matchType: rule.matchType,
      category: rule.category,
      severity: rule.severity,
      isActive: rule.isActive,
    });
    setModalOpen(true);
  };

  const saveRule = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await adminApi(`/content-filter/rules/${editing.id}`, { method: 'PATCH', json: form });
        pushToast({
          title: 'تم تحديث القاعدة لحظياً',
          description: 'سرت القاعدة المحدّثة فوراً على جميع مدخلات التطبيق.',
          tone: 'success',
        });
      } else {
        await adminApi('/content-filter/rules', { method: 'POST', json: form });
        pushToast({
          title: 'تمت إضافة قاعدة الفلتر لحظياً',
          description: 'تم إبطال ذاكرة الفلتر وتفعيل المنع فوراً في التطبيق.',
          tone: 'success',
        });
      }
      setModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ القاعدة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = async (rule: FilterRuleItem) => {
    try {
      await adminApi(`/content-filter/rules/${rule.id}`, {
        method: 'PATCH',
        json: { isActive: !rule.isActive },
      });
      pushToast({ title: rule.isActive ? 'تم إيقاف القاعدة' : 'تم تفعيل القاعدة', tone: 'info' });
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تعديل الحالة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    }
  };

  const deleteRule = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminApi(`/content-filter/rules/${deleteTarget.id}`, { method: 'DELETE' });
      pushToast({ title: 'تم حذف قاعدة الفلتر', tone: 'success' });
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر الحذف',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="محرك فلتر المحتوى وسجل المخالفات"
        subtitle="كل تعديل في القواعد يُبطل Cache الفلتر العربي ويسري في نفس اللحظة على الاسم والنبذة والـ Prompts والخزنة والرسائل"
        action={
          tab === 'rules' ? (
            <button
              type="button"
              onClick={openCreate}
              className="exec-btn-primary px-4 py-2 text-xs"
            >
              + إضافة قاعدة منع فورية
            </button>
          ) : undefined
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <ExecutiveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'rules', label: 'قواعد الفلتر', badge: rules.length },
            { value: 'flagged', label: 'سجل المخالفات ولقطات الشاشة' },
          ]}
        />

        {tab === 'flagged' ? (
          <div className="w-full sm:w-64">
            <ExecutiveSearchSelect
              value={sourceFilter}
              searchable={false}
              onChange={(val) => {
                setSourceFilter(val);
                setFlaggedPage(1);
              }}
              options={[
                { value: '', label: 'كل المصادر' },
                { value: 'bio', label: 'النبذة الشخصية (bio)' },
                { value: 'intro', label: 'طلب التعارف (intro)' },
                { value: 'icebreaker', label: 'خزنة البداية (icebreaker)' },
                { value: 'chat', label: 'المحادثة (chat)' },
              ]}
            />
          </div>
        ) : null}
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadData()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={tab === 'rules' ? 6 : 5} rows={6} />
      ) : tab === 'rules' ? (
        rules.length === 0 ? (
          <EmptyState title="لا توجد قواعد مضافة" description="أضف أول قاعدة للفلتر." />
        ) : (
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">النمط / الكلمة</th>
                  <th className="px-4 py-3 font-semibold">النوع</th>
                  <th className="px-4 py-3 font-semibold">الفئة</th>
                  <th className="px-4 py-3 font-semibold">الإجراء</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">التحكم</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[var(--text)]">
                      {r.pattern}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{r.matchType}</td>
                    <td className="px-4 py-3">
                      <Badge tone="accent">{CATEGORY_LABELS[r.category]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.severity === 'block' ? 'rose' : 'amber'}>
                        {r.severity === 'block' ? 'حظر فوري' : 'مراقبة'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.isActive ? 'emerald' : 'neutral'}>
                        {r.isActive ? 'مفعّل' : 'معطّل'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="exec-btn-secondary px-2.5 py-1 text-xs"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleRule(r)}
                          className="exec-btn-secondary px-2.5 py-1 text-xs text-[var(--warn-text)]"
                        >
                          {r.isActive ? 'تعطيل' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="exec-btn-secondary px-2.5 py-1 text-xs text-[var(--danger-text)]"
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !flagged || flagged.items.length === 0 ? (
        <EmptyState
          title="لا توجد مخالفات مسجلة"
          description="لم يرصد المحرك أي محاولات مخالفة ضمن الفلتر المحدد."
        />
      ) : (
        <>
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs tabular-nums">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">العضو</th>
                  <th className="px-4 py-3 font-semibold">المصدر</th>
                  <th className="px-4 py-3 font-semibold">القاعدة المطابقة</th>
                  <th className="px-4 py-3 font-semibold">النص المرصود</th>
                  <th className="px-4 py-3 font-semibold">التوقيت</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {flagged.items.map((log) => {
                  const isScreenshot = log.matchedRule === 'SCREENSHOT_ATTEMPT';
                  const isContact =
                    log.matchedRule.includes('phone') || log.matchedRule.includes('contact');
                  return (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-semibold text-[var(--text)]">
                        {log.user.firstName || '—'}{' '}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          ({log.user.status})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {SOURCE_LABELS[log.source] ?? log.source}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={isScreenshot ? 'rose' : isContact ? 'amber' : 'accent'}>
                          {isScreenshot ? 'محاولة لقطة شاشة' : log.matchedRule}
                        </Badge>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-[var(--text)]">
                        {log.originalText}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {formatDateAr(log.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={flagged.page}
            limit={flagged.limit}
            total={flagged.total}
            onPageChange={setFlaggedPage}
          />
        </>
      )}

      <ModalShell
        open={modalOpen}
        title={editing ? 'تعديل قاعدة الفلتر' : 'إضافة قاعدة منع فورية'}
        subtitle="التطبيع العربي يُزيل التشكيل والتطويل والأرقام الهندية تلقائياً"
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveRule} className="space-y-4 text-xs">
          <ExecutiveInput
            label="الكلمة أو النمط (Pattern)"
            required
            requiredMark
            value={form.pattern}
            onChange={(e) => setForm({ ...form, pattern: e.target.value })}
            placeholder="مثال: سناب_شات أو regex"
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <ExecutiveSearchSelect
              label="نوع المطابقة"
              searchable={false}
              value={form.matchType}
              onChange={(val) => setForm({ ...form, matchType: val as ContentFilterMatchType })}
              options={[
                { value: 'word', label: 'كلمة (word)' },
                { value: 'regex', label: 'تعبير نمطي (regex)' },
              ]}
            />
            <ExecutiveSearchSelect
              label="الفئة"
              searchable={false}
              value={form.category}
              onChange={(val) => setForm({ ...form, category: val as ContentFilterCategory })}
              options={[
                { value: 'profanity', label: 'ألفاظ غير لائقة' },
                { value: 'solicitation', label: 'تعارف غير جاد' },
                { value: 'contact_leak', label: 'تسريب أرقام' },
                { value: 'external_app', label: 'تطبيقات خارجية' },
              ]}
            />
            <ExecutiveSearchSelect
              label="الشدة"
              searchable={false}
              value={form.severity}
              onChange={(val) => setForm({ ...form, severity: val as ContentFilterSeverity })}
              options={[
                { value: 'block', label: 'حظر فوري (block)' },
                { value: 'flag', label: 'مراقبة (flag)' },
              ]}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ وتطبيق فوري'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="تأكيد حذف قاعدة الفلتر"
        description={`سيتم حذف القاعدة "${deleteTarget?.pattern ?? ''}" وإبطال Cache الفلتر فوراً.`}
        confirmLabel="حذف القاعدة"
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deleteRule}
      />
    </div>
  );
}

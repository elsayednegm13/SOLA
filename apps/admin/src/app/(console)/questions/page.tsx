'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTableSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSegmentedControl,
  ExecutiveSwitch,
  ExecutiveTextarea,
} from '@/components/FormControls';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
} from '@/components/UiPrimitives';
import { adminApi } from '@/lib/admin-api';
import type { QuestionItem, QuizOption, QuizQuestionItem } from '@/lib/types';

type TabKey = 'icebreaker' | 'daily' | 'quiz';

export default function QuestionsPage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<TabKey>('icebreaker');
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bank Question Modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<QuestionItem | null>(null);
  const [qForm, setQForm] = useState({
    categoryAr: '',
    categoryEn: '',
    textAr: '',
    textEn: '',
    sortOrder: 10,
    isActive: true,
  });

  // Quiz Question Modal
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<QuizQuestionItem | null>(null);
  const [quizForm, setQuizForm] = useState<{
    questionAr: string;
    questionEn: string;
    weight: number;
    sortOrder: number;
    isActive: boolean;
    options: QuizOption[];
  }>({
    questionAr: '',
    questionEn: '',
    weight: 3,
    sortOrder: 10,
    isActive: true,
    options: [
      { key: 'option_1', ar: '', en: '' },
      { key: 'option_2', ar: '', en: '' },
    ],
  });

  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QuestionItem | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (tab === 'quiz') {
          const res = await adminApi<{ questions: QuizQuestionItem[] }>('/compatibility-quiz');
          setQuizQuestions(res.questions);
        } else {
          const res = await adminApi<{ questions: QuestionItem[] }>(
            `/questions?kind=${tab}&includeInactive=true`
          );
          setQuestions(res.questions);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل مكتبة الأسئلة.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateQuestion = () => {
    setEditingQ(null);
    setQForm({
      categoryAr: '',
      categoryEn: '',
      textAr: '',
      textEn: '',
      sortOrder: (questions.length + 1) * 10,
      isActive: true,
    });
    setQModalOpen(true);
  };

  const openEditQuestion = (q: QuestionItem) => {
    setEditingQ(q);
    setQForm({
      categoryAr: q.categoryAr,
      categoryEn: q.categoryEn,
      textAr: q.textAr,
      textEn: q.textEn,
      sortOrder: q.sortOrder,
      isActive: q.isActive,
    });
    setQModalOpen(true);
  };

  const saveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingQ) {
        await adminApi(`/questions/${editingQ.id}`, { method: 'PATCH', json: qForm });
        pushToast({ title: 'تم تحديث السؤال بنجاح', tone: 'success' });
      } else {
        await adminApi('/questions', {
          method: 'POST',
          json: { ...qForm, kind: tab === 'daily' ? 'daily' : 'icebreaker' },
        });
        pushToast({
          title: 'تمت إضافة السؤال بنجاح',
          description: 'أصبح متاحاً فوراً في تطبيق الموبايل.',
          tone: 'success',
        });
      }
      setQModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ السؤال',
        description: err instanceof Error ? err.message : 'خطأ غير متوقع',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleQuestionActive = async (q: QuestionItem) => {
    try {
      await adminApi(`/questions/${q.id}`, {
        method: 'PATCH',
        json: { isActive: !q.isActive },
      });
      pushToast({
        title: q.isActive ? 'تم تعطيل السؤال' : 'تم تفعيل السؤال',
        tone: 'info',
      });
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث الحالة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    }
  };

  const confirmDeleteQuestion = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await adminApi<{ deleted: boolean; softDisabled: boolean }>(
        `/questions/${deleteTarget.id}`,
        { method: 'DELETE' }
      );
      pushToast({
        title: res.softDisabled ? 'تم تعطيل السؤال ناعماً' : 'تم حذف السؤال نهائياً',
        description: res.softDisabled
          ? 'السؤال مرتبط بمحادثات سابقة فتم تعطيله حفاظاً على سلامة البيانات.'
          : undefined,
        tone: 'success',
      });
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف السؤال',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const openCreateQuiz = () => {
    setEditingQuiz(null);
    setQuizForm({
      questionAr: '',
      questionEn: '',
      weight: 3,
      sortOrder: (quizQuestions.length + 1) * 10,
      isActive: true,
      options: [
        { key: 'option_1', ar: '', en: '' },
        { key: 'option_2', ar: '', en: '' },
      ],
    });
    setQuizModalOpen(true);
  };

  const openEditQuiz = (q: QuizQuestionItem) => {
    setEditingQuiz(q);
    setQuizForm({
      questionAr: q.questionAr,
      questionEn: q.questionEn,
      weight: q.weight,
      sortOrder: q.sortOrder,
      isActive: q.isActive,
      options:
        Array.isArray(q.optionsJson) && q.optionsJson.length >= 2
          ? q.optionsJson
          : [
              { key: 'option_1', ar: '', en: '' },
              { key: 'option_2', ar: '', en: '' },
            ],
    });
    setQuizModalOpen(true);
  };

  const saveQuizQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        questionAr: quizForm.questionAr,
        questionEn: quizForm.questionEn,
        weight: quizForm.weight,
        sortOrder: quizForm.sortOrder,
        isActive: quizForm.isActive,
        optionsJson: quizForm.options.map((opt, idx) => ({
          key: opt.key.trim() || `option_${idx + 1}`,
          ar: opt.ar.trim(),
          en: opt.en.trim(),
        })),
      };
      if (editingQuiz) {
        await adminApi(`/compatibility-quiz/${editingQuiz.id}`, {
          method: 'PATCH',
          json: payload,
        });
        pushToast({ title: 'تم تحديث سؤال اختبار التوافق', tone: 'success' });
      } else {
        await adminApi('/compatibility-quiz', { method: 'POST', json: payload });
        pushToast({ title: 'تمت إضافة سؤال اختبار التوافق', tone: 'success' });
      }
      setQuizModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ سؤال التوافق',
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
        title="مكتبة الأسئلة واختبار التوافق"
        subtitle="إدارة أسئلة خزنة البداية، الأسئلة اليومية، وأسئلة اختبار الـ 30 ثانية باللغتين العربية والإنجليزية"
        action={
          <button
            type="button"
            onClick={tab === 'quiz' ? openCreateQuiz : openCreateQuestion}
            className="exec-btn-primary px-4 py-2 text-xs"
          >
            {tab === 'quiz' ? '+ إضافة سؤال توافق' : '+ إضافة سؤال جديد'}
          </button>
        }
      />

      {/* Tabs */}
      <div className="mb-5">
        <ExecutiveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'icebreaker', label: 'أسئلة البداية المشتركة (خزنة البداية)' },
            { value: 'daily', label: 'الأسئلة اليومية للمحادثة' },
            { value: 'quiz', label: 'أسئلة اختبار التوافق السريع' },
          ]}
        />
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadData()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={5} rows={5} />
      ) : tab === 'quiz' ? (
        quizQuestions.length === 0 ? (
          <EmptyState title="لا توجد أسئلة توافق" description="أضف أول سؤال لاختبار التوافق السريع." />
        ) : (
          <div className="space-y-3">
            {quizQuestions.map((qq) => (
              <div key={qq.id} className="exec-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={qq.isActive ? 'emerald' : 'neutral'}>
                        {qq.isActive ? 'مفعّل' : 'معطّل'}
                      </Badge>
                      <Badge tone="accent">الوزن: {qq.weight}</Badge>
                      <Badge tone="neutral">الترتيب: {qq.sortOrder}</Badge>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-[var(--text)]">{qq.questionAr}</h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]" dir="ltr">
                      {qq.questionEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditQuiz(qq)}
                    className="exec-btn-secondary px-3 py-1.5 text-xs"
                  >
                    تعديل
                  </button>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {qq.optionsJson.map((opt) => (
                    <div key={opt.key} className="exec-subtle px-3 py-2 text-xs">
                      <div className="font-semibold text-[var(--text)]">{opt.ar}</div>
                      <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                        {opt.en} ({opt.key})
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : questions.length === 0 ? (
        <EmptyState title="لا توجد أسئلة في هذا القسم" description="أضف سؤالاً جديداً بالعربية والإنجليزية." />
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <div
              key={q.id}
              className="exec-card flex flex-wrap items-start justify-between gap-4 p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={q.isActive ? 'emerald' : 'neutral'}>
                    {q.isActive ? 'مفعّل' : 'معطّل'}
                  </Badge>
                  <Badge tone="accent">{q.categoryAr}</Badge>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    ترتيب #{q.sortOrder}
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-bold leading-relaxed text-[var(--text)]">
                  {q.textAr}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]" dir="ltr">
                  {q.textEn}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditQuestion(q)}
                  className="exec-btn-secondary px-3 py-1.5 text-xs"
                >
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => void toggleQuestionActive(q)}
                  className="exec-btn-secondary px-3 py-1.5 text-xs text-[var(--warn-text)]"
                >
                  {q.isActive ? 'تعطيل' : 'تفعيل'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(q)}
                  className="exec-btn-secondary px-3 py-1.5 text-xs text-[var(--danger-text)]"
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bank Question Form Modal */}
      <ModalShell
        open={qModalOpen}
        title={editingQ ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
        onClose={() => setQModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={saveQuestion} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <ExecutiveInput
              label="التصنيف (عربي)"
              required
              requiredMark
              value={qForm.categoryAr}
              onChange={(e) => setQForm({ ...qForm, categoryAr: e.target.value })}
            />
            <ExecutiveInput
              label="التصنيف (إنجليزي)"
              required
              requiredMark
              dir="ltr"
              value={qForm.categoryEn}
              onChange={(e) => setQForm({ ...qForm, categoryEn: e.target.value })}
            />
          </div>

          <ExecutiveTextarea
            label="نص السؤال (عربي)"
            required
            requiredMark
            rows={2}
            value={qForm.textAr}
            onChange={(e) => setQForm({ ...qForm, textAr: e.target.value })}
          />

          <ExecutiveTextarea
            label="نص السؤال (إنجليزي)"
            required
            requiredMark
            dir="ltr"
            rows={2}
            value={qForm.textEn}
            onChange={(e) => setQForm({ ...qForm, textEn: e.target.value })}
          />

          <div className="grid items-end gap-4 sm:grid-cols-2">
            <ExecutiveInput
              label="الترتيب (sortOrder)"
              type="number"
              min={1}
              value={qForm.sortOrder}
              onChange={(e) => setQForm({ ...qForm, sortOrder: Number(e.target.value) })}
              className="tabular-nums"
            />
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <ExecutiveSwitch
                label="السؤال مفعّل في التطبيق"
                checked={qForm.isActive}
                onChange={(checked) => setQForm({ ...qForm, isActive: checked })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ السؤال'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Quiz Question Modal */}
      <ModalShell
        open={quizModalOpen}
        title={editingQuiz ? 'تعديل سؤال اختبار التوافق' : 'إضافة سؤال لاختبار التوافق'}
        onClose={() => setQuizModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveQuizQuestion} className="space-y-4 text-xs">
          <ExecutiveInput
            label="السؤال (عربي)"
            required
            requiredMark
            value={quizForm.questionAr}
            onChange={(e) => setQuizForm({ ...quizForm, questionAr: e.target.value })}
          />
          <ExecutiveInput
            label="السؤال (إنجليزي)"
            required
            requiredMark
            dir="ltr"
            value={quizForm.questionEn}
            onChange={(e) => setQuizForm({ ...quizForm, questionEn: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-3">
            <ExecutiveInput
              label="الوزن (1 - 20)"
              type="number"
              min={1}
              max={20}
              value={quizForm.weight}
              onChange={(e) => setQuizForm({ ...quizForm, weight: Number(e.target.value) })}
              className="tabular-nums"
            />
            <ExecutiveInput
              label="الترتيب"
              type="number"
              min={1}
              value={quizForm.sortOrder}
              onChange={(e) => setQuizForm({ ...quizForm, sortOrder: Number(e.target.value) })}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text)]">
                خيارات الإجابة (خياران على الأقل)
              </span>
              <button
                type="button"
                onClick={() =>
                  setQuizForm({
                    ...quizForm,
                    options: [
                      ...quizForm.options,
                      { key: `option_${quizForm.options.length + 1}`, ar: '', en: '' },
                    ],
                  })
                }
                className="font-semibold text-[var(--accent-text)] hover:underline"
              >
                + إضافة خيار
              </button>
            </div>
            {quizForm.options.map((opt, idx) => (
              <div key={idx} className="exec-subtle grid gap-2 p-3 sm:grid-cols-3">
                <input
                  required
                  dir="ltr"
                  placeholder="key"
                  value={opt.key}
                  onChange={(e) => {
                    const next = [...quizForm.options];
                    next[idx] = { ...next[idx], key: e.target.value };
                    setQuizForm({ ...quizForm, options: next });
                  }}
                  className="exec-input px-2.5 py-1.5"
                />
                <input
                  required
                  placeholder="النص بالعربية"
                  value={opt.ar}
                  onChange={(e) => {
                    const next = [...quizForm.options];
                    next[idx] = { ...next[idx], ar: e.target.value };
                    setQuizForm({ ...quizForm, options: next });
                  }}
                  className="exec-input px-2.5 py-1.5"
                />
                <input
                  required
                  dir="ltr"
                  placeholder="English text"
                  value={opt.en}
                  onChange={(e) => {
                    const next = [...quizForm.options];
                    next[idx] = { ...next[idx], en: e.target.value };
                    setQuizForm({ ...quizForm, options: next });
                  }}
                  className="exec-input px-2.5 py-1.5"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuizModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ سؤال التوافق'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="تأكيد حذف السؤال"
        description="إذا كان السؤال غير مستخدم سيُحذف نهائياً، وإذا استُخدم في محادثات سابقة سيُعطّل ناعماً حفاظاً على سلامة السجل."
        confirmLabel="حذف / تعطيل"
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteQuestion}
      />
    </div>
  );
}

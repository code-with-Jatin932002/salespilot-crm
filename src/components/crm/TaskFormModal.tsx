import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, fieldErrors } from '@/services/api';
import { tasksApi } from '@/services/crm';
import type { Task } from '@/types';
import { PRIORITIES, PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, toDateInput, toTimeInput } from '@/utils/format';

const schema = z
  .object({
    title: z.string().trim().min(2, 'Title is required').max(200),
    description: z.string().max(5000).optional(),
    dueDate: z.string().optional(),
    dueTime: z.string().optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']),
    assignedToId: z.string().optional(),
  })
  .refine((d) => !d.dueTime || d.dueDate, { path: ['dueDate'], message: 'Pick a date for this time' });

type Values = z.infer<typeof schema>;

export interface TaskDefaults {
  leadId?: string;
  contactId?: string;
  dealId?: string;
  title?: string;
  /** Shown under the title, e.g. "Linked to deal Acme – Renewal". */
  linkedLabel?: string;
}

/** Create or edit a task. Date + time inputs are combined into one `dueAt` timestamp. */
export function TaskFormModal({
  open,
  onClose,
  onSaved,
  task,
  defaults,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (t: Task) => void;
  task?: Task | null;
  defaults?: TaskDefaults;
}) {
  const { can, user } = useAuth();
  const canAssign = can('tasks:assign');
  const team = useTeamOptions(open && canAssign, 'assign', task?.assignedTo);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      title: task?.title ?? defaults?.title ?? '',
      description: task?.description ?? '',
      dueDate: toDateInput(task?.dueAt),
      dueTime: toTimeInput(task?.dueAt),
      priority: task?.priority ?? 'MEDIUM',
      status: task?.status ?? 'PENDING',
      assignedToId: task?.assignedToId ?? user?.id ?? '',
    });
    // Re-apply once team options arrive so the assignee <select> shows the right person.
  }, [open, task, defaults, reset, user, team.data]);

  const onSubmit = async (v: Values) => {
    // Local date + time → ISO; a date without time defaults to end of business day.
    const dueAt = v.dueDate ? new Date(`${v.dueDate}T${v.dueTime || '17:00'}`).toISOString() : null;
    const body = {
      title: v.title,
      description: v.description || null,
      dueAt,
      priority: v.priority,
      status: v.status,
      ...(canAssign ? { assignedToId: v.assignedToId || null } : {}),
      ...(!task ? { leadId: defaults?.leadId, contactId: defaults?.contactId, dealId: defaults?.dealId } : {}),
    };
    try {
      const saved = task ? await tasksApi.update(task.id, body) : await tasksApi.create(body);
      toast.success(task ? 'Task updated' : 'Task created');
      onSaved(saved);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      title={task ? 'Edit task' : 'New task'}
      description={defaults?.linkedLabel}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {task ? 'Save changes' : 'Create task'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Title" required placeholder="e.g. Follow-up call" error={errors.title?.message} {...register('title')} />
        <Textarea label="Description" rows={3} placeholder="Add context for whoever picks this up…" error={errors.description?.message} {...register('description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Due date" type="date" error={errors.dueDate?.message} {...register('dueDate')} />
          <Input label="Due time" type="time" error={errors.dueTime?.message} {...register('dueTime')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Priority" options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} {...register('priority')} />
          <Select label="Status" options={TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABEL[s] }))} {...register('status')} />
        </div>
        {canAssign && (
          <Select label="Assigned to" placeholder={team.emptyLabel} options={team.options} {...register('assignedToId')} />
        )}
      </form>
    </Modal>
  );
}

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Field } from '@/components/forms/Field';
import { cn } from '@/utils/cn';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(function PasswordInput({ label, error, hint, id, ...rest }, ref) {
  const [show, setShow] = useState(false);
  const inputId = id ?? rest.name;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={inputId}>
      <div className="relative">
        <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
        <input
          ref={ref}
          id={inputId}
          type={show ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          className={cn('input pr-10 pl-9', error && 'input-error')}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-subtle hover:text-ink"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </Field>
  );
});

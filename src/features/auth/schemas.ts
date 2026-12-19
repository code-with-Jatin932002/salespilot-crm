import { z } from 'zod';

// Mirrors backend/src/validators/common.ts so users see the same rules client-side.
export const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email address');
export const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128, 'At most 128 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');
const name = z.string().trim().min(1, 'Required').max(80, 'Too long');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
  code: z.string().trim().optional(),
});

export const PASSWORD_HINT = '8+ characters with at least one letter and one number.';

/** An account an admin creates for someone else (org admin or sales executive). */
export const newAccountSchema = z.object({ firstName: name, lastName: name, email, password });

export const registerSchema = newAccountSchema
  .extend({
    companyName: z.string().trim().min(2, 'Company name is required').max(150),
    industry: z.string().trim().max(100).optional(),
    confirmPassword: z.string(),
    terms: z.literal(true, { error: 'Please accept the terms to continue' }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ['newPassword'], message: 'Choose a different password' });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;

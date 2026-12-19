import { changePasswordSchema, loginSchema, newAccountSchema, registerSchema, resetSchema } from '@/features/auth/schemas';

describe('auth form validation', () => {
  it('login requires a valid email and a password', () => {
    expect(loginSchema.safeParse({ email: 'nope', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });

  it('new accounts need names, a valid email and a strong password', () => {
    const base = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@acme.io', password: 'Passw0rd' };
    expect(newAccountSchema.safeParse(base).success).toBe(true);
    const weak = newAccountSchema.safeParse({ ...base, password: 'password' });
    expect(weak.error?.issues.map((i) => i.message)).toContain('Include at least one number');
    expect(newAccountSchema.safeParse({ ...base, firstName: ' ' }).success).toBe(false);
    expect(newAccountSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
  });

  it('register also needs a company, matching passwords and accepted terms', () => {
    const base = { companyName: 'Acme', firstName: 'Ada', lastName: 'L', email: 'ada@acme.io', password: 'Passw0rd', confirmPassword: 'Passw0rd', terms: true };
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, confirmPassword: 'Different1' }).error?.issues[0].path).toEqual(['confirmPassword']);
    expect(registerSchema.safeParse({ ...base, terms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, companyName: 'A' }).success).toBe(false);
  });

  it('reset and change password reject mismatches and reuse', () => {
    expect(resetSchema.safeParse({ password: 'Abcdefg1', confirmPassword: 'Abcdefg2' }).success).toBe(false);
    const reuse = changePasswordSchema.safeParse({ currentPassword: 'Abcdefg1', newPassword: 'Abcdefg1', confirmPassword: 'Abcdefg1' });
    expect(reuse.success).toBe(false);
    expect(reuse.error?.issues[0].message).toBe('Choose a different password');
  });
});

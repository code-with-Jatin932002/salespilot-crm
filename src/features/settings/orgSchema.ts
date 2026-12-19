import { z } from 'zod';

export const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Africa/Lagos',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'SGD', 'AED', 'JPY'];
export const DATE_FORMATS = ['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd'];

export const INDUSTRIES = ['Software', 'Technology', 'Financial Services', 'Healthcare', 'Manufacturing', 'Retail', 'Real Estate', 'Education', 'Logistics', 'Professional Services', 'Media', 'Other'];

export const orgProfileSchema = z.object({
  name: z.string().trim().min(2, 'Company name is required').max(150),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
  phone: z.string().trim().max(40),
  industry: z.string().trim().max(100),
  website: z.string().trim().max(255),
  address: z.string().trim().max(500),
});

/** '' → null for optional text fields the API accepts as nullable. */
export const orgProfilePayload = (v: z.infer<typeof orgProfileSchema>) => ({
  name: v.name,
  email: v.email || null,
  phone: v.phone || null,
  industry: v.industry || null,
  website: v.website || null,
  address: v.address || null,
});


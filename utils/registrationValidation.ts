import { containsMarkup } from './plainTextInput';

export function registrationTextError(value: string, label: string, required = true, limit = 255): string {
  if (!value.trim()) return required ? `${label} is required.` : '';
  if (value.length > limit) return `${label} must be ${limit} characters or fewer.`;
  if (containsMarkup(value) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) return `Use plain text for ${label.toLowerCase()}.`;
  return '';
}

export type RegistrationServerError = { message: string; value: string };
export function registrationLocationError(address: string, latitude: number | null, longitude: number | null): string {
  const addressError = registrationTextError(address, 'Location', true, 500);
  if (addressError) return addressError;
  if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return 'Please pinpoint your location on the map.';
  return '';
}
const apiFields: Record<string, string> = {
  first_name: 'firstName', middle_name: 'middleName', last_name: 'lastName', age: 'age', gender: 'gender',
  phone: 'phone', address: 'location', location: 'location', latitude: 'location', longitude: 'location',
  detailed_address: 'detailedAddress', school_name: 'school', course: 'course', year_level: 'yearLevel',
  business_name: 'businessName', business_type: 'businessType', email: 'email', password: 'password', password_confirmation: 'confirmPassword',
};

/** Keep a server error attached to the rejected value until that field changes. */
export function registrationServerErrors<Field extends string>(raw: unknown, values: Record<Field, string>): Partial<Record<Field, RegistrationServerError>> {
  const result: Partial<Record<Field, RegistrationServerError>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [key, messages] of Object.entries(raw)) {
    const field = apiFields[key] as Field;
    const message = Array.isArray(messages) ? messages.find(value => typeof value === 'string') : typeof messages === 'string' ? messages : undefined;
    if (field && field in values && message && !result[field]) result[field] = { message, value: values[field] };
  }
  return result;
}

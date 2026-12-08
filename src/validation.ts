export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const validEmail = (value: string) => {
  const email = normalizeEmail(value);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};
export const normalizeDecimal = (value: string) => value.trim().replace(',', '.');
export const validPrice = (value: string, optional = false) => {
  const normalized = normalizeDecimal(value);
  return (optional && !normalized) || (/^(0|[1-9]\d{0,13})(\.\d{1,4})?$/.test(normalized) && /[1-9]/.test(normalized));
};
export const validProductName = (value: string) => !!value.trim() && value.trim().length <= 160;
export const validSheetPrice = (value: string) => !value.trim() || /^(0|[1-9]\d{0,13})(\.\d{1,4})?$/.test(normalizeDecimal(value));

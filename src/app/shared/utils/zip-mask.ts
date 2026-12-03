/** CEP no formato 00000-000, aceitando digitação parcial */
export function formatZipCode(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/** CEP para exibição: traço quando vazio */
export function formatZipCodeLabel(value: string | null | undefined): string {
  return formatZipCode(value) || '—';
}

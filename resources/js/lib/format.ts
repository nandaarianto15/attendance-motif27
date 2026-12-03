export function formatTime(value?: string | Date | null): string {
  if (!value) return '-';

  if (value instanceof Date) {
    return [
      String(value.getHours()).padStart(2, '0'),
      String(value.getMinutes()).padStart(2, '0'),
    ].join(':');
  }

  if (value.includes('T')) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return formatTime(date);
  }

  const match = /(?:^|[ T])(\d{2}):(\d{2})(?::\d{2})?/.exec(value);
  if (!match) return value;

  return `${match[1]}:${match[2]}`;
}

export function formatClockTime(value?: string | Date | null): string {
  if (!value) return '-';

  if (value instanceof Date) {
    return [
      String(value.getHours()).padStart(2, '0'),
      String(value.getMinutes()).padStart(2, '0'),
      String(value.getSeconds()).padStart(2, '0'),
    ].join(':');
  }

  if (value.includes('T')) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return formatClockTime(date);
  }

  const match = /(?:^|[ T])(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) return value;

  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  return `${date.toLocaleDateString('id-ID')} ${formatTime(date)}`;
}

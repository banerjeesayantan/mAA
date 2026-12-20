/** Languages offered when creating or editing a companion (MVP list; more arrive later). */
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'bn', label: 'বাংলা (Bengali)' },
] as const;

export const languageLabel = (code: string | null): string =>
  LANGUAGES.find((l) => l.code === code)?.label ?? code ?? 'Not set';

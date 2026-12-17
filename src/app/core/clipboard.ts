/** Public link respondents use to fill in a form. */
export function publicFormLink(formId: string): string {
  return `${window.location.origin}/form/${formId}`;
}

/** Copies text, resolving to false when the browser refuses (no permission, insecure origin). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

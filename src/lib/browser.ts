/** Small browser-only helpers (downloads, sound, notifications). Kept out of the pure modules. */

export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/** Show a system notification when allowed; returns false so callers can fall back to an in-app toast. */
export function showNotification(title: string, body: string): boolean {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon-512.png`, tag: `fitstreak-${title}` });
    return true;
  } catch {
    return false;
  }
}

export function readFileText(file: File, maxBytes = 5_000_000): Promise<string> {
  if (file.size > maxBytes) return Promise.reject(new Error(`File is too large (max ${Math.round(maxBytes / 1_000_000)} MB).`));
  return file.text();
}

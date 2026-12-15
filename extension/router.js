const endpoint = 'https://www.saiyamjain.in/api/ai';

export async function explain({ text, action }, signal) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'Select some text first.' };
  if (text.length > 120000) return { error: 'Select up to 120,000 characters at a time.' };
  try {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      signal, body: JSON.stringify({ project: 'margin', action, text })
    });
    if (response.status === 429) return { error: 'Too many requests. Wait a minute and try again.' };
    if (response.status === 413) return { error: 'Select a shorter passage.' };
    if (response.status === 504) return { error: 'The model took too long. Try again.' };
    if (response.ok) {
      const { answer } = await response.json();
      if (typeof answer === 'string' && answer.trim()) return { answer: answer.trim() };
    }
    return { error: 'Margin is temporarily unavailable. Try again shortly.' };
  } catch {
    return { error: signal.aborted ? 'The model took too long. Try again.' : 'Could not reach Margin. Check your connection and try again.' };
  }
}

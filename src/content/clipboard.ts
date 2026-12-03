/**
 * Put text on the clipboard. Call it straight from a key press.
 * It supplies the data to a `copy` command, which also works on plain http pages,
 * where `navigator.clipboard` does not exist.
 */
export async function copyText(text: string): Promise<boolean> {
  let written = false;
  const write = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    // Keep the page's own copy handlers from replacing the text.
    event.stopImmediatePropagation();
    written = true;
  };

  window.addEventListener('copy', write, true);
  const copied = document.execCommand('copy');
  window.removeEventListener('copy', write, true);
  if (copied && written) return true;

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

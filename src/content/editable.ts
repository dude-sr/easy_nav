// Input types the user types into. Date and time fields are included because they
// take typed digits once focused. Every other type (checkbox, radio, button, file,
// range, color, ...) keeps the normal click behaviour.
const TYPEABLE_INPUT_TYPES = new Set([
  'text', 'search', 'email', 'url', 'tel', 'password', 'number',
  'date', 'time', 'datetime-local', 'month', 'week',
]);

/** True when the element accepts typed text: a typeable input, a textarea, or a contenteditable region. */
export function isTextEditable(el: Element | null): boolean {
  if (el instanceof HTMLInputElement) {
    // `type` is normalised: a missing or unknown type attribute reads as "text".
    return TYPEABLE_INPUT_TYPES.has(el.type) && !el.disabled && !el.readOnly;
  }
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled && !el.readOnly;
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * The text field a hint on `el` should focus: `el` itself, or the single text field
 * inside it. Hints are deduplicated to the outermost interactive element, so a
 * focusable wrapper (e.g. a `tabindex` div around a search box) can hide its field.
 * Links and buttons are never treated as wrappers.
 */
export function findTextField(el: HTMLElement): HTMLElement | null {
  if (isTextEditable(el)) return el;
  if (el instanceof HTMLAnchorElement || el instanceof HTMLButtonElement) return null;

  const fields = Array.from(
    el.querySelectorAll<HTMLElement>('input, textarea, [contenteditable]')
  ).filter(isTextEditable);
  return fields.length === 1 ? fields[0] : null;
}

/**
 * Focus a text field and put the caret at the end of its content, ready for typing.
 * Returns false when the field could not take focus (for example, it is hidden).
 */
export function focusForTyping(field: HTMLElement): boolean {
  field.focus();
  if (document.activeElement !== field) return false;

  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    const end = field.value.length;
    try {
      field.setSelectionRange(end, end);
    } catch {
      // email, number and date inputs have no selection range; focus alone is enough.
    }
    return true;
  }

  // contenteditable: collapse the selection to the end of the content.
  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(field);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  return true;
}

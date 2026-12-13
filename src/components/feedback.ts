import { Check, CircleAlert, Info, TriangleAlert } from 'lucide';
import { setIconMessage } from './icon';

const icons = { success: Check, error: CircleAlert, info: Info, warning: TriangleAlert };

export function renderFeedback(target: HTMLElement, kind: keyof typeof icons, message: string) {
  target.dataset.feedback = kind;
  setIconMessage(target, icons[kind], message);
}

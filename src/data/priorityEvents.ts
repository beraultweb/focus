/** Raised when a fourth priority of a day was refused, here or by the server. */
export const priorityEvents = new EventTarget();

export function notifyPriorityLimit(): void {
  priorityEvents.dispatchEvent(new Event('limit'));
}

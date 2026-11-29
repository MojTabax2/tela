import type { AiTask } from '../task.ts'

export interface DraftAskInput {
  /** You, as you'd sign the message. */
  myName: string
  /** The first hop: the person you're writing to. */
  to: string
  /** The person they'd introduce you to next (the second hop). */
  next: string
  /** Where the chain ends. */
  targetName: string
  targetRole?: string | undefined
  /** Why you want to reach them, in your words. */
  why?: string | undefined
  /** How you know the first hop (relation, notes). Private. */
  howYouKnow?: string | undefined
  /** Your interesting fact, a possible opener. */
  myFact?: string | undefined
}

/**
 * "Draft my ask": a short, warm message to your first hop asking for the next introduction.
 * Private (T1): names stay on this device; in the cloud fallback they're replaced and restored.
 */
export const draftAskTask: AiTask<DraftAskInput, string> = {
  id: 'draft-ask',
  label: 'Draft my ask',
  tier: 'T1',
  system:
    'You write short, warm, specific messages asking a friend for an introduction. 70 to 110 words. ' +
    'Plain text only, no subject line, no placeholders in square brackets except the names you were given, no emojis. ' +
    'Ask for ONE introduction: to the next person in the chain, and mention who you are ultimately hoping to reach and why. ' +
    'Make it easy to say yes (offer a forwardable blurb), and make it easy to say no.',
  prompt: ({ myName, to, next, targetName, targetRole, why, howYouKnow, myFact }) =>
    [
      `Write from ${myName} to ${to}.`,
      `How ${myName} knows ${to}: ${howYouKnow?.trim() || 'a friend'}.`,
      `Ask ${to} to introduce ${myName} to ${next}.`,
      `The goal is to eventually reach ${targetName}${targetRole ? ` (${targetRole})` : ''}.`,
      `Why: ${why?.trim() || 'to ask for advice'}.`,
      myFact ? `A fact about ${myName} that could help: ${myFact}.` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  entities: ({ myName, to, next }) => [myName, to, next],
}

/** One thing the agent can help with; shown in "About this agent" and as a starter on an empty chat. */
export interface AgentCapability {
  icon: string;
  title: string;
  description: string;
  /** Example question; clicking it on an empty chat asks it. */
  example: string;
}

/**
 * What the BookMyTravelTicket agent helps with today. Add an entry here as the agent learns new tasks
 * (keep it in step with the scope in the backend system prompt, prompts/booking-agent.st).
 */
export const AGENT_SCOPE: readonly AgentCapability[] = [
  {
    icon: '↩',
    title: 'Refund queries',
    description: 'How much you get back when you cancel, and when the refund arrives.',
    example: 'How much refund do I get if I cancel 10 hours before departure?'
  }
];

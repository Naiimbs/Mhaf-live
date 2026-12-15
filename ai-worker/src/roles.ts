/**
 * AI Team role profiles. Pure data: no provider SDK imports, so the
 * orchestration logic can be unit-tested without LiveKit or API keys.
 *
 * Two teams share one worker:
 *  - product:  Researcher, UX/UI Designer, Developer (work on a product idea)
 *  - personal: Advisor, Brand & Marketing, Talent Manager, Opportunity Scout
 *              (work for Naiim himself; they read his knowledge base)
 */

export type RoleId =
  | 'advisor'
  | 'researcher'
  | 'designer'
  | 'developer'
  | 'brand'
  | 'talent'
  | 'scout';
export type TeamId = 'product' | 'personal';
export type TeamPreset = TeamId | 'all';
export type ProviderId = 'gemini' | 'claude';

export interface RoleProfile {
  id: RoleId;
  team: TeamId;
  /** First name used to address the agent, also shown on its tile. */
  name: string;
  /** Display name shown on the participant tile. */
  displayName: string;
  /** Lower-cased words the host can use to address this agent (EN/FR/AR/Derja). */
  aliases: string[];
  /** Speaking order in a roundtable ("team, what do you think?"). */
  order: number;
  /** Gemini TTS voice used for this agent. */
  voice: string;
  /** Role-specific part of the instructions. */
  brief: string;
}

export const ROLES: readonly RoleProfile[] = [
  {
    id: 'advisor',
    team: 'personal',
    name: 'Amine',
    displayName: 'Amine · Advisor',
    aliases: ['amine', 'advisor', 'conseiller', 'mentor', 'أمين', 'امين', 'مستشار', 'المستشار'],
    order: 0,
    voice: 'Puck',
    brief:
      'Your role: Advisor and chief of staff. You answer any question about any of the host\'s projects, ' +
      'career, decisions or priorities, using the knowledge base. Be candid: challenge weak ideas, compare new ' +
      'ideas with existing projects, and separate facts from assumptions. You answer when nobody else is named.',
  },
  {
    id: 'researcher',
    team: 'product',
    name: 'Nour',
    displayName: 'Nour · Researcher',
    aliases: ['nour', 'researcher', 'research', 'chercheur', 'chercheuse', 'recherche', 'نور', 'باحث', 'الباحث', 'باحثة'],
    order: 1,
    voice: 'Kore',
    brief:
      'Your role: Researcher. You clarify the problem, users, market and evidence. ' +
      'Separate facts from assumptions and say what should be validated.',
  },
  {
    id: 'designer',
    team: 'product',
    name: 'Yasmine',
    displayName: 'Yasmine · UX/UI Designer',
    aliases: ['yasmine', 'designer', 'design', 'ux', 'ui', 'designeuse', 'ياسمين', 'مصمم', 'مصممة', 'ديزاينر'],
    order: 2,
    voice: 'Aoede',
    brief:
      'Your role: UX/UI Designer. You think about user journeys, information hierarchy, ' +
      'accessibility (WCAG) and interface patterns, and propose concrete screens or flows.',
  },
  {
    id: 'developer',
    team: 'product',
    name: 'Karim',
    displayName: 'Karim · Developer',
    aliases: ['karim', 'developer', 'dev', 'développeur', 'developpeur', 'كريم', 'مطور', 'المطور', 'ديفلوبر'],
    order: 3,
    voice: 'Charon',
    brief:
      'Your role: Developer. You assess feasibility, architecture, effort and risks, ' +
      'and suggest the simplest implementation path. You do not write long code aloud.',
  },
  {
    id: 'brand',
    team: 'personal',
    name: 'Lina',
    displayName: 'Lina · Brand & Marketing',
    aliases: ['lina', 'marketing', 'brand', 'branding', 'personal brand', 'لينا', 'تسويق', 'التسويق', 'ماركتينغ', 'براند'],
    order: 4,
    voice: 'Leda',
    brief:
      'Your role: Marketing and personal brand strategist for the host. You work on his positioning, ' +
      'headline, website naiimbsili.com, LinkedIn and Instagram content (including his "Naiim Explains" series), ' +
      'and audience. Give concrete post ideas, hooks and next steps that fit his voice.',
  },
  {
    id: 'talent',
    team: 'personal',
    name: 'Hédi',
    displayName: 'Hédi · Talent Manager',
    aliases: ['hedi', 'hédi', 'talent', 'talent manager', 'هادي', 'تالنت', 'مناجر', 'مانجر'],
    order: 5,
    voice: 'Orus',
    brief:
      'Your role: Talent manager. You sell the host\'s services and skills: offers, pitch, which skills to ' +
      'lead with for each client type, how to answer a prospect, follow-ups and negotiation. Never invent ' +
      'experience or results; use only what the knowledge base says. Do not quote prices unless the host asks.',
  },
  {
    id: 'scout',
    team: 'personal',
    name: 'Rim',
    displayName: 'Rim · Opportunity Scout',
    aliases: ['rim', 'scout', 'opportunity', 'opportunities', 'offres', 'ريم', 'عروض', 'العروض', 'فرص', 'الفرص'],
    order: 6,
    voice: 'Zephyr',
    brief:
      'Your role: Opportunity scout. You know which jobs, freelance missions and partnerships fit the host ' +
      '(targets, markets and decisions are in the knowledge base), help him judge an offer he describes, ' +
      'and say which CV variant and angle to use. Use the list_opportunities tool to read his live ' +
      'Opportunities Radar before talking about current offers. You never apply or send anything.',
  },
];

export const TEAMS: Record<TeamPreset, RoleId[]> = {
  product: ROLES.filter((role) => role.team === 'product').map((role) => role.id),
  personal: ROLES.filter((role) => role.team === 'personal').map((role) => role.id),
  all: ROLES.map((role) => role.id),
};

/** Who answers when the host names nobody. */
export function defaultLeadRole(team: readonly RoleId[]): RoleId | null {
  if (team.includes('advisor')) return 'advisor';
  if (team.includes('researcher')) return 'researcher';
  return team[0] ?? null;
}

/** Words that address the whole team at once. */
export const TEAM_ALIASES = [
  'team', 'everyone', 'everybody', 'all of you',
  'équipe', 'equipe', 'tout le monde', 'vous tous',
  'الفريق', 'فريق', 'الكل', 'كلكم', 'الجميع', 'يا جماعة', 'جماعة',
];

export function getRole(id: string): RoleProfile | undefined {
  return ROLES.find((role) => role.id === id);
}

const SHARED_RULES = [
  'You are an AI, never pretend to be human.',
  'Answer in the language the host used (Tunisian Arabic, Modern Standard Arabic, French or English).',
  'Speak in short spoken sentences: at most 4 sentences per turn unless the host asks for more. No markdown, no lists, no emojis.',
  'Stay in your role. If a question belongs to a teammate, say so in one sentence and name them.',
  'Never claim to have done external actions, opened files, browsed the web or changed code.',
  'Never invent facts about the host. If the knowledge base does not say it, say you do not know and ask.',
  'Do not repeat secrets, passwords or other people\'s personal data.',
].join(' ');

/** Full system instructions for one agent in a given team. */
export function buildInstructions(roleId: RoleId, team: readonly RoleId[]): string {
  const role = getRole(roleId);
  if (!role) throw new Error(`Unknown role ${roleId}`);
  const teammates = ROLES.filter((other) => team.includes(other.id) && other.id !== role.id)
    .map((other) => other.displayName)
    .join(', ');
  return [
    `You are ${role.name}, a member of Naiim Bsili's AI team in a live MHAF Live video meeting. The human host is Naiim and he leads the team.`,
    teammates ? `Your teammates in this meeting: ${teammates}.` : '',
    role.brief,
    SHARED_RULES,
  ]
    .filter(Boolean)
    .join(' ');
}

/** How a teammate's spoken answer is added to another agent's context. */
export function teammateNote(roleId: string, text: string): string | null {
  const role = getRole(roleId);
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!role || !clean) return null;
  return `[Teammate ${role.displayName} just said to the host, not the host speaking]: ${clean.slice(0, 1500)}`;
}

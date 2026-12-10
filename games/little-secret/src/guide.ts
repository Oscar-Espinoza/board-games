import { m } from '@board-games/shared/messages';

type Entry = {
  id: string;
  title: () => string;
  info: () => string;
  frames: [() => string, () => string, () => string];
};

const entries: Entry[] = [
  {
    id: 'identity',
    title: m.ls_guide_identity,
    info: m.ls_guide_identity_info,
    frames: [
      m.ls_guide_identity_0,
      m.ls_guide_identity_1,
      m.ls_guide_identity_2,
    ],
  },
  {
    id: 'setup',
    title: m.ls_guide_setup,
    info: m.ls_guide_setup_info,
    frames: [m.ls_guide_setup_0, m.ls_guide_setup_1, m.ls_guide_setup_2],
  },
  {
    id: 'clues',
    title: m.ls_guide_clues,
    info: m.ls_guide_clues_info,
    frames: [m.ls_guide_clues_0, m.ls_guide_clues_1, m.ls_guide_clues_2],
  },
  {
    id: 'voting',
    title: m.ls_guide_voting,
    info: m.ls_guide_voting_info,
    frames: [m.ls_guide_voting_0, m.ls_guide_voting_1, m.ls_guide_voting_2],
  },
  {
    id: 'rps',
    title: m.ls_guide_rps,
    info: m.ls_guide_rps_info,
    frames: [m.ls_guide_rps_0, m.ls_guide_rps_1, m.ls_guide_rps_2],
  },
  {
    id: 'journalist',
    title: m.ls_guide_journalist,
    info: m.ls_guide_journalist_info,
    frames: [
      m.ls_guide_journalist_0,
      m.ls_guide_journalist_1,
      m.ls_guide_journalist_2,
    ],
  },
  {
    id: 'reactions',
    title: m.ls_guide_reactions,
    info: m.ls_guide_reactions_info,
    frames: [
      m.ls_guide_reactions_0,
      m.ls_guide_reactions_1,
      m.ls_guide_reactions_2,
    ],
  },
  {
    id: 'scoring',
    title: m.ls_guide_scoring,
    info: m.ls_guide_scoring_info,
    frames: [m.ls_guide_scoring_0, m.ls_guide_scoring_1, m.ls_guide_scoring_2],
  },
  {
    id: 'conventions',
    title: m.ls_guide_conventions,
    info: m.ls_guide_conventions_info,
    frames: [
      m.ls_guide_conventions_0,
      m.ls_guide_conventions_1,
      m.ls_guide_conventions_2,
    ],
  },
  {
    id: 'mime',
    title: m.ls_guide_mime,
    info: m.ls_guide_mime_info,
    frames: [m.ls_guide_mime_0, m.ls_guide_mime_1, m.ls_guide_mime_2],
  },
  {
    id: 'novice',
    title: m.ls_guide_novice,
    info: m.ls_guide_novice_info,
    frames: [m.ls_guide_novice_0, m.ls_guide_novice_1, m.ls_guide_novice_2],
  },
  {
    id: 'elder',
    title: m.ls_guide_elder,
    info: m.ls_guide_elder_info,
    frames: [m.ls_guide_elder_0, m.ls_guide_elder_1, m.ls_guide_elder_2],
  },
  {
    id: 'sage',
    title: m.ls_guide_sage,
    info: m.ls_guide_sage_info,
    frames: [m.ls_guide_sage_0, m.ls_guide_sage_1, m.ls_guide_sage_2],
  },
  {
    id: 'revenant',
    title: m.ls_guide_revenant,
    info: m.ls_guide_revenant_info,
    frames: [
      m.ls_guide_revenant_0,
      m.ls_guide_revenant_1,
      m.ls_guide_revenant_2,
    ],
  },
  {
    id: 'dictator',
    title: m.ls_guide_dictator,
    info: m.ls_guide_dictator_info,
    frames: [
      m.ls_guide_dictator_0,
      m.ls_guide_dictator_1,
      m.ls_guide_dictator_2,
    ],
  },
  {
    id: 'adept',
    title: m.ls_guide_adept,
    info: m.ls_guide_adept_info,
    frames: [m.ls_guide_adept_0, m.ls_guide_adept_1, m.ls_guide_adept_2],
  },
];

export default {
  title: m.ls_rules,
  chapters: entries.map(({ id, title, info, frames }) => ({
    id,
    title,
    lessons: [
      {
        id,
        title,
        explanation: info,
        frames,
        scene: id,
        values: ['1', '2', '3'] as [string, string, string],
      },
    ],
  })),
};

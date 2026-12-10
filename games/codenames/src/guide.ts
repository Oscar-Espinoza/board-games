import { m } from '@board-games/shared/messages';

type Entry = {
  id: string;
  title: () => string;
  info: () => string;
  frames: [() => string, () => string, () => string];
};

const entries: Entry[] = [
  {
    id: 'setup',
    title: m.cn_guide_setup,
    info: m.cn_guide_setup_info,
    frames: [m.cn_guide_setup_0, m.cn_guide_setup_1, m.cn_guide_setup_2],
  },
  {
    id: 'clues',
    title: m.cn_guide_clues,
    info: m.cn_guide_clues_info,
    frames: [m.cn_guide_clues_0, m.cn_guide_clues_1, m.cn_guide_clues_2],
  },
  {
    id: 'guess',
    title: m.cn_guide_guess,
    info: m.cn_guide_guess_info,
    frames: [m.cn_guide_guess_0, m.cn_guide_guess_1, m.cn_guide_guess_2],
  },
  {
    id: 'budget',
    title: m.cn_guide_budget,
    info: m.cn_guide_budget_info,
    frames: [m.cn_guide_budget_0, m.cn_guide_budget_1, m.cn_guide_budget_2],
  },
  {
    id: 'finish',
    title: m.cn_guide_finish,
    info: m.cn_guide_finish_info,
    frames: [m.cn_guide_finish_0, m.cn_guide_finish_1, m.cn_guide_finish_2],
  },
  {
    id: 'connection',
    title: m.cn_guide_connection,
    info: m.cn_guide_connection_info,
    frames: [
      m.cn_guide_connection_0,
      m.cn_guide_connection_1,
      m.cn_guide_connection_2,
    ],
  },
];

export default {
  title: m.cn_rules,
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

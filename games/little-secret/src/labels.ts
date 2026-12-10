import { m } from '@board-games/shared/messages';
import type { Phase, Power, Prompt, Result, Role, Symbol } from './types.js';

export const roleLabel: Record<Role, () => string> = {
  disciple: m.ls_disciple,
  infiltrator: m.ls_infiltrator,
  journalist: m.ls_journalist,
};

export const powerLabel: Record<Power, () => string> = {
  mime: m.ls_mime,
  novice: m.ls_novice,
  elder: m.ls_elder,
  sage: m.ls_sage,
  revenant: m.ls_revenant,
  dictator: m.ls_dictator,
  adept: m.ls_adept,
};

export const powerHint: Record<Power, () => string> = {
  mime: m.ls_mime_hint,
  novice: m.ls_novice_hint,
  elder: m.ls_elder_hint,
  sage: m.ls_sage_hint,
  revenant: m.ls_revenant_hint,
  dictator: m.ls_dictator_hint,
  adept: m.ls_adept_hint,
};

export const promptHint: Record<Prompt['kind'], () => string> = {
  sage: m.ls_sage_hint,
  journalist: m.ls_journalist_hint,
  revenant: m.ls_revenant_hint,
};

export const phaseLabelMap: Record<Phase, () => string> = {
  setup: m.ls_setup,
  volunteer: m.ls_volunteer,
  clues: m.ls_clues,
  debate: m.ls_debate,
  vote: m.ls_vote,
  tie: m.ls_tie,
  reactions: m.ls_reactions,
  missionResult: m.ls_missionResult,
  finished: m.ls_finished,
};

export const symbolLabel: Record<Symbol, () => string> = {
  rock: m.ls_rock,
  paper: m.ls_paper,
  scissors: m.ls_scissors,
};

export const reasonLabel: Record<Result['reason'], () => string> = {
  disciples: m.ls_reason_disciples,
  survivors: m.ls_reason_survivors,
  guess: m.ls_reason_guess,
};

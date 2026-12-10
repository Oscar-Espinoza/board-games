import {
  action_match_changed,
  action_stale,
  action_timeout,
  azul_changed,
  azul_error,
  carc_error,
  cn_error,
  cn_jev_error,
  domino_error,
  ls_error,
  sgp_disconnected,
  sgp_invalid,
  sgp_menu_invalid,
  sgp_stale,
  sgp_wait,
  storage_error,
} from '../paraglide/messages.js';
import type { Locale } from '../paraglide/runtime.js';

export type MessageFn = (
  // Paraglide messages with required placeholders are contravariant in `inputs`.
  inputs?: any,
  options?: { locale?: Locale },
) => string;

/** Scoped runtime message lookup that lets bundlers tree-shake unused games and guides. */
export function lookupMessage(
  table: Record<string, MessageFn | undefined>,
  key: string,
  inputs: Record<string, unknown> = {},
  locale?: Locale,
): string | undefined {
  const fn = table[key];
  return typeof fn === 'function'
    ? fn(inputs, locale ? { locale } : undefined)
    : undefined;
}

const errorMessages: Record<string, MessageFn> = {
  action_match_changed,
  action_stale,
  action_timeout,
  azul_changed,
  azul_error,
  carc_error,
  cn_error,
  cn_jev_error,
  domino_error,
  ls_error,
  sgp_disconnected,
  sgp_invalid,
  sgp_menu_invalid,
  sgp_stale,
  sgp_wait,
  storage_error,
};

/** Translate a known rule/transport error key; returns undefined for non-keys. */
export function errorMessage(key: string, locale?: Locale): string | undefined {
  return lookupMessage(errorMessages, key, {}, locale);
}

/** Rules reject with a message key; other text (transport, legacy rules) shows as is. */
export const errorText = (error: string, locale?: Locale) =>
  errorMessage(error, locale) ?? error;

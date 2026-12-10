<script lang="ts">
  import { m } from '@board-games/shared/messages';
  import { getLocale } from '@board-games/shared/runtime';
  import {
    practice,
    scenarios,
    type Scenario,
  } from '@board-games/little-secret/practice';
  import Practice from '$lib/practice/Practice.svelte';
  const scenarioLabels: Record<Scenario, () => string> = {
    basic: m.ls_scenario_basic,
    journalist: m.ls_scenario_journalist,
    powers: m.ls_scenario_powers,
    sage: m.ls_scenario_sage,
    rps: m.ls_scenario_rps,
    revenant: m.ls_scenario_revenant,
    nine: m.ls_scenario_nine,
    scores: m.ls_scenario_scores,
  };
</script>

<Practice
  boardReports
  game="little-secret"
  title={() => `Little Secret · ${m.ls_practice()}`}
  start={(scenario) => practice(scenario, getLocale() === 'es' ? 'es' : 'en')}
  {scenarios}
  label={(id) => scenarioLabels[id]()}
/>

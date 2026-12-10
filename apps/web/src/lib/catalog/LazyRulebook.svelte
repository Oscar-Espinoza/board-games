<script lang="ts">
  import { m } from '@board-games/shared/messages';
  import type { GameId } from './types';
  let { game }: { game: GameId } = $props();
</script>

{#await import('./Rulebook.svelte')}
  <h2 id="library-dialog-title">{m.library_rules()}</h2>
  <p role="status">{m.library_loading()}</p>
{:then { default: Rulebook }}
  <Rulebook {game} />
{/await}

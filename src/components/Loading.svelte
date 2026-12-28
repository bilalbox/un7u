<script lang="ts">
  /** Says that a page is on its way. Shows only when it takes long enough to be noticed. */
  import { ui } from '../ui';
</script>

<p role="status">{ui.loading}</p>

<style>
  p {
    margin-top: 0.75rem;
    color: var(--muted);
    animation: wait 0.2s ease-out 0.4s backwards;
  }
  @keyframes wait {
    from {
      opacity: 0;
    }
  }
</style>

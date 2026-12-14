<script lang="ts">
  let { message = 'Page not found' }: { message?: string } = $props();
</script>

<h1>{message}</h1>
<p><a href="#/">Back to the course map</a></p>

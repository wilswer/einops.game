<div class="about card">
  <h1>About</h1>
  <p>
    einops is a Python library for reading and writing tensor operations with a
    readable, Einstein-inspired notation. Instead of juggling transposes,
    reshapes and axis numbers, you name the axes and write what you want, like
    the line below. It works with NumPy, PyTorch, JAX, TensorFlow and more. This
    game teaches that notation through small puzzles.
  </p>
  <pre><code>{"rearrange(x, 'h w -> w h')"}</code></pre>
  <p>einops is by Alex Rogozhnikov (MIT license).</p>
  <p>Unofficial fan project, not affiliated with einops.</p>
  <p>
    <a
      href="https://github.com/arogozhnikov/einops"
      target="_blank"
      rel="noopener"
    >
      einops on GitHub
    </a>
    ·
    <a href="https://einops.rocks" target="_blank" rel="noopener">
      einops docs
    </a>
  </p>
  <p><a href="#/">Back to the course map</a></p>
</div>

<style>
  .about {
    max-width: 42rem;
    padding: 1.25rem 1.5rem 0.5rem;
  }
  pre {
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--page);
    font-size: 15px;
    overflow-x: auto;
  }
</style>

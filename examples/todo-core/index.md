<iframe
  src="./examples/todo-core/index.html"
  style="width:100%"
  frameborder="0"
  onload="const root = this.contentWindow.document.documentElement; new this.contentWindow.ResizeObserver(() => this.style.height = `${root.offsetHeight}px`).observe(root)"
></iframe>

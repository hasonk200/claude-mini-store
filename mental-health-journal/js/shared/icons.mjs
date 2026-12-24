// Line icons live once as <symbol>s at the top of index.html; this only points at them.
const icon = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export { icon };

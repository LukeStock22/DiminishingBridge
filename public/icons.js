const paths = {
  share: '<path d="M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5m0-5-5 5"/>',
  sliders: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4"/>',
  book: '<path d="M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14"/>',
  join: '<path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M3 12h13m-5-5 5 5-5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  x: '<path d="M6 6l12 12M6 18 18 6"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/>',
  trophy: '<path d="M7 3h10v6c0 8-10 8-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-4 1h8"/>',
  chart: '<path d="M3 18v3h3M3 14l6-6 4 4 8-8m-6 0h6v6M10 21h11"/>',
  activity: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  cards:
    '<rect x="9" y="3" width="12" height="16" rx="2" transform="rotate(10 15 11)"/><path d="M11 21l-5 1L2 7l5-1"/>',
  spade:
    '<path fill="currentColor" stroke="none" d="M12 1C9 6 2 9 2 14a5.5 5.5 0 0 0 9.3 4Q11 21 8 23h8q-3-2-3.3-5A5.5 5.5 0 0 0 22 14C22 9 15 6 12 1"/>',
  expand: '<path d="M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6"/>',
  cpu: '<rect x="3" y="7" width="18" height="14" rx="4"/><path d="M12 7V3H9m-1 10v2m8-2v2M1 13h2m18 0h2"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
  eye: '<path d="M2 12Q12-4 22 12 12 28 2 12z"/><circle cx="12" cy="12" r="3"/>',
  group:
    '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 5 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3q4 0 4 6"/>',
  edit: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2"/>',
}
export const icon = (key) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`

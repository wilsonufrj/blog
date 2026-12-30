const paths = {
  arrowUpRight: <><path d="M7 17 17 7"/><path d="M7 7h10v10"/></>,
  arrowRight: <><path d="M4 12h15"/><path d="m13 6 6 6-6 6"/></>,
  arrowLeft: <><path d="M20 12H5"/><path d="m11 6-6 6 6 6"/></>,
  arrowDown: <><path d="M12 4v15"/><path d="m6 13 6 6 6-6"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  link: <><path d="M10 13a4 4 0 0 0 6 .4l4-4a4 4 0 0 0-5.7-5.7l-2.2 2.2"/><path d="M14 11a4 4 0 0 0-6-.4l-4 4a4 4 0 0 0 5.7 5.7l2.2-2.2"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></>,
  numberedList: <><path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v5M4 14a1 1 0 1 1 2 0c0 1-2 2-2 4h2"/></>,
  quote: <><path d="M10 11H4c0-4 2-6 5-7M4 11v6h6v-6ZM20 11h-6c0-4 2-6 5-7m-5 7v6h6v-6Z"/></>,
  code: <><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/></>,
  undo: <><path d="M8 6 3 11l5 5M3 11h11a5 5 0 0 1 5 5"/></>,
  redo: <><path d="m16 6 5 5-5 5m5-5H10a5 5 0 0 0-5 5"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
  pencil: <><path d="m14 6 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15l-1 5Z"/></>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16"/>,
} as const

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

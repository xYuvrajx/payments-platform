const PATHS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  send: "M7 17 17 7M9 7h8v8",
  receive: "M17 7 7 17M15 17H7V9",
  plus: "M12 5v14M5 12h14",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  overview: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  payments: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  key: "M15 3a6 6 0 1 1-5.6 8.2L3 17.6V21h3.4v-2h2v-2h2l1.5-1.5A6 6 0 0 1 15 3zM16.5 7.5h.01",
  webhook: "M3 12h4l3-8 4 16 3-8h4",
  logout: "M15 4h4v16h-4M10 16l4-4-4-4M14 12H4",
  check: "M5 12.5 10 17.5 19 7",
  refresh: "M20 11a8 8 0 0 0-14.8-3.8L4 9M4 4v5h5M4 13a8 8 0 0 0 14.8 3.8L20 15M20 20v-5h-5",
  chevron: "m9 6 6 6-6 6",
  ask: "M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

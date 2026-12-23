const svg = (body: string, size = 22, box = 24) => `<svg viewBox="0 0 ${box} ${box}" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
const line = (d: string) => svg(`<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
const points = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, r = i % 2 ? 7.65 : 10; return `${(12 + Math.cos(a) * r).toFixed(2)},${(12 + Math.sin(a) * r).toFixed(2)}`; }).join(' ');

export const icon = {
  star: svg(`<polygon points="${points}"/>`),
  dot: svg('<circle cx="12" cy="12" r="6"/>'),
  swap: line('M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4'),
  clear: line('M7 7l10 10M17 7 7 17'),
  here: svg('<path fill-rule="evenodd" d="M12 2a1.2 1.2 0 0 1 1.2 1.2v1.2a7.7 7.7 0 0 1 6.4 6.4h1.2a1.2 1.2 0 0 1 0 2.4h-1.2a7.7 7.7 0 0 1-6.4 6.4v1.2a1.2 1.2 0 0 1-2.4 0v-1.2a7.7 7.7 0 0 1-6.4-6.4H3.200a1.2 1.2 0 0 1 0-2.4h1.200a7.700 7.700 0 0 1 6.400-6.400V3.200A1.200 1.200 0 0 1 12 2Zm0 4.700a5.300 5.300 0 1 0 0 10.600 5.300 5.300 0 0 0 0-10.600Zm0 2.600a2.700 2.700 0 1 1 0 5.400 2.700 2.700 0 0 1 0-5.400Z"/>'),
  info: svg('<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2.300a7.700 7.700 0 1 0 0 15.400 7.700 7.700 0 0 0 0-15.400ZM10.800 10.500h2.400V17h-2.400zM12 6.800a1.400 1.400 0 1 1 0 2.800 1.400 1.400 0 0 1 0-2.800Z"/>', 20),
  plus: line('M12 5v14M5 12h14'), minus: line('M5 12h14'),
  whole: line('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
  share: line('M12 15V4m0 0L8 8m4-4 4 4M5 13v6h14v-6'),
  // Line marks: a train seen from the front, a monorail on its beam, a bus.
  lrt: svg('<path d="M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-2.300 2.900L19.500 21h-2.700l-1.500-2.900H8.700L7.200 21H4.500l1.800-3.100A3 3 0 0 1 4 15V6a3 3 0 0 1 3-3Zm0 3v5h10V6H7Zm1 7.300a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600Zm8 0a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600Z"/>'),
  monorail: svg('<path d="M7.500 2h9A3.500 3.500 0 0 1 20 5.500V13a3 3 0 0 1-3 3h-2v6H9v-6H7a3 3 0 0 1-3-3V5.500A3.500 3.500 0 0 1 7.500 2ZM7 5.500V11h10V5.500H7Z"/>'),
  brt: svg('<path d="M6 3h12a2 2 0 0 1 2 2v12a2 2 0 0 1-1 1.700V21h-3v-2H8v2H5v-2.300A2 2 0 0 1 4 17V5a2 2 0 0 1 2-2Zm0 3.500V13h5V6.500H6Zm7 0V13h5V6.500h-5ZM7.500 15a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400Zm9 0a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400Z"/>'),
};

// Abstract covers for the README screenshots: flat shapes drawn here, no real game art or logos.
const PALETTES = [
  ["#1b1035", "#5b2a86", "#ff7a59", "#ffd07b"], ["#06283d", "#1363df", "#47b5ff", "#dff6ff"], ["#0b3d2e", "#1f8a70", "#bfdb38", "#fff3b0"],
  ["#3d0c11", "#d80032", "#f78ca2", "#f9dec9"], ["#1a1a2e", "#0f3460", "#e94560", "#f5d0c5"], ["#2b2d42", "#8d99ae", "#ef8354", "#fefae0"],
  ["#10002b", "#5a189a", "#c77dff", "#ffd6ff"], ["#073b4c", "#118ab2", "#06d6a0", "#ffd166"], ["#3a1f04", "#9c6644", "#e6b566", "#fff1d6"],
];
const W = 300;
const H = 400;

const hills = (c, y, amp, k) => `<path fill="${c}" d="M0 ${y} Q${75} ${y - amp} ${150} ${y - k} T${W} ${y - amp / 2} V${H} H0Z"/>`;

/** One composition per motif; each draws only circles, polygons and curves. */
const MOTIFS = [
  // moon over hills
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${a}"/><circle cx="205" cy="120" r="62" fill="${d}"/>${hills(b, 270, 60, 20)}${hills(c, 330, 40, 10)}`,
  // rays
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${b}"/>${Array.from({ length: 12 }, (_, i) => `<path fill="${i % 2 ? a : c}" d="M150 210 L${150 + 420 * Math.cos((i * Math.PI) / 6)} ${210 + 420 * Math.sin((i * Math.PI) / 6)} L${150 + 420 * Math.cos(((i + 1) * Math.PI) / 6)} ${210 + 420 * Math.sin(((i + 1) * Math.PI) / 6)}Z"/>`).join("")}<circle cx="150" cy="210" r="58" fill="${d}"/>`,
  // towers
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${a}"/><circle cx="80" cy="95" r="34" fill="${d}"/>${[60, 130, 95, 180, 110, 150].map((h, i) => `<rect x="${i * 50}" y="${330 - h}" width="46" height="${h + 80}" fill="${i % 2 ? b : c}"/>`).join("")}`,
  // concentric rings
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${a}"/>${[170, 132, 94, 56, 22].map((r, i) => `<circle cx="150" cy="190" r="${r}" fill="${[b, a, c, a, d][i]}"/>`).join("")}`,
  // diagonal track
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${b}"/><path fill="${a}" d="M0 400 L190 0 H300 L200 400Z"/>${[330, 240, 160, 90].map((y, i) => `<rect x="${108 + i * 32}" y="${y}" width="${16 - i * 2}" height="${44 - i * 7}" fill="${d}" transform="rotate(20 ${108 + i * 32} ${y})"/>`).join("")}<circle cx="70" cy="90" r="40" fill="${c}"/>`,
  // peaks
  ([a, b, c, d]) => `<rect width="${W}" height="${H}" fill="${c}"/><path fill="${b}" d="M-20 340 L90 130 L190 340Z"/><path fill="${a}" d="M100 340 L215 90 L330 340Z"/><path fill="${d}" d="M185 155 L215 90 L245 155 L224 142 L212 160 L202 144Z"/><rect y="336" width="${W}" height="64" fill="${a}"/>`,
];

/** The app only accepts https covers: `shoot.mjs` answers this address with `coverSvg`, so nothing leaves the machine. */
export const COVER_HOST = "https://covers.invalid/";
export const coverUrl = (index) => `${COVER_HOST}${index}.svg`;

/** `index` picks palette and motif, so a cover never changes between runs. */
export function coverSvg(title, index) {
  const palette = PALETTES[index % PALETTES.length];
  const words = title.split(" ");
  const text = words.map((w, i) => `<text x="22" y="${H - 28 - (words.length - 1 - i) * 38}" font-family="Bricolage Grotesque Variable, sans-serif" font-weight="800" font-size="38" fill="#fff">${w}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}"><defs><linearGradient id="s" x2="0" y2="1"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-opacity=".78"/></linearGradient></defs>${MOTIFS[index % MOTIFS.length](palette)}<rect width="${W}" height="${H}" fill="url(#s)"/>${text}</svg>`;
}

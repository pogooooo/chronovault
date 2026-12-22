// Small two-ink postage illustrations. Each print has the same paper grain.
const sharp = require('sharp');
let seed = 1;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const palettes = [
  ['#f5dfb1', '#ac3824', '#363f35', '#e46842'],
  ['#c6d4d2', '#567694', '#203e5d', '#fff1d7'],
  ['#fbd290', '#b34e2c', '#15485d', '#4d8592'],
  ['#cacba0', '#5f8058', '#173f3c', '#efbc61'],
];
function pine(x, y, s, col) {
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    s +
    ')" fill="' +
    col +
    '"><path d="M-1 0L0 -50L1 0Z"/>' +
    repeat(14, (i) => {
      const h = -50 + i * 3,
        w = 2 + i * 0.63;
      return (
        '<path d="M0 ' + h + 'l' + w + ' ' + (w * 0.64 + rand() * 2) + ' -' + w + ' -1 -' + w + ' 1Z"/>'
      );
    }) +
    '</g>'
  );
}
function petals(x, y, s, angle, a, b) {
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    angle +
    ') scale(' +
    s +
    ')">' +
    repeat(
      5,
      (i) =>
        '<path transform="rotate(' +
        i * 72 +
        ')" d="M0 1Q-11 -4 -10 -14Q-8 -19 -4 -17Q-1 -20 3 -17Q10 -18 11 -12Q9 -4 0 1" fill="' +
        (i % 2 ? a : b) +
        '" stroke="' +
        a +
        '" stroke-width=".4"/>',
    ) +
    '<circle r="4.2" fill="#492920"/>' +
    repeat(
      12,
      (i) =>
        '<circle cx="' +
        4.5 * Math.sin(i * 0.524) +
        '" cy="' +
        4.5 * Math.cos(i * 0.524) +
        '" fill="#f6bb55" r=".6"/>',
    ) +
    '</g>'
  );
}
function print(n) {
  const [paper, ink, dark, accent] = palettes[n];
  const sun = (x, y, r, col) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>';
  const shape = (d, col = dark) => '<path d="' + d + '" fill="' + col + '"/>';
  const line = (d, col = dark, w = 1) =>
    '<path d="' + d + '" stroke="' + col + '" stroke-width="' + w + '" fill="none"/>';
  const birds = (x, y) =>
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ')">' +
    line('M0 0Q4 -2 7 2Q9 -2 14 -3M16 5Q19 4 21 6Q23 4 25 4', dark, 1.4) +
    '</g>';
  let pic;
  if (n === 0)
    pic =
      repeat(23, (i) => {
        const x = rand() * 93,
          y = 66 + rand() * 30;
        return (
          '<g transform="translate(' +
          x +
          ' ' +
          y +
          ') rotate(' +
          (rand() * 60 - 30) +
          ')">' +
          shape('M0 27Q-5 0 0 -17Q5 0 0 27', i % 3 === 0 ? '#849268' : dark) +
          '</g>'
        );
      }) +
      line('M55 105Q40 62 59 31M47 103Q39 75 19 54M59 106Q49 69 80 64M69 106Q78 66 89 44', dark, 2.2) +
      shape(
        'M50 72Q28 79 28 56Q46 57 50 72M51 62Q73 61 78 41Q56 43 51 62M42 83Q33 68 9 74Q24 86 42 83M66 90Q67 76 87 80Q75 91 66 90',
      ) +
      petals(55, 29, 1.26, 18, ink, accent) +
      petals(21, 54, 0.84, 11, ink, accent) +
      petals(76, 68, 0.7, 26, ink, accent) +
      petals(85, 45, 0.35, 0, ink, accent);
  if (n === 1)
    pic =
      sun(74, 19, 11, accent) +
      shape('M0 58L19 36L30 40L53 12L75 38L79 35L96 52V105H0Z', ink) +
      shape('M19 36L30 40L53 12L75 38L59 32L54 42L49 30L37 48L31 43L14 46Z', accent) +
      shape('M53 12L55 27L64 33L61 26L73 38L89 54L76 53Z', dark) +
      shape('M0 57L31 40L57 65L96 47V100H0Z', accent) +
      shape('M0 67L28 57L58 70L96 58V102H0Z', ink) +
      repeat(25, (i) => pine(i * 4, 89 + Math.sin(i * 0.34) * 13, rand() * 0.54 + 0.12, dark)) +
      shape('M0 70Q33 73 56 85L96 64V106H0Z', dark) +
      pine(13, 88, 1.37, dark) +
      pine(24, 87, 0.82, dark) +
      pine(84, 85, 0.88, dark) +
      shape('M0 84Q23 78 55 90Q77 80 96 82V105H0Z', accent) +
      repeat(90, () => sun(rand() * 96, rand() * 89, 0.42 + rand() * 0.53, accent));
  if (n === 2)
    pic =
      sun(60, 34, 19, '#d75c2c') +
      birds(14, 24) +
      shape('M0 55L24 44L32 47L48 42L72 55L96 45V68H0Z', accent) +
      shape('M0 49L31 56L46 59L96 54V105H0Z') +
      repeat(56, () => {
        const x = rand() * 95;
        return line(
          'M' + x + ' ' + (59 + rand() * 38) + 'h' + (2 + rand() * 25),
          rand() > 0.5 ? paper : accent,
          0.6,
        );
      }) +
      shape('M17 72L70 71L59 80H28Z', ink) +
      shape('M23 68L51 23L51 68Z M54 35L68 67H54Z', '#fff4d2') +
      line('M53 21V72', dark, 1.6) +
      shape('M53 21L38 24L53 27Z', ink);
  if (n === 3)
    pic =
      sun(51, 30, 19, accent) +
      birds(31, 21) +
      shape('M0 49L26 34L47 47L71 33L96 41V105H0Z', ink) +
      shape('M0 38L62 69L96 49V104H0Z') +
      shape('M35 63Q88 62 96 46L96 102H0V85Z', '#e0d9ac') +
      shape('M58 66Q82 72 44 77Q15 80 57 102H72Q32 82 54 79Q87 69 58 66', ink) +
      repeat(12, (i) => pine(i * 3, 92 - i, rand() * 0.72 + 0.31, dark)) +
      pine(7, 90, 1.73, dark) +
      pine(85, 85, 1.19, dark) +
      repeat(9, (i) => pine(69 + i * 4, 98, 0.43 + rand() * 0.44, dark));
  const printed =
    '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="448" viewBox="0 0 96 112"><rect width="96" height="112" fill="' +
    paper +
    '"/>' +
    pic +
    '<rect x="0" y="92" width="96" height="20" fill="' +
    (n === 0 ? ink : dark) +
    '"/><text x="7" y="106" font-family="Georgia, serif" font-size="10" letter-spacing="1.5" fill="#fff4d9">C V</text><path d="M29 102h37" stroke="#fff4d9" stroke-width=".7"/><text x="73" y="106" fill="#fff4d9" font-family="Georgia, serif" font-size="12">0' +
    (n + 1) +
    '</text><rect x="3" y="3" width="90" height="86" stroke="#fff6db" stroke-width=".9" fill="none"/></svg>';
  return printed;
}
async function run() {
  for (let n = 0; n < 4; n++) {
    const { data, info } = await sharp(Buffer.from(print(n)))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 3) {
      const a = rand() > 0.987 ? 0.42 : 0,
        d = (rand() - 0.5) * 51;
      for (let j = i; j < i + 3; j++)
        data[j] = Math.min(255, Math.max(0, data[j] * (1 - a) + a * 237 + d));
    }
    await sharp(data, { raw: info })
      .webp({ quality: 87 })
      .toFile('public/stamp-' + n + '.webp');
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

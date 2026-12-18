// Curated starter patterns, community marketplace preview listings, and procedural sample images
// for the Image -> Crochet Chart converter.

import { STITCH_BY_CODE } from './stitches.js';

function parseColorGrid(rows, map) {
  const height = rows.length;
  const width = rows[0].length;
  const grid = new Array(width * height).fill(0);
  for (let y = 0; y < height; y++) {
    const line = rows[y];
    for (let x = 0; x < width; x++) {
      const ch = line[x] ?? '.';
      grid[y * width + x] = map[ch] ?? 0;
    }
  }
  return { width, height, grid };
}

function parseStitchGrid(rows, map, fallback = 0) {
  const height = rows.length;
  const width = rows[0].length;
  const grid = new Array(width * height).fill(fallback);
  for (let y = 0; y < height; y++) {
    const line = rows[y];
    for (let x = 0; x < width; x++) {
      const ch = line[x];
      grid[y * width + x] = ch && map[ch] !== undefined ? map[ch] : fallback;
    }
  }
  return grid;
}

function solidStitches(len, code = 'SC') {
  const idx = STITCH_BY_CODE[code]?.index ?? 0;
  return new Array(len).fill(idx);
}

const nowMinus = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

export function createStarterPatterns() {
  // 1. Terracotta Folk Heart (22 x 22) — crisp default canvas on first open
  const heartClean = parseColorGrid([
    '......................',
    '.SSS..............SSS.',
    '.S.S..S...SS...S..S.S.',
    '.SS................SS.',
    '......................',
    '.....TTTT....TTTT.....',
    '.S..TTBBTT..TTTTTT..S.',
    '...TBBBTTTTTTTTTTRT...',
    '...TBBTTTTTTTTTTTRT...',
    '...TBTTTTTTTTTTTTRT...',
    '.S.TTTTTTTTTTTTTTRT.S.',
    '.S..TTTTTTTTTTTTTR..S.',
    '.....TTTTTTTTTTTR.....',
    '......TTTTTTTTTR......',
    '.......TTTTTTTR.......',
    '.S......TTTTTR......S.',
    '.........TTTR.........',
    '..........TT..........',
    '.SS................SS.',
    '.S.S..S...SS...S..S.S.',
    '.SSS..............SSS.',
    '......................',
  ], { '.': 0, T: 1, R: 2, B: 3, S: 4 });

  // 2. Botanical Tulip Coaster (20 x 24)
  const tulip = parseColorGrid([
    '....................',
    '....................',
    '.....T...TT...T.....',
    '....TTT.TTTT.TTT....',
    '....TBBTTTTTTBRT....',
    '...TTBBTTTTTTBRTT...',
    '...TTBTTTTTTTTBRT...',
    '...TTBTTTTTTTTBRT...',
    '...TTTTTTTTTTTTRT...',
    '....TTTTTTTTTTRT....',
    '.....TTTTTTTTTT.....',
    '......TTTTTTRT......',
    '........FFFF........',
    '.........FF.........',
    '....ss...FF...ss....',
    '...sSSs..FF..sSSs...',
    '...sSSFs.FF.sFSSs...',
    '....sSFS.FF.SFSs....',
    '.....sFFsFFsFFs.....',
    '......sFFFFFFs......',
    '.......sFFFFs.......',
    '.........FF.........',
    '....................',
    '....................',
  ], { '.': 0, s: 1, S: 1, F: 2, T: 3, B: 4, R: 5 });

  // 3. Midnight Starburst Square (21 x 21)
  const star = parseColorGrid([
    '.....................',
    '.CCCCCCCCCCCCCCCCCCC.',
    '.C.................C.',
    '.C..T.....G.....T..C.',
    '.C...T....G....T...C.',
    '.C....T..GGG..T....C.',
    '.C.....C.GGG.C.....C.',
    '.C......CGGGC......C.',
    '.C.....GCGGGCG.....C.',
    '.C...GGGGTTTGGGG...C.',
    '.C.GGGGGTTCTTGGGGG.C.',
    '.C...GGGGTTTGGGG...C.',
    '.C.....GCGGGCG.....C.',
    '.C......CGGGC......C.',
    '.C.....C.GGG.C.....C.',
    '.C....T..GGG..T....C.',
    '.C...T....G....T...C.',
    '.C..T.....G.....T..C.',
    '.C.................C.',
    '.CCCCCCCCCCCCCCCCCCC.',
    '.....................',
  ], { '.': 0, C: 1, G: 2, T: 3 });

  // 4. Lace Chevron Stitch Sampler (17 x 12) — mixes real CYC crochet stitch symbols
  const laceColors = parseColorGrid([
    'SSSSSSSSSSSSSSSSS',
    'EEEEEEEEEEEEEEEEE',
    '.................',
    'TTTTTTTTTTTTTTTTT',
    '.................',
    'EEEEEEEEEEEEEEEEE',
    'SSSSSSSSSSSSSSSSS',
    '.................',
    'TTTTTTTTTTTTTTTTT',
    '.................',
    'EEEEEEEEEEEEEEEEE',
    'SSSSSSSSSSSSSSSSS',
  ], { '.': 0, E: 1, S: 2, T: 3 });

  const sMap = {
    x: STITCH_BY_CODE.SC.index,
    h: STITCH_BY_CODE.HDC.index,
    d: STITCH_BY_CODE.DC.index,
    o: STITCH_BY_CODE.CH.index,
    '.': STITCH_BY_CODE.SL.index,
    v: STITCH_BY_CODE.INC.index,
    '^': STITCH_BY_CODE.DEC.index,
  };
  const laceStitches = parseStitchGrid([
    'xxxxxxxxxxxxxxxxx',
    'dhdohddhdohddhdoh',
    'xoxoxoxoxoxoxoxox',
    'dhxvhx^hxvhx^hxhd',
    'xoxoxoxoxoxoxoxox',
    'd.hd.hd.hd.hd.hd.',
    'xxxxxxxxxxxxxxxxx',
    'ooodooodooodooodo',
    'dhxvhx^hxvhx^hxhd',
    'xoxoxoxoxoxoxoxox',
    'dhdhdhdhdhdhdhdhd',
    'ooooooooooooooooo',
  ], sMap, 0);

  return [
    {
      id: 'pat_folk_heart',
      title: 'Terracotta Folk Heart',
      description: 'Cozy Scandinavian-inspired tapestry square with a shaded terracotta heart and dotted sage border. Great for pillow fronts, coasters, or patchwork blankets.',
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: heartClean.width,
      height: heartClean.height,
      gaugeRatio: 1.0,
      palette: [
        { name: 'Oatmeal',    hex: '#F6F0E6', symbol: ' ' },
        { name: 'Terracotta', hex: '#C65B3F', symbol: '●' },
        { name: 'Rust Clay',  hex: '#943B26', symbol: '▲' },
        { name: 'Blush Rose', hex: '#E8B0A2', symbol: '◆' },
        { name: 'Sage Leaf',  hex: '#6E8F76', symbol: '■' },
      ],
      colorGrid: heartClean.grid,
      stitchGrid: solidStitches(heartClean.grid.length, 'SC'),
      visibility: 'unlisted',
      shareToken: 'heart22demo',
      author: 'Your Studio',
      marketplace: null,
      updatedAt: nowMinus(1),
    },
    {
      id: 'pat_tulip_coaster',
      title: 'Botanical Tulip Coaster',
      description: 'Minimalist spring tulip worked in flat tapestry single crochet. Quick 45-minute scrap-yarn project with crisp color-block chart and row-by-row written instructions.',
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: tulip.width,
      height: tulip.height,
      gaugeRatio: 0.9,
      palette: [
        { name: 'Warm Cream',  hex: '#F4ECDD', symbol: ' ' },
        { name: 'Sage Leaf',   hex: '#6E8F76', symbol: '▲' },
        { name: 'Forest Pine', hex: '#345443', symbol: '■' },
        { name: 'Terracotta',  hex: '#C65B3F', symbol: '●' },
        { name: 'Blush Rose',  hex: '#E6A89B', symbol: '◆' },
        { name: 'Rust Clay',   hex: '#9A3D28', symbol: '★' },
      ],
      colorGrid: tulip.grid,
      stitchGrid: solidStitches(tulip.grid.length, 'SC'),
      visibility: 'public',
      shareToken: 'tulip20x24',
      author: 'Your Studio',
      marketplace: {
        listed: true,
        priceUsd: 5.50,
        category: 'Home Decor',
        skillLevel: 'Beginner',
        previewRows: 3,
        rating: 4.9,
        salesCount: 18,
        description: 'Minimalist spring tulip worked in flat tapestry single crochet. Includes color chart, B&W symbol chart, yarn yardage, and full written rows.',
      },
      updatedAt: nowMinus(14),
    },
    {
      id: 'pat_starburst',
      title: 'Midnight Starburst Square',
      description: 'Bold 8-point celestial motif framed inside a crisp cream border. Repeat 4×4 for a striking heirloom throw blanket.',
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: star.width,
      height: star.height,
      gaugeRatio: 1.0,
      palette: [
        { name: 'Midnight',   hex: '#22314A', symbol: ' ' },
        { name: 'Warm Cream', hex: '#F3EAD8', symbol: '●' },
        { name: 'Honey Gold', hex: '#E4B853', symbol: '★' },
        { name: 'Terracotta', hex: '#C65B3F', symbol: '◆' },
      ],
      colorGrid: star.grid,
      stitchGrid: solidStitches(star.grid.length, 'SC'),
      visibility: 'private',
      shareToken: 'star21sq',
      author: 'Your Studio',
      marketplace: null,
      updatedAt: nowMinus(38),
    },
    {
      id: 'pat_lace_sampler',
      title: 'Textured Stripe Stitch Sampler',
      description: 'Demonstrates mixed CYC crochet stitch symbols (CH, SC, HDC, DC, SL, INC, DEC) with accurate 1:1.25 stitch height scaling and symbol-aware written instructions.',
      craftType: 'standard',
      workingDirection: 'flat',
      width: laceColors.width,
      height: laceColors.height,
      gaugeRatio: 1.25,
      palette: [
        { name: 'Oatmeal',    hex: '#F6F0E6', symbol: ' ' },
        { name: 'Eucalyptus', hex: '#C7D8CD', symbol: '▲' },
        { name: 'Sage Leaf',  hex: '#89A991', symbol: '■' },
        { name: 'Blush Rose', hex: '#E9B9AD', symbol: '●' },
      ],
      colorGrid: laceColors.grid,
      stitchGrid: laceStitches,
      visibility: 'private',
      shareToken: 'lace17x12',
      author: 'Your Studio',
      marketplace: null,
      updatedAt: nowMinus(72),
    },
  ];
}

export function createCommunityListings() {
  // 1. Geometric Kente Cushion (21 x 21)
  const kente = parseColorGrid([
    'GGGGGGGGGGGGGGGGGGGGG',
    'G.R.R.G.F.F.F.G.R.R.G',
    'GGGGGGGGGGGGGGGGGGGGG',
    'F.G.R.C.R.G.R.C.R.G.F',
    'F.R.C.G.C.R.C.G.C.R.F',
    'F.G.R.C.R.G.R.C.R.G.F',
    'GGGGGGGGGGGGGGGGGGGGG',
    'R.R.G.F.F.C.F.F.G.R.R',
    'R.G.F.C.G.G.G.C.F.G.R',
    'G.F.C.G.R.C.R.G.C.F.G',
    'F.C.G.R.C.G.C.R.G.C.F',
    'G.F.C.G.R.C.R.G.C.F.G',
    'R.G.F.C.G.G.G.C.F.G.R',
    'R.R.G.F.F.C.F.F.G.R.R',
    'GGGGGGGGGGGGGGGGGGGGG',
    'F.G.R.C.R.G.R.C.R.G.F',
    'F.R.C.G.C.R.C.G.C.R.F',
    'F.G.R.C.R.G.R.C.R.G.F',
    'GGGGGGGGGGGGGGGGGGGGG',
    'G.R.R.G.F.F.F.G.R.R.G',
    'GGGGGGGGGGGGGGGGGGGGG',
  ], { '.': 0, G: 1, R: 2, F: 3, C: 4 });

  // 2. Crescent Moon Wall Hanging (20 x 24)
  const moon = parseColorGrid([
    '....................',
    '..W............W....',
    '.......W............',
    '..............W.....',
    '........GGGG........',
    '......GGGGGGGG......',
    '.....GGGGG...W......',
    '....GGGGG...........',
    '...GGGGG......W.....',
    '...GGGG.............',
    '...GGGG....W........',
    '...GGGG.............',
    '...GGGGG............',
    '....GGGGG......W....',
    '.....GGGGG..........',
    '......GGGGGGGG......',
    '........GGGG........',
    '....................',
    '..DDDD........DDDD..',
    '.DDDDDD......DDDDDD.',
    'DDDDDDDD....DDDDDDDD',
    'DDDDDDDDDDDDDDDDDDDD',
    'DDDDDDDDDDDDDDDDDDDD',
    'DDDDDDDDDDDDDDDDDDDD',
  ], { '.': 0, D: 1, G: 2, W: 3 });

  // 3. Botanical Monstera Tote Panel (22 x 22)
  const leaf = parseColorGrid([
    '......................',
    '......................',
    '.........FFFF.........',
    '.......FFSSSSFF.......',
    '......FSSSFSSSSF......',
    '.....FSSSSFSSSSSF.....',
    '....FSS..SF..SSSSF....',
    '....FSSSSSFSSSSSSF....',
    '...FSSSSSSFSSSSSSSF...',
    '...FS...SSFSS...SSF...',
    '...FSSSSSSFSSSSSSSF...',
    '...FSSSSSSFSSSSSSSF...',
    '....FS..SSFSS..SSF....',
    '....FSSSSSFSSSSSSF....',
    '.....FSSSSFSSSSSF.....',
    '......FFSSFSSFFF......',
    '........FFFFF.........',
    '..........FF..........',
    '..........FF..........',
    '.........FFF..........',
    '......................',
    '......................',
  ], { '.': 0, S: 1, F: 2 });

  // 4. Retro Checkered Mug Rug (20 x 14)
  const checker = parseColorGrid([
    'EEEEEEEEEEEEEEEEEEEE',
    'ETTT...BBBTTT...BBBE',
    'ETTT...BBBTTT...BBBE',
    'ETTT...BBBTTT...BBBE',
    'E...BBBTTT...BBBTTTE',
    'E...BBBTTT...BBBTTTE',
    'E...BBBTTT...BBBTTTE',
    'EBBBTTT...BBBTTT...E',
    'EBBBTTT...BBBTTT...E',
    'EBBBTTT...BBBTTT...E',
    'ETTT...BBBTTT...BBBE',
    'ETTT...BBBTTT...BBBE',
    'ETTT...BBBTTT...BBBE',
    'EEEEEEEEEEEEEEEEEEEE',
  ], { '.': 0, T: 1, B: 2, E: 3 });

  return [
    {
      id: 'mkt_kente',
      title: 'Heritage Diamond Cushion',
      author: 'Amara Okafor',
      authorHandle: '@amaraloops',
      rating: 4.9,
      salesCount: 142,
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: kente.width,
      height: kente.height,
      gaugeRatio: 1.0,
      palette: [
        { name: 'Charcoal',   hex: '#252321', symbol: ' ' },
        { name: 'Mustard',    hex: '#DCA132', symbol: '●' },
        { name: 'Terracotta', hex: '#BE4A31', symbol: '▲' },
        { name: 'Forest Pine',hex: '#2E5A44', symbol: '■' },
        { name: 'Warm Cream', hex: '#F4EBD9', symbol: '◆' },
      ],
      colorGrid: kente.grid,
      stitchGrid: solidStitches(kente.grid.length, 'SC'),
      marketplace: {
        listed: true,
        priceUsd: 8.00,
        category: 'Home Decor',
        skillLevel: 'Intermediate',
        previewRows: 3,
        description: 'Vibrant West-African-inspired woven tapestry panel sized for modular 18-inch throw cushions or accent tote panels. Includes PDF chart, symbol key, and written rows.',
      },
      updatedAt: nowMinus(120),
    },
    {
      id: 'mkt_moon',
      title: 'Crescent Over Hills Hanging',
      author: 'Nora Lindholm',
      authorHandle: '@nordicknot',
      rating: 4.8,
      salesCount: 89,
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: moon.width,
      height: moon.height,
      gaugeRatio: 0.9,
      palette: [
        { name: 'Midnight',   hex: '#1F2C43', symbol: ' ' },
        { name: 'Denim Blue', hex: '#4B6B8A', symbol: '▲' },
        { name: 'Honey Gold', hex: '#E8BE5E', symbol: '●' },
        { name: 'Soft White', hex: '#F9F6EE', symbol: '★' },
      ],
      colorGrid: moon.grid,
      stitchGrid: solidStitches(moon.grid.length, 'SC'),
      marketplace: {
        listed: true,
        priceUsd: 6.50,
        category: 'Wall Hangings',
        skillLevel: 'Beginner',
        previewRows: 3,
        description: 'Dreamy nursery or studio wall tapestry featuring a crescent moon above layered indigo hills. Works beautifully with worsted cotton yarn and a wooden dowel.',
      },
      updatedAt: nowMinus(210),
    },
    {
      id: 'mkt_leaf',
      title: 'Monstera Leaf Tote Panel',
      author: 'Maya Alvarez',
      authorHandle: '@mayacrafts',
      rating: 5.0,
      salesCount: 214,
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: leaf.width,
      height: leaf.height,
      gaugeRatio: 1.0,
      palette: [
        { name: 'Oatmeal',     hex: '#F6F0E6', symbol: ' ' },
        { name: 'Sage Leaf',   hex: '#6E8F76', symbol: '●' },
        { name: 'Forest Pine', hex: '#2F4F3E', symbol: '■' },
      ],
      colorGrid: leaf.grid,
      stitchGrid: solidStitches(leaf.grid.length, 'SC'),
      marketplace: {
        listed: true,
        priceUsd: 7.00,
        category: 'Bags & Totes',
        skillLevel: 'Beginner',
        previewRows: 4,
        description: 'Clean 3-color botanical monstera graph perfect for market totes or zippered pouches. Minimal yarn floats make it ideal for first-time tapestry crocheters.',
      },
      updatedAt: nowMinus(310),
    },
    {
      id: 'mkt_checker',
      title: 'Retro Checkered Mug Rug',
      author: 'Hannah Brooks',
      authorHandle: '@brooksyarn',
      rating: 4.7,
      salesCount: 63,
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: checker.width,
      height: checker.height,
      gaugeRatio: 0.9,
      palette: [
        { name: 'Warm Cream', hex: '#F5EDE0', symbol: ' ' },
        { name: 'Terracotta', hex: '#C65B3F', symbol: '●' },
        { name: 'Blush Rose', hex: '#E6A89B', symbol: '▲' },
        { name: 'Espresso',   hex: '#3A2B24', symbol: '■' },
      ],
      colorGrid: checker.grid,
      stitchGrid: solidStitches(checker.grid.length, 'SC'),
      marketplace: {
        listed: true,
        priceUsd: 3.50,
        category: 'Home Decor',
        skillLevel: 'Beginner',
        previewRows: 3,
        description: 'Playful checkerboard desk coaster framed in espresso. Add optional short fringe on both ends for a cozy boutique look.',
      },
      updatedAt: nowMinus(400),
    },
    {
      id: 'mkt_waves',
      title: 'Coastal Tide Throw Panel',
      author: 'Kofi Mensah',
      authorHandle: '@kofistitches',
      rating: 4.9,
      salesCount: 97,
      craftType: 'tapestry',
      workingDirection: 'flat',
      width: 24,
      height: 18,
      gaugeRatio: 0.9,
      palette: [
        { name: 'Soft White', hex: '#FAF7F0', symbol: ' ' },
        { name: 'Sky Mist',   hex: '#9FBAD1', symbol: '▲' },
        { name: 'Denim Blue', hex: '#4B6B8A', symbol: '●' },
        { name: 'Midnight',   hex: '#22314A', symbol: '■' },
        { name: 'Sandstone',  hex: '#DFC7A3', symbol: '◆' },
        { name: 'Honey Gold', hex: '#E3B65B', symbol: '★' },
      ],
      ...(() => {
        const wv = parseColorGrid([
          'SSSSSSSSSSSSSSSSSSSSSSSS',
          'SSSSSSSSSSSSSSSSSSGGGSSS',
          'SSSSSSSSSSSSSSSSSGGGGGS.',
          'SSSSSS...SSSSSSSSSGGGS..',
          'SSS...SSS...SSSSSSSSSSSS',
          '...DDSSSSSDD...SSSSSSSSS',
          'DDDDD..S..DDDDD..DDDDDDD',
          'DDDDDDDDDDDDDDDD.DDDDDDD',
          '..MMDDDDDDDDDDDD..MMDDDD',
          'MMMM...DDDDDD...MMMM...D',
          'MMMMMMM......MMMMMMM...M',
          'MMMMMMMMMMMMMMMMMMMMMMMM',
          '....MMMMMMMM....MMMMMMMM',
          'CCCC........CCCC........',
          'CCCCCCCCCCCCCCCCCCCCCCCC',
          'CCC..CCCCCCCC..CCCCCC..C',
          'CCCCCCCCCCCCCCCCCCCCCCCC',
          'CCCCCCCCCCCCCCCCCCCCCCCC',
        ], { '.': 0, S: 1, D: 2, M: 3, C: 4, G: 5 });
        return { colorGrid: wv.grid, stitchGrid: solidStitches(wv.grid.length, 'SC') };
      })(),
      marketplace: {
        listed: true,
        priceUsd: 9.50,
        category: 'Blankets & Graphgans',
        skillLevel: 'Intermediate',
        previewRows: 4,
        description: 'Repeatable ocean-wave blanket motif worked in soothing indigo, sky mist, and warm sand. Tile horizontally to scale from baby blanket to king-size throw.',
      },
      updatedAt: nowMinus(460),
    },
  ];
}

/**
 * Built-in procedural sample artwork canvases for instant offline Image -> Chart demos.
 */
export function buildSampleImageCanvas(kind) {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 240;
  const ctx = c.getContext('2d');

  if (kind === 'sunset') {
    // Warm desert sunset
    const grad = ctx.createLinearGradient(0, 0, 0, 170);
    grad.addColorStop(0, '#F5E7CE');
    grad.addColorStop(0.55, '#F0B98D');
    grad.addColorStop(1, '#E08460');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 240, 240);

    // Sun
    ctx.fillStyle = '#E8A838';
    ctx.beginPath();
    ctx.arc(124, 112, 46, 0, Math.PI * 2);
    ctx.fill();

    // Distant ridge
    ctx.fillStyle = '#B8543B';
    ctx.beginPath();
    ctx.moveTo(0, 165);
    ctx.quadraticCurveTo(60, 115, 130, 150);
    ctx.quadraticCurveTo(190, 125, 240, 155);
    ctx.lineTo(240, 240);
    ctx.lineTo(0, 240);
    ctx.closePath();
    ctx.fill();

    // Foreground ridge
    ctx.fillStyle = '#334C40';
    ctx.beginPath();
    ctx.moveTo(0, 195);
    ctx.quadraticCurveTo(85, 155, 165, 185);
    ctx.quadraticCurveTo(210, 170, 240, 185);
    ctx.lineTo(240, 240);
    ctx.lineTo(0, 240);
    ctx.closePath();
    ctx.fill();

    // Arch frame highlight
    ctx.strokeStyle = '#F6F0E6';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 222, 222);
  } else if (kind === 'daisy') {
    ctx.fillStyle = '#4B6B8A';
    ctx.fillRect(0, 0, 240, 240);

    // Stem & leaves
    ctx.strokeStyle = '#345443';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(120, 118);
    ctx.quadraticCurveTo(116, 180, 122, 224);
    ctx.stroke();

    ctx.fillStyle = '#6E8F76';
    ctx.beginPath();
    ctx.ellipse(84, 182, 34, 15, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(156, 176, 32, 14, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Petals
    ctx.fillStyle = '#FAF5EC';
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.save();
      ctx.translate(120 + Math.cos(ang) * 44, 102 + Math.sin(ang) * 44);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Center
    ctx.fillStyle = '#E0A432';
    ctx.beginPath();
    ctx.arc(120, 102, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cozy coffee mug
    ctx.fillStyle = '#F5EDE0';
    ctx.fillRect(0, 0, 240, 240);

    // Steam
    ctx.strokeStyle = '#A89B8C';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    [92, 122].forEach((sx, i) => {
      ctx.beginPath();
      ctx.moveTo(sx, 86);
      ctx.bezierCurveTo(sx - 12, 66, sx + 12, 54, sx, 36 + i * 6);
      ctx.stroke();
    });

    // Handle
    ctx.strokeStyle = '#C65B3F';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(166, 150, 28, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Mug body
    ctx.fillStyle = '#C65B3F';
    ctx.beginPath();
    ctx.roundRect(54, 102, 114, 102, [8, 8, 28, 28]);
    ctx.fill();

    // Coffee rim
    ctx.fillStyle = '#3A2B24';
    ctx.fillRect(62, 102, 98, 12);

    // Cream stripe + diamond
    ctx.fillStyle = '#F5EDE0';
    ctx.beginPath();
    ctx.moveTo(111, 134);
    ctx.lineTo(132, 155);
    ctx.lineTo(111, 176);
    ctx.lineTo(90, 155);
    ctx.closePath();
    ctx.fill();

    // Table band
    ctx.fillStyle = '#6E8F76';
    ctx.fillRect(0, 204, 240, 36);
  }
  return c;
}

/**
 * SPE Weekly Snapshot PPT — visual match to Zuari Monday Review Slide 3.
 * Library: pptxgenjs (https://gitbrent.github.io/PptxGenJS/)
 */
const path = require('path');
const fs = require('fs');
const PptxGenJS = require('pptxgenjs');

const COLORS = {
  title: '002060',
  headerFill: 'ED7D31',
  headerText: 'FFFFFF',
  label: '000000',
  green: '00B050',
  blue: '002060',
  orange: 'ED7D31',
  border: 'A6A6A6',
  white: 'FFFFFF',
};

const LOGO_CANDIDATES = [
  path.join(__dirname, '..', 'assets', 'zuari-logo.png'),
  path.join(
    __dirname,
    '..',
    '..',
    'scripts',
    'Brix Sampling (Field).Report',
    'StaticResources',
    'RegisteredResources',
    'Zuari_Industries_Logo3248579562122711.png'
  ),
];

function findLogo() {
  for (const p of LOGO_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function cell(v) {
  if (v == null || v === '') return 'N/A';
  return String(v);
}

function valueColor(tone) {
  if (tone === 'green') return COLORS.green;
  if (tone === 'orange') return COLORS.orange;
  return COLORS.blue;
}

function buildTableRows(kpis) {
  const header = [
    {
      text: '',
      options: {
        bold: true,
        color: COLORS.headerText,
        fill: { color: COLORS.headerFill },
        align: 'center',
      },
    },
    {
      text: 'Current Week',
      options: {
        bold: true,
        color: COLORS.headerText,
        fill: { color: COLORS.headerFill },
        align: 'center',
      },
    },
    {
      text: 'Last Week',
      options: {
        bold: true,
        color: COLORS.headerText,
        fill: { color: COLORS.headerFill },
        align: 'center',
      },
    },
    {
      text: 'Till Date',
      options: {
        bold: true,
        color: COLORS.headerText,
        fill: { color: COLORS.headerFill },
        align: 'center',
      },
    },
  ];

  const body = (kpis || []).map((r) => {
    const vc = valueColor(r.valueTone);
    return [
      {
        text: r.label,
        options: {
          fill: { color: COLORS.white },
          color: COLORS.label,
          align: 'left',
          bold: false,
          fontSize: 11,
        },
      },
      {
        text: cell(r.cw),
        options: {
          fill: { color: COLORS.white },
          color: vc,
          align: 'center',
          bold: true,
          fontSize: 12,
        },
      },
      {
        text: cell(r.lw),
        options: {
          fill: { color: COLORS.white },
          color: vc,
          align: 'center',
          bold: true,
          fontSize: 12,
        },
      },
      {
        text: cell(r.td),
        options: {
          fill: { color: COLORS.white },
          color: vc,
          align: 'center',
          bold: true,
          fontSize: 12,
        },
      },
    ];
  });

  return [header, ...body];
}

/**
 * @param {object} opts
 * @param {Array} opts.grid
 * @param {object} opts.windows
 * @param {string} opts.seasonUsed
 * @param {string} opts.fallback
 * @param {string} opts.outPath
 */
async function writeSpeSlide3Pptx({ grid, windows, seasonUsed, fallback, outPath }) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE_16x9', width: 13.333, height: 7.5 });
  pptx.layout = 'WIDE_16x9';
  pptx.author = 'DigiLog';
  pptx.title = 'SPE Weekly Snapshot';
  pptx.subject = 'Monday Review Slide 3';

  const slide = pptx.addSlide();
  slide.background = { color: COLORS.white };

  // Title (top-left) — navy, no banner
  slide.addText('SPE Weekly Snapshot', {
    x: 0.35,
    y: 0.22,
    w: 7.5,
    h: 0.45,
    fontSize: 28,
    bold: true,
    color: COLORS.title,
    fontFace: 'Calibri',
    margin: 0,
  });

  const logo = findLogo();
  if (logo) {
    slide.addImage({
      path: logo,
      x: 10.55,
      y: 0.12,
      w: 2.45,
      h: 0.72,
    });
  } else {
    slide.addText('ZUARI INDUSTRIES', {
      x: 9.8,
      y: 0.28,
      w: 3.2,
      h: 0.4,
      fontSize: 14,
      bold: true,
      color: COLORS.title,
      align: 'right',
      fontFace: 'Calibri',
    });
  }

  const production = (grid || []).filter((r) => r.section === 'production');
  const capacity = (grid || []).filter((r) => r.section === 'capacity');

  const leftX = 0.35;
  const rightX = 6.95;
  const tableY = 1.05;
  const tableW = 6.05;
  const leftRows = production.length + 1;
  const rightRows = capacity.length + 1;
  const rowH = 0.42;
  const leftH = leftRows * rowH + 0.06;
  const rightH = rightRows * rowH + 0.06;

  // Outer gray frames (like the original slide)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: leftX - 0.04,
    y: tableY - 0.04,
    w: tableW + 0.08,
    h: leftH + 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, pt: 1.25 },
    rectRadius: 0.04,
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX - 0.04,
    y: tableY - 0.04,
    w: tableW + 0.08,
    h: rightH + 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, pt: 1.25 },
    rectRadius: 0.04,
  });

  const tableOpts = {
    border: [{ pt: 0.75, color: COLORS.border }],
    fontFace: 'Calibri',
    fontSize: 11,
    valign: 'middle',
    colW: [2.55, 1.15, 1.15, 1.2],
  };

  slide.addTable(buildTableRows(production), {
    ...tableOpts,
    x: leftX,
    y: tableY,
    w: tableW,
    rowH,
  });

  slide.addTable(buildTableRows(capacity), {
    ...tableOpts,
    x: rightX,
    y: tableY,
    w: tableW,
    rowH,
  });

  // Slide number "3" bottom-right
  slide.addText('3', {
    x: 12.55,
    y: 7.05,
    w: 0.5,
    h: 0.3,
    fontSize: 12,
    color: '666666',
    align: 'right',
    fontFace: 'Calibri',
  });

  // Quiet source note (small, does not clutter the Zuari layout)
  if (seasonUsed || windows) {
    slide.addText(
      `${seasonUsed || ''}  ·  CW ${windows?.cw?.from || ''}–${windows?.cw?.to || ''}  ·  ${fallback || ''}`,
      {
        x: 0.35,
        y: 7.05,
        w: 11.8,
        h: 0.28,
        fontSize: 8,
        color: '9CA3AF',
        fontFace: 'Calibri',
      }
    );
  }

  await pptx.writeFile({ fileName: outPath });
  return outPath;
}

module.exports = { writeSpeSlide3Pptx };

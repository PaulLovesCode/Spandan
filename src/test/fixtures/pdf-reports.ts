import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib'

/**
 * Synthetic T-010 fixtures. These approximate common Indian ECG machine
 * printouts; they were not captured from any real device and contain no real
 * patient data. Each page carries a "SYNTHETIC SAMPLE" banner so a fixture can
 * never be mistaken for a clinical report.
 */
export type ReportLayout = 'columnar' | 'two-column' | 'leader-dots' | 'title-case' | 'multipage'

export const REPORT_LAYOUTS: ReportLayout[] = [
  'columnar',
  'two-column',
  'leader-dots',
  'title-case',
  'multipage',
]

const BANNER = 'SYNTHETIC SAMPLE - NOT A REAL PATIENT REPORT'

export async function buildReportPdf(layout: ReportLayout): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`Synthetic ECG sample (${layout})`)
  pdf.setProducer('Spandan synthetic fixture')

  const courier = await pdf.embedFont(StandardFonts.Courier)
  const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

  switch (layout) {
    case 'columnar':
      columnar(pdf.addPage(), { courier, helvetica, bold })
      break
    case 'two-column':
      twoColumn(pdf.addPage(), { courier, helvetica, bold })
      break
    case 'leader-dots':
      leaderDots(pdf.addPage(), { courier, helvetica, bold })
      break
    case 'title-case':
      titleCase(pdf.addPage(), { courier, helvetica, bold })
      break
    case 'multipage':
      multipage(pdf.addPage(), pdf.addPage(), { courier, helvetica, bold })
      break
  }

  return pdf.save()
}

/** A text-only PDF with no measurements, for the unknown-layout case. */
export async function buildTextPdf(lines: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  let y = 800
  for (const text of lines) {
    page.drawText(text, { x: 40, y, size: 11, font })
    y -= 18
  }
  return pdf.save()
}

type Fonts = { courier: PDFFont; helvetica: PDFFont; bold: PDFFont }

function header(page: PDFPage, fonts: Fonts, title: string) {
  draw(page, fonts.bold, BANNER, 40, 812, 9)
  draw(page, fonts.bold, title, 40, 788, 13)
  draw(page, fonts.courier, 'SAMPLE PATIENT   ID 000000   AGE 40   SEX M', 40, 772, 8)
}

function columnar(page: PDFPage, fonts: Fonts) {
  header(page, fonts, 'RESTING ECG - 12 LEAD')
  draw(page, fonts.courier, 'PARAMETER          VALUE   UNIT   REFERENCE', 40, 748, 9)

  const rows = [
    'HR                 72      BPM    60-100',
    'PR                 160     MS     120-200',
    'QRS                88      MS     80-120',
    'QT                 380     MS     350-440',
    'QTcB               431     MS     <440',
    'P AXIS             55      DEG    0-75',
    'QRS AXIS           40      DEG    -30-90',
    'T AXIS             36      DEG    -15-75',
  ]
  let y = 730
  for (const row of rows) {
    draw(page, fonts.courier, row, 40, y, 9)
    y -= 15
  }

  draw(page, fonts.helvetica, 'IMPRESSION: Sinus rhythm. No acute change.', 40, 580, 10)
  draw(page, fonts.courier, 'END OF REPORT', 40, 560, 8)
}

function twoColumn(page: PDFPage, fonts: Fonts) {
  header(page, fonts, '12 LEAD ECG REPORT')
  const rows: Array<[string, string]> = [
    ['HR: 68 BPM', 'PR: 154 MS'],
    ['QRS: 92 MS', 'QT: 396 MS'],
    ['QTcF: 418 MS', 'P AXIS: 62 DEG'],
    ['QRS AXIS: -12 DEG', 'T AXIS: 44 DEG'],
    ['RV5 1.2 MV', 'SV1 0.8 MV'],
  ]
  let y = 740
  for (const [left, right] of rows) {
    draw(page, fonts.helvetica, left, 40, y, 10)
    draw(page, fonts.helvetica, right, 300, y, 10)
    y -= 16
  }

  draw(
    page,
    fonts.helvetica,
    'MACHINE INTERPRETATION: Sinus rhythm. Borderline findings.',
    40,
    650,
    10,
  )
  draw(page, fonts.courier, 'BASED ON 10 SECONDS OF DATA', 40, 630, 8)
}

function leaderDots(page: PDFPage, fonts: Fonts) {
  header(page, fonts, 'ECG ANALYSIS')
  const rows = [
    'Heart Rate ................ 80 bpm (60-100)',
    'P-R Interval .............. 148 ms (120-200)',
    'QRS Duration .............. 84 ms (80-120)',
    'QT Interval ............... 372 ms (350-440)',
    'QTc Bazett ................ 425 ms (<440)',
    'P-Wave Axis ............... 48 deg (0-75)',
    'QRS-Axis .................. 55 deg (-30-90)',
    'T-Wave Axis ............... 27 deg (-15-75)',
  ]
  let y = 740
  for (const row of rows) {
    draw(page, fonts.courier, row, 40, y, 9)
    y -= 16
  }

  draw(page, fonts.bold, 'IMPRESSION:', 40, 560, 10)
  draw(page, fonts.helvetica, 'Sinus rhythm. Short PR interval.', 40, 544, 10)
}

function titleCase(page: PDFPage, fonts: Fonts) {
  header(page, fonts, 'Resting Electrocardiogram')
  const rows = [
    'Heart rate: 79 bpm',
    'PR interval: 162 ms',
    'QRS duration: 86 ms',
    'QT: 366 ms',
    'QTc Fridericia: 411 ms',
    'P axis: 51 deg',
    'QRS axis: 33 deg',
    'T axis: 40 deg',
  ]
  let y = 740
  for (const row of rows) {
    draw(page, fonts.helvetica, row, 40, y, 11)
    y -= 18
  }

  draw(page, fonts.helvetica, 'Conclusion: Sinus arrhythmia. Otherwise unremarkable.', 40, 520, 10)
}

function multipage(page1: PDFPage, page2: PDFPage, fonts: Fonts) {
  header(page1, fonts, '12-LEAD ECG - PAGE 1 OF 2')
  draw(page1, fonts.courier, 'HR                 66      BPM', 40, 740, 9)
  draw(page1, fonts.courier, 'PR                 170     MS', 40, 725, 9)
  draw(page1, fonts.courier, 'QRS                96      MS', 40, 710, 9)

  header(page2, fonts, '12-LEAD ECG - PAGE 2 OF 2')
  draw(page2, fonts.courier, 'QT                 392     MS', 40, 740, 9)
  draw(page2, fonts.courier, 'QTcB               428     MS', 40, 725, 9)
  draw(page2, fonts.courier, 'P AXIS             44      DEG', 40, 710, 9)
  draw(page2, fonts.courier, 'QRS AXIS           -8      DEG', 40, 695, 9)
  draw(page2, fonts.courier, 'T AXIS             39      DEG', 40, 680, 9)
  draw(page2, fonts.helvetica, 'IMPRESSION: Sinus rhythm. First-degree AV block.', 40, 640, 10)
  draw(page2, fonts.courier, 'REPORTED BY: SYNTHETIC SYSTEM', 40, 620, 8)
}

function draw(page: PDFPage, font: PDFFont, text: string, x: number, y: number, size: number) {
  page.drawText(text, { x, y, size, font })
}
